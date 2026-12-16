import { Body, Controller, Delete, Get, Header, HttpStatus, Param, Patch, Post, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { z } from "zod";
import { blankDocument, modularSofaDocument, validateDocument } from "@configurator/config-schema";
import { recordAudit } from "./audit";
import { AppException, AuthGuard, CurrentUser, parseBody, slugify, type AuthUser } from "./common";
import { EntitlementService } from "./entitlements.service";
import { ensurePlans } from "./plans";
import { provisionOrganization } from "./provision";
import { asJson, replaceProjection } from "./projection";
import { PrismaService } from "./prisma.service";
import { TenantService } from "./tenant.service";

const projectSchema = z.object({
  name: z.string().trim().min(1).max(120),
  description: z.string().trim().max(400).optional(),
});

const memberSchema = z.object({
  email: z.string().trim().email().max(180),
  role: z.enum(["ADMIN", "EDITOR", "VIEWER"]),
});

const roleSchema = z.object({ role: z.enum(["ADMIN", "EDITOR", "VIEWER"]) });

const configuratorSchema = z.object({
  name: z.string().trim().min(1).max(120),
  template: z.enum(["blank", "modular-sofa"]),
});

const leadStatusSchema = z.enum(["NEW", "IN_REVIEW", "QUOTED", "WON", "LOST", "ARCHIVED"]);

const leadQuerySchema = z.object({
  status: leadStatusSchema.optional(),
  configuratorId: z.string().trim().min(1).optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

@Controller()
@UseGuards(AuthGuard)
export class CatalogController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantService,
    private readonly entitlements: EntitlementService,
  ) {}

  @Get("organizations")
  async organizations(@CurrentUser() user: AuthUser) {
    const profile = await this.prisma.user.findUnique({
      where: { id: user.id },
      include: { memberships: { include: { organization: true }, orderBy: { createdAt: "asc" } } },
    });
    return {
      organizations: (profile?.memberships ?? []).map((member) => ({
        id: member.organization.id,
        name: member.organization.name,
        slug: member.organization.slug,
        role: member.role,
      })),
    };
  }

  @Post("organizations")
  async createOrganization(@CurrentUser() user: AuthUser, @Body() body: unknown) {
    const input = parseBody(z.object({ name: z.string().trim().min(1).max(120) }), body);
    const slug = await this.uniqueSlug(slugify(input.name));
    await ensurePlans(this.prisma);
    const organization = await this.prisma.$transaction((tx) => provisionOrganization(tx, user.id, input.name, slug));
    return { id: organization.id, name: organization.name, slug: organization.slug, role: "OWNER" as const };
  }

  @Get("organizations/:orgId")
  async organization(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string) {
    const member = await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    return { id: member.organization.id, name: member.organization.name, slug: member.organization.slug, role: member.role };
  }

  @Get("organizations/:orgId/members")
  async members(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const members = await this.prisma.organizationMember.findMany({
      where: { organizationId: orgId },
      include: { user: true },
      orderBy: { createdAt: "asc" },
    });
    return {
      members: members.map((member) => ({
        id: member.id,
        userId: member.userId,
        name: member.user.name,
        email: member.user.email,
        role: member.role,
      })),
    };
  }

  @Post("organizations/:orgId/members")
  async addMember(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @Body() body: unknown) {
    await this.tenant.requireOrganization(user.id, orgId, "ADMIN");
    const input = parseBody(memberSchema, body);
    const account = await this.prisma.user.findUnique({ where: { email: input.email.toLowerCase() } });
    if (!account) {
      throw new AppException(HttpStatus.NOT_FOUND, "user_not_found", "That person needs to register before they can be added.");
    }
    const existing = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: orgId, userId: account.id } },
    });
    if (existing) throw new AppException(HttpStatus.CONFLICT, "already_member", "That person is already in the organization.");
    await this.entitlements.assertCanAddMember(orgId);
    const member = await this.prisma.organizationMember.create({
      data: { organizationId: orgId, userId: account.id, role: input.role },
    });
    return { id: member.id, userId: account.id, email: account.email, name: account.name, role: member.role };
  }

  @Patch("organizations/:orgId/members/:memberId")
  async updateMember(
    @CurrentUser() user: AuthUser,
    @Param("orgId") orgId: string,
    @Param("memberId") memberId: string,
    @Body() body: unknown,
  ) {
    await this.tenant.requireOrganization(user.id, orgId, "ADMIN");
    const input = parseBody(roleSchema, body);
    const member = await this.prisma.organizationMember.findFirst({ where: { id: memberId, organizationId: orgId } });
    if (!member) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Member not found.");
    if (member.role === "OWNER") throw new AppException(HttpStatus.FORBIDDEN, "forbidden", "The owner role stays with the owner.");
    const updated = await this.prisma.organizationMember.update({ where: { id: member.id }, data: { role: input.role } });
    return { id: updated.id, role: updated.role };
  }

  @Get("organizations/:orgId/leads")
  async leads(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @Query() query: unknown) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const leads = await this.prisma.lead.findMany({
      where: leadWhere(orgId, parseBody(leadQuerySchema, query)),
      orderBy: { createdAt: "desc" },
      take: 200,
      include: leadInclude,
    });
    return { leads: leads.map(serializeLead) };
  }

  @Get("organizations/:orgId/leads/export")
  @Header("Content-Type", "text/csv; charset=utf-8")
  async exportLeads(
    @CurrentUser() user: AuthUser,
    @Param("orgId") orgId: string,
    @Query() query: unknown,
    @Res() response: Response,
  ) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const leads = await this.prisma.lead.findMany({
      where: leadWhere(orgId, parseBody(leadQuerySchema, query)),
      orderBy: { createdAt: "desc" },
      take: 5000,
      include: leadInclude,
    });
    response.setHeader("Content-Disposition", 'attachment; filename="requests.csv"');
    response.send(leadsToCsv(leads.map(serializeLead)));
  }

  @Patch("organizations/:orgId/leads/:leadId")
  async updateLead(
    @CurrentUser() user: AuthUser,
    @Param("orgId") orgId: string,
    @Param("leadId") leadId: string,
    @Body() body: unknown,
  ) {
    await this.tenant.requireOrganization(user.id, orgId, "EDITOR");
    const input = parseBody(z.object({ status: leadStatusSchema }), body);
    const existing = await this.prisma.lead.findFirst({ where: { id: leadId, organizationId: orgId } });
    if (!existing) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Request not found.");
    const lead = await this.prisma.lead.update({
      where: { id: existing.id },
      data: { status: input.status },
      include: leadInclude,
    });
    await recordAudit(this.prisma, {
      organizationId: orgId,
      actorUserId: user.id,
      action: "lead.status",
      entityType: "lead",
      entityId: lead.id,
      metadata: { status: input.status },
    });
    return serializeLead(lead);
  }

  @Get("organizations/:orgId/projects")
  async projects(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const projects = await this.prisma.project.findMany({
      where: { organizationId: orgId },
      orderBy: { updatedAt: "desc" },
      include: { _count: { select: { configurators: true } } },
      take: 200,
    });
    return {
      projects: projects.map((project) => ({
        id: project.id,
        name: project.name,
        description: project.description,
        updatedAt: project.updatedAt.toISOString(),
        configuratorCount: project._count.configurators,
      })),
    };
  }

  @Post("organizations/:orgId/projects")
  async createProject(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @Body() body: unknown) {
    await this.tenant.requireOrganization(user.id, orgId, "EDITOR");
    const input = parseBody(projectSchema.extend({ workspaceId: z.string().trim().min(1).optional() }), body);
    await this.entitlements.assertCanCreateProject(orgId);
    const workspaceId = await this.workspaceFor(orgId, input.workspaceId);
    const project = await this.prisma.project.create({
      data: { organizationId: orgId, workspaceId, name: input.name, description: input.description ?? "" },
    });
    await recordAudit(this.prisma, {
      organizationId: orgId,
      actorUserId: user.id,
      action: "project.created",
      entityType: "project",
      entityId: project.id,
      metadata: { name: project.name },
    });
    return { id: project.id, name: project.name, description: project.description, updatedAt: project.updatedAt.toISOString(), configuratorCount: 0, workspaceId };
  }

  @Get("projects/:projectId")
  async project(@CurrentUser() user: AuthUser, @Param("projectId") projectId: string) {
    const project = await this.tenant.requireProject(user.id, projectId, "VIEWER");
    const configurators = await this.prisma.configurator.findMany({
      where: { projectId },
      orderBy: { updatedAt: "desc" },
      include: { publications: { where: { status: "ACTIVE" }, take: 1 } },
    });
    return {
      id: project.id,
      organizationId: project.organizationId,
      name: project.name,
      description: project.description,
      updatedAt: project.updatedAt.toISOString(),
      configurators: configurators.map((item) => ({
        id: item.id,
        name: item.name,
        updatedAt: item.updatedAt.toISOString(),
        publicSlug: item.publications[0]?.publicSlug ?? null,
      })),
    };
  }

  @Patch("projects/:projectId")
  async updateProject(@CurrentUser() user: AuthUser, @Param("projectId") projectId: string, @Body() body: unknown) {
    await this.tenant.requireProject(user.id, projectId, "EDITOR");
    const input = parseBody(projectSchema, body);
    const project = await this.prisma.project.update({
      where: { id: projectId },
      data: { name: input.name, description: input.description ?? "" },
    });
    return { id: project.id, name: project.name, description: project.description, updatedAt: project.updatedAt.toISOString() };
  }

  @Delete("projects/:projectId")
  async deleteProject(@CurrentUser() user: AuthUser, @Param("projectId") projectId: string) {
    await this.tenant.requireProject(user.id, projectId, "ADMIN");
    await this.prisma.project.delete({ where: { id: projectId } });
    return { ok: true };
  }

  @Get("projects/:projectId/configurators")
  async configurators(@CurrentUser() user: AuthUser, @Param("projectId") projectId: string) {
    const project = await this.project(user, projectId);
    return { configurators: project.configurators };
  }

  @Post("projects/:projectId/configurators")
  async createConfigurator(@CurrentUser() user: AuthUser, @Param("projectId") projectId: string, @Body() body: unknown) {
    const project = await this.tenant.requireProject(user.id, projectId, "EDITOR");
    const input = parseBody(configuratorSchema, body);
    const document = input.template === "modular-sofa" ? modularSofaDocument() : blankDocument(input.name);
    document.name = input.name;
    document.product.name = input.name;
    const validated = validateDocument(document);
    if (!validated.ok) throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "internal", "The template document is invalid.");
    const created = await this.prisma.$transaction(async (tx) => {
      const configurator = await tx.configurator.create({
        data: {
          organizationId: project.organizationId,
          projectId: project.id,
          name: input.name,
          draft: asJson(validated.document),
          schemaVersion: validated.document.schemaVersion,
        },
      });
      await replaceProjection(tx, configurator.id, project.organizationId, validated.document);
      return configurator;
    });
    return { id: created.id, name: created.name, updatedAt: created.updatedAt.toISOString(), publicSlug: null };
  }

  private async workspaceFor(organizationId: string, workspaceId?: string): Promise<string> {
    if (workspaceId) {
      const workspace = await this.prisma.workspace.findFirst({ where: { id: workspaceId, organizationId } });
      if (!workspace) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Workspace not found.");
      return workspace.id;
    }
    const existing = await this.prisma.workspace.findFirst({ where: { organizationId }, orderBy: { createdAt: "asc" } });
    if (existing) return existing.id;
    const created = await this.prisma.workspace.create({
      data: { organizationId, name: "Personal", kind: "PERSONAL" },
    });
    return created.id;
  }

  private async uniqueSlug(base: string): Promise<string> {
    let slug = base;
    let index = 2;
    while (await this.prisma.organization.findUnique({ where: { slug } })) {
      slug = `${base}-${index}`;
      index += 1;
    }
    return slug;
  }
}

const leadInclude = {
  customerConfiguration: true,
  publication: { include: { configurator: true } },
} as const;

function leadWhere(organizationId: string, query: z.infer<typeof leadQuerySchema>) {
  const createdAt: { gte?: Date; lt?: Date } = {};
  if (query.from) createdAt.gte = new Date(`${query.from}T00:00:00.000Z`);
  if (query.to) {
    const end = new Date(`${query.to}T00:00:00.000Z`);
    end.setUTCDate(end.getUTCDate() + 1);
    createdAt.lt = end;
  }
  return {
    organizationId,
    status: query.status,
    publication: query.configuratorId ? { configuratorId: query.configuratorId } : undefined,
    createdAt: query.from || query.to ? createdAt : undefined,
  };
}

function serializeLead(lead: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  status: string;
  createdAt: Date;
  customerConfiguration: { priceMinor: number; currency: string; state: unknown; quote: unknown };
  publication: { publicSlug: string; configuratorId: string; configurator: { name: string } };
}) {
  return {
    id: lead.id,
    name: lead.name,
    email: lead.email,
    phone: lead.phone,
    message: lead.message,
    status: lead.status,
    createdAt: lead.createdAt.toISOString(),
    totalMinor: lead.customerConfiguration.priceMinor,
    currency: lead.customerConfiguration.currency,
    publicSlug: lead.publication.publicSlug,
    configuratorId: lead.publication.configuratorId,
    configuratorName: lead.publication.configurator.name,
    state: lead.customerConfiguration.state,
    quote: lead.customerConfiguration.quote,
  };
}

function leadsToCsv(leads: Array<ReturnType<typeof serializeLead>>): string {
  const header = ["createdAt", "status", "name", "email", "phone", "message", "configurator", "publicSlug", "currency", "totalMinor", "configuration"];
  const lines = leads.map((lead) =>
    [
      lead.createdAt,
      lead.status,
      lead.name,
      lead.email,
      lead.phone ?? "",
      lead.message,
      lead.configuratorName,
      lead.publicSlug,
      lead.currency,
      String(lead.totalMinor),
      JSON.stringify(lead.state),
    ]
      .map(csvCell)
      .join(","),
  );
  return `${header.join(",")}\n${lines.join("\n")}\n`;
}

function csvCell(value: string): string {
  const guarded = /^[=+\-@]/.test(value) ? `'${value}` : value;
  if (/[",\n\r]/.test(guarded)) return `"${guarded.replace(/"/g, '""')}"`;
  return guarded;
}
