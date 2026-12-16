import { randomBytes } from "crypto";
import { billingProvider, reservedEnabled } from "@configurator/billing";
import { validateDocument, type ConfigurationState } from "@configurator/config-schema";
import { Body, Controller, Get, HttpStatus, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import { z } from "zod";
import { recordAudit } from "./audit";
import { AppException, AuthGuard, CurrentUser, parseBody, sha256, type AuthUser } from "./common";
import { EntitlementService } from "./entitlements.service";
import { getEnv } from "./env";
import { planFromRow } from "./plans";
import { PrismaService } from "./prisma.service";
import { TenantService } from "./tenant.service";

const planCodeSchema = z.enum(["free", "starter", "studio", "business"]);
const roleSchema = z.enum(["ADMIN", "EDITOR", "VIEWER"]);

@Controller()
export class AccountController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tenant: TenantService,
    private readonly entitlements: EntitlementService,
  ) {}

  @Get("plans")
  async plans() {
    const rows = await this.prisma.plan.findMany({ orderBy: { sortOrder: "asc" } });
    return {
      plans: rows.map((row) => {
        const plan = planFromRow(row);
        return {
          code: plan.code,
          name: row.name,
          monthlyPriceCents: row.monthlyPriceCents,
          currency: row.currency,
          limits: plan.limits,
          features: plan.features,
          reserved: reservedEnabled(plan.reserved),
        };
      }),
      paymentProvider: "unavailable" as const,
    };
  }

  @Get("organizations/:orgId/overview")
  @UseGuards(AuthGuard)
  async overview(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const since = utcDaysAgo(30);
    const [summary, views, leads, projects, activity] = await Promise.all([
      this.entitlements.summary(orgId),
      this.prisma.usageEvent.count({ where: { organizationId: orgId, metric: "CONFIGURATOR_VIEW", occurredAt: { gte: since } } }),
      this.prisma.lead.count({ where: { organizationId: orgId, createdAt: { gte: since } } }),
      this.prisma.project.findMany({
        where: { organizationId: orgId },
        orderBy: { updatedAt: "desc" },
        take: 5,
        include: { _count: { select: { configurators: true } } },
      }),
      this.prisma.auditEvent.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "desc" }, take: 8 }),
    ]);
    return {
      periodDays: 30,
      plan: {
        code: summary.planCode,
        name: summary.planName,
        monthlyPriceCents: summary.monthlyPriceCents,
        currency: summary.currency,
        status: summary.status,
        currentPeriodEnd: summary.currentPeriodEnd,
      },
      usage: {
        projects: { used: summary.usage.projects, limit: summary.limits.projects },
        published: { used: summary.usage.published, limit: summary.limits.publishedConfigurators },
        storageBytes: { used: summary.usage.storageBytes, limit: summary.limits.storageBytes },
        members: { used: summary.usage.members, limit: summary.limits.members },
        workspaces: { used: summary.usage.workspaces, limit: summary.limits.workspaces },
      },
      counts: { projects: summary.usage.projects, published: summary.usage.published, views, leads },
      features: summary.features,
      projects: projects.map((project) => ({
        id: project.id,
        name: project.name,
        description: project.description,
        updatedAt: project.updatedAt.toISOString(),
        configuratorCount: project._count.configurators,
      })),
      activity: activity.map((event) => ({
        id: event.id,
        action: event.action,
        entityType: event.entityType,
        entityId: event.entityId,
        createdAt: event.createdAt.toISOString(),
        metadata: event.metadata,
      })),
    };
  }

  @Get("organizations/:orgId/analytics")
  @UseGuards(AuthGuard)
  async analytics(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @Query() query: unknown) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const entitlement = await this.entitlements.assertCanReadAnalytics(orgId, false);
    const parsed = parseBody(z.object({ days: z.coerce.number().int().min(1).max(90).optional() }), query);
    const days = parsed.days ?? 30;
    const since = utcDaysAgo(days);
    const [views, leads] = await Promise.all([
      this.prisma.usageEvent.findMany({
        where: { organizationId: orgId, metric: "CONFIGURATOR_VIEW", occurredAt: { gte: since } },
        select: { occurredAt: true },
      }),
      this.prisma.lead.findMany({
        where: { organizationId: orgId, createdAt: { gte: since } },
        include: { customerConfiguration: { include: { version: true } }, publication: { include: { configurator: true } } },
        orderBy: { createdAt: "desc" },
      }),
    ]);
    const daysKeys = dayKeys(since, days);
    const viewSeries = daysKeys.map((day) => ({ day, count: views.filter((event) => dayKey(event.occurredAt) === day).length }));
    const leadSeries = daysKeys.map((day) => ({ day, count: leads.filter((lead) => dayKey(lead.createdAt) === day).length }));
    const viewTotal = views.length;
    const leadTotal = leads.length;
    const advanced = entitlement.features.advancedAnalytics
      ? {
          conversion: viewTotal === 0 ? null : leadTotal / viewTotal,
          popular: popularConfigurations(leads),
        }
      : null;
    return { days, views: viewSeries, leads: leadSeries, totals: { views: viewTotal, leads: leadTotal }, advanced };
  }

  @Get("organizations/:orgId/billing")
  @UseGuards(AuthGuard)
  async billing(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const [summary, transactions] = await Promise.all([
      this.entitlements.summary(orgId),
      this.prisma.billingTransaction.findMany({ where: { organizationId: orgId }, orderBy: { createdAt: "desc" }, take: 20 }),
    ]);
    return {
      plan: {
        code: summary.planCode,
        name: summary.planName,
        monthlyPriceCents: summary.monthlyPriceCents,
        currency: summary.currency,
        status: summary.status,
        currentPeriodEnd: summary.currentPeriodEnd,
      },
      limits: summary.limits,
      usage: summary.usage,
      features: summary.features,
      reserved: summary.reserved,
      paymentProvider: "unavailable" as const,
      transactions: transactions.map(serializeTransaction),
    };
  }

  @Post("organizations/:orgId/billing/requests")
  @UseGuards(AuthGuard)
  async requestPlan(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @Body() body: unknown) {
    await this.tenant.requireOrganization(user.id, orgId, "ADMIN");
    const input = parseBody(z.object({ planCode: planCodeSchema }), body);
    const [subscription, plan] = await Promise.all([
      this.prisma.subscription.findUnique({ where: { organizationId: orgId }, include: { plan: true } }),
      this.prisma.plan.findUnique({ where: { code: input.planCode } }),
    ]);
    if (!subscription || !plan) throw new AppException(HttpStatus.NOT_FOUND, "not_found", "Plan not found.");
    const checkout = await billingProvider().startCheckout({ organizationId: orgId, planCode: plan.code });
    const transaction = await this.prisma.billingTransaction.create({
      data: {
        organizationId: orgId,
        subscriptionId: subscription.id,
        provider: "MANUAL",
        amountCents: plan.monthlyPriceCents,
        currency: plan.currency,
        status: "PENDING",
        description: `${checkout.reason} The plan is unchanged until an administrator assigns it.`,
        planCode: plan.code,
      },
    });
    await recordAudit(this.prisma, {
      organizationId: orgId,
      actorUserId: user.id,
      action: "billing.requested",
      entityType: "billingTransaction",
      entityId: transaction.id,
      metadata: { planCode: plan.code, status: transaction.status },
    });
    return {
      checkout,
      planUnchanged: subscription.plan.code,
      transaction: serializeTransaction(transaction),
    };
  }

  @Patch("organizations/:orgId")
  @UseGuards(AuthGuard)
  async rename(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @Body() body: unknown) {
    await this.tenant.requireOrganization(user.id, orgId, "ADMIN");
    const input = parseBody(z.object({ name: z.string().trim().min(1).max(120) }), body);
    const organization = await this.prisma.organization.update({ where: { id: orgId }, data: { name: input.name } });
    return { id: organization.id, name: organization.name, slug: organization.slug };
  }

  @Get("organizations/:orgId/workspaces")
  @UseGuards(AuthGuard)
  async workspaces(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const workspaces = await this.prisma.workspace.findMany({
      where: { organizationId: orgId },
      orderBy: { createdAt: "asc" },
      include: { _count: { select: { projects: true } } },
    });
    return {
      workspaces: workspaces.map((workspace) => ({
        id: workspace.id,
        name: workspace.name,
        kind: workspace.kind,
        projectCount: workspace._count.projects,
      })),
    };
  }

  @Post("organizations/:orgId/workspaces")
  @UseGuards(AuthGuard)
  async createWorkspace(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @Body() body: unknown) {
    await this.tenant.requireOrganization(user.id, orgId, "ADMIN");
    const input = parseBody(z.object({ name: z.string().trim().min(1).max(120) }), body);
    await this.entitlements.assertCanCreateWorkspace(orgId);
    const workspace = await this.prisma.workspace.create({
      data: { organizationId: orgId, name: input.name, kind: "TEAM" },
    });
    await recordAudit(this.prisma, {
      organizationId: orgId,
      actorUserId: user.id,
      action: "workspace.created",
      entityType: "workspace",
      entityId: workspace.id,
      metadata: { name: workspace.name },
    });
    return { id: workspace.id, name: workspace.name, kind: workspace.kind, projectCount: 0 };
  }

  @Get("organizations/:orgId/configurators")
  @UseGuards(AuthGuard)
  async configurators(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string) {
    await this.tenant.requireOrganization(user.id, orgId, "VIEWER");
    const configurators = await this.prisma.configurator.findMany({
      where: { organizationId: orgId },
      orderBy: { updatedAt: "desc" },
      take: 200,
      include: { project: true, publications: { orderBy: { createdAt: "desc" }, take: 1 } },
    });
    return {
      configurators: configurators.map((item) => ({
        id: item.id,
        name: item.name,
        projectId: item.projectId,
        projectName: item.project.name,
        updatedAt: item.updatedAt.toISOString(),
        publicSlug: item.publications[0]?.status === "ACTIVE" ? item.publications[0].publicSlug : null,
        publicationStatus: item.publications[0]?.status ?? null,
      })),
    };
  }

  @Get("organizations/:orgId/invitations")
  @UseGuards(AuthGuard)
  async invitations(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string) {
    await this.tenant.requireOrganization(user.id, orgId, "ADMIN");
    const invitations = await this.prisma.invitation.findMany({
      where: { organizationId: orgId, acceptedAt: null },
      orderBy: { createdAt: "desc" },
    });
    return {
      invitations: invitations.map((invitation) => ({
        id: invitation.id,
        email: invitation.email,
        role: invitation.role,
        expiresAt: invitation.expiresAt.toISOString(),
        expired: invitation.expiresAt.getTime() < Date.now(),
      })),
    };
  }

  @Post("organizations/:orgId/invitations")
  @UseGuards(AuthGuard)
  async invite(@CurrentUser() user: AuthUser, @Param("orgId") orgId: string, @Body() body: unknown) {
    await this.tenant.requireOrganization(user.id, orgId, "ADMIN");
    const input = parseBody(z.object({ email: z.string().trim().email().max(180), role: roleSchema }), body);
    const email = input.email.toLowerCase();
    const existingUser = await this.prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      const member = await this.prisma.organizationMember.findUnique({
        where: { organizationId_userId: { organizationId: orgId, userId: existingUser.id } },
      });
      if (member) throw new AppException(HttpStatus.CONFLICT, "already_member", "That person is already in the organization.");
    }
    await this.entitlements.assertCanAddMember(orgId);
    const token = randomBytes(32).toString("base64url");
    const invitation = await this.prisma.invitation.create({
      data: {
        organizationId: orgId,
        email,
        role: input.role,
        tokenHash: sha256(token),
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
        invitedById: user.id,
      },
    });
    await recordAudit(this.prisma, {
      organizationId: orgId,
      actorUserId: user.id,
      action: "invitation.created",
      entityType: "invitation",
      entityId: invitation.id,
      metadata: { email, role: input.role },
    });
    const origin = getEnv().webOrigin.split(",")[0]?.trim() || "http://localhost:5173";
    return {
      id: invitation.id,
      email,
      role: invitation.role,
      expiresAt: invitation.expiresAt.toISOString(),
      url: `${origin}/invite/${token}`,
    };
  }

  @Get("invitations/:token")
  async previewInvitation(@Param("token") token: string) {
    const invitation = await this.findInvitation(token);
    return {
      email: invitation.email,
      role: invitation.role,
      organizationName: invitation.organization.name,
      expiresAt: invitation.expiresAt.toISOString(),
    };
  }

  @Post("invitations/:token/accept")
  @UseGuards(AuthGuard)
  async acceptInvitation(@CurrentUser() user: AuthUser, @Param("token") token: string) {
    const invitation = await this.findInvitation(token);
    const account = await this.prisma.user.findUnique({ where: { id: user.id } });
    if (!account || account.email !== invitation.email) {
      throw new AppException(HttpStatus.FORBIDDEN, "forbidden", "Sign in with the invited email address to accept.");
    }
    const existing = await this.prisma.organizationMember.findUnique({
      where: { organizationId_userId: { organizationId: invitation.organizationId, userId: account.id } },
    });
    if (!existing) {
      await this.entitlements.assertCanAddMember(invitation.organizationId);
      await this.prisma.organizationMember.create({
        data: { organizationId: invitation.organizationId, userId: account.id, role: invitation.role },
      });
    }
    await this.prisma.invitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
    await recordAudit(this.prisma, {
      organizationId: invitation.organizationId,
      actorUserId: account.id,
      action: "invitation.accepted",
      entityType: "invitation",
      entityId: invitation.id,
    });
    return { organizationId: invitation.organizationId, role: invitation.role };
  }

  private async findInvitation(token: string) {
    const invitation = await this.prisma.invitation.findUnique({
      where: { tokenHash: sha256(token) },
      include: { organization: true },
    });
    if (!invitation || invitation.acceptedAt || invitation.expiresAt.getTime() < Date.now()) {
      throw new AppException(HttpStatus.NOT_FOUND, "not_found", "This invitation is not available.");
    }
    return invitation;
  }
}

function serializeTransaction(transaction: {
  id: string;
  planCode: string;
  amountCents: number;
  currency: string;
  status: string;
  description: string;
  provider: string;
  createdAt: Date;
}) {
  return {
    id: transaction.id,
    planCode: transaction.planCode,
    amountCents: transaction.amountCents,
    currency: transaction.currency,
    status: transaction.status,
    description: transaction.description,
    provider: transaction.provider,
    createdAt: transaction.createdAt.toISOString(),
  };
}

function utcDaysAgo(days: number): Date {
  const since = new Date();
  since.setUTCDate(since.getUTCDate() - (days - 1));
  since.setUTCHours(0, 0, 0, 0);
  return since;
}

function dayKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

function dayKeys(since: Date, days: number): string[] {
  return Array.from({ length: days }, (_, index) => {
    const day = new Date(since);
    day.setUTCDate(since.getUTCDate() + index);
    return dayKey(day);
  });
}

function popularConfigurations(
  leads: Array<{
    customerConfiguration: { state: unknown; version: { document: unknown } };
    publication: { configurator: { name: string } };
  }>,
) {
  const buckets = new Map<string, { count: number; label: string; configuratorName: string }>();
  for (const lead of leads) {
    const state = lead.customerConfiguration.state;
    const selections = state && typeof state === "object" && "selections" in state ? JSON.stringify((state as ConfigurationState).selections) : "";
    const key = `${lead.publication.configurator.name}|${selections}`;
    const current = buckets.get(key);
    if (current) {
      current.count += 1;
      continue;
    }
    buckets.set(key, {
      count: 1,
      configuratorName: lead.publication.configurator.name,
      label: selectionLabel(lead.customerConfiguration.version.document, state),
    });
  }
  return [...buckets.values()].sort((left, right) => right.count - left.count).slice(0, 5);
}

function selectionLabel(documentValue: unknown, state: unknown): string {
  const validated = validateDocument(documentValue);
  if (!validated.ok || !state || typeof state !== "object" || !("selections" in state)) return "Saved configuration";
  const selections = (state as ConfigurationState).selections;
  const parts = validated.document.optionGroups.flatMap((group) => {
    const names = (selections[group.key] ?? []).map((key) => group.options.find((option) => option.key === key)?.name ?? key);
    return names.length > 0 ? [`${group.name}: ${names.join(", ")}`] : [];
  });
  return parts.join(" · ") || validated.document.name;
}
