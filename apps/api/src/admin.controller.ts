import { IMPLEMENTED_FEATURES, RESERVED_CAPABILITIES, isPlanCode } from "@configurator/billing";
import { Body, Controller, Get, HttpStatus, Param, Patch, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { PlatformAdminGuard } from "./admin.guard";
import { recordAudit } from "./audit";
import { AppException, AuthGuard, CurrentUser, parseBody, type AuthUser } from "./common";
import { Prisma } from "./generated/prisma/client";
import { asJson } from "./projection";
import { PrismaService } from "./prisma.service";
import { subscriptionPeriod } from "./provision";

const planCodeSchema = z.enum(["free", "starter", "studio", "business"]);
const limitsSchema = z.object({
  projects: z.number().int().min(0).max(100000),
  publishedConfigurators: z.number().int().min(0).max(100000),
  storageBytes: z.number().int().min(0).max(10_000_000_000_000),
  workspaces: z.number().int().min(1).max(1000),
  members: z.number().int().min(1).max(10000),
});
const limitOverrideSchema = limitsSchema.partial();

@Controller("admin")
@UseGuards(AuthGuard, PlatformAdminGuard)
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("users")
  async users() {
    const users = await this.prisma.user.findMany({
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true,
        email: true,
        name: true,
        platformRole: true,
        createdAt: true,
        _count: { select: { memberships: true } },
      },
    });
    return {
      users: users.map((user) => ({
        id: user.id,
        email: user.email,
        name: user.name,
        platformRole: user.platformRole,
        createdAt: user.createdAt.toISOString(),
        organizationCount: user._count.memberships,
      })),
    };
  }

  @Get("organizations")
  async organizations() {
    const [organizations, published, storage, views] = await Promise.all([
      this.prisma.organization.findMany({
        orderBy: { createdAt: "desc" },
        take: 200,
        include: {
          subscription: { include: { plan: true } },
          _count: { select: { projects: true, members: true, leads: true } },
        },
      }),
      this.prisma.publication.groupBy({ by: ["organizationId"], where: { status: "ACTIVE" }, _count: { _all: true } }),
      this.prisma.asset.groupBy({ by: ["organizationId"], _sum: { byteSize: true } }),
      this.prisma.usageEvent.groupBy({ by: ["organizationId"], where: { metric: "CONFIGURATOR_VIEW" }, _count: { _all: true } }),
    ]);
    const publishedByOrg = new Map(published.map((row) => [row.organizationId, row._count._all]));
    const storageByOrg = new Map(storage.map((row) => [row.organizationId, row._sum.byteSize ?? 0]));
    const viewsByOrg = new Map(views.map((row) => [row.organizationId, row._count._all]));
    return {
      organizations: organizations.map((organization) => ({
        id: organization.id,
        name: organization.name,
        slug: organization.slug,
        createdAt: organization.createdAt.toISOString(),
        planCode: organization.subscription?.plan.code ?? null,
        planName: organization.subscription?.plan.name ?? null,
        projects: organization._count.projects,
        members: organization._count.members,
        leads: organization._count.leads,
        published: publishedByOrg.get(organization.id) ?? 0,
        storageBytes: storageByOrg.get(organization.id) ?? 0,
        views: viewsByOrg.get(organization.id) ?? 0,
      })),
    };
  }

  @Get("projects")
  async projects() {
    const projects = await this.prisma.project.findMany({
      orderBy: { updatedAt: "desc" },
      take: 200,
      include: { organization: true, _count: { select: { configurators: true } } },
    });
    return {
      projects: projects.map((project) => ({
        id: project.id,
        name: project.name,
        organizationId: project.organizationId,
        organizationName: project.organization.name,
        configuratorCount: project._count.configurators,
        updatedAt: project.updatedAt.toISOString(),
      })),
    };
  }

  @Get("leads")
  async leads() {
    const leads = await this.prisma.lead.findMany({
      orderBy: { createdAt: "desc" },
      take: 100,
      include: { organization: true, publication: { include: { configurator: true } } },
    });
    return {
      leads: leads.map((lead) => ({
        id: lead.id,
        organizationName: lead.organization.name,
        configuratorName: lead.publication.configurator.name,
        status: lead.status,
        email: lead.email,
        createdAt: lead.createdAt.toISOString(),
      })),
    };
  }

  @Get("events")
  async events() {
    const events = await this.prisma.auditEvent.findMany({ orderBy: { createdAt: "desc" }, take: 100 });
    return {
      events: events.map((event) => ({
        id: event.id,
        organizationId: event.organizationId,
        actorUserId: event.actorUserId,
        action: event.action,
        entityType: event.entityType,
        entityId: event.entityId,
        createdAt: event.createdAt.toISOString(),
      })),
    };
  }

  @Patch("organizations/:orgId/subscription")
  async assign(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @Body() body: unknown) {
    const input = parseBody(
      z.object({
        planCode: planCodeSchema,
        limitOverrides: limitOverrideSchema.nullable().optional(),
        featureOverrides: z.record(z.string(), z.boolean()).nullable().optional(),
      }),
      body,
    );
    if (!isPlanCode(input.planCode)) throw new AppException(HttpStatus.BAD_REQUEST, "invalid_body", "Unknown plan.");
    const [organization, plan] = await Promise.all([
      this.prisma.organization.findUnique({ where: { id: orgId }, include: { subscription: true } }),
      this.prisma.plan.findUnique({ where: { code: input.planCode } }),
    ]);
    if (!organization?.subscription || !plan) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Organization not found.");
    const featureOverrides = sanitizeFeatures(input.featureOverrides);
    const period = subscriptionPeriod();
    const subscription = await this.prisma.subscription.update({
      where: { id: organization.subscription.id },
      data: {
        planId: plan.id,
        status: "ACTIVE",
        provider: "MANUAL",
        currentPeriodStart: period.start,
        currentPeriodEnd: period.end,
        limitOverrides: input.limitOverrides === undefined ? undefined : input.limitOverrides === null ? Prisma.DbNull : asJson(input.limitOverrides),
        featureOverrides: input.featureOverrides === undefined ? undefined : featureOverrides === null ? Prisma.DbNull : asJson(featureOverrides),
      },
      include: { plan: true },
    });
    await recordAudit(this.prisma, {
      organizationId: orgId,
      actorUserId: user.id,
      action: "subscription.assigned",
      entityType: "subscription",
      entityId: subscription.id,
      metadata: { planCode: plan.code },
    });
    return { organizationId: orgId, planCode: subscription.plan.code, status: subscription.status };
  }

  @Patch("plans/:code")
  async updatePlan(@CurrentUser() user: AuthUser, @Param("code") code: string, @Body() body: unknown) {
    if (!isPlanCode(code)) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Plan not found.");
    const input = parseBody(
      z.object({
        name: z.string().trim().min(1).max(40).optional(),
        monthlyPriceCents: z.number().int().min(0).max(10_000_000).optional(),
        limits: limitsSchema.optional(),
      }),
      body,
    );
    const existing = await this.prisma.plan.findUnique({ where: { code } });
    if (!existing) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Plan not found.");
    const plan = await this.prisma.plan.update({
      where: { code },
      data: {
        name: input.name,
        monthlyPriceCents: input.monthlyPriceCents,
        limits: input.limits ? asJson(input.limits) : undefined,
      },
    });
    await recordAudit(this.prisma, {
      actorUserId: user.id,
      action: "plan.updated",
      entityType: "plan",
      entityId: plan.id,
      metadata: { code: plan.code, monthlyPriceCents: plan.monthlyPriceCents },
    });
    return { code: plan.code, name: plan.name, monthlyPriceCents: plan.monthlyPriceCents, currency: plan.currency };
  }
}

function sanitizeFeatures(value: Record<string, boolean> | null | undefined): Record<string, boolean> | null | undefined {
  if (value == null) return value;
  const allowed = new Set<string>([...IMPLEMENTED_FEATURES, ...RESERVED_CAPABILITIES]);
  return Object.fromEntries(Object.entries(value).filter(([key]) => allowed.has(key)));
}
