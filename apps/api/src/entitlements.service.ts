import { documentNeeds, reservedEnabled, resolveEntitlement, type ImplementedFeature, type PlanLimits } from "@configurator/billing";
import type { ConfiguratorDocument } from "@configurator/config-schema";
import { HttpStatus, Injectable } from "@nestjs/common";
import { AppException } from "./common";
import { planFromRow } from "./plans";
import { PrismaService } from "./prisma.service";

export type EntitlementContext = {
  planCode: string;
  planName: string;
  monthlyPriceCents: number;
  currency: string;
  status: "ACTIVE" | "CANCELED";
  currentPeriodEnd: string;
  limits: PlanLimits;
  features: Record<ImplementedFeature, boolean>;
  reserved: string[];
};

@Injectable()
export class EntitlementService {
  constructor(private readonly prisma: PrismaService) {}

  async context(organizationId: string): Promise<EntitlementContext> {
    const subscription = await this.prisma.subscription.findUnique({
      where: { organizationId },
      include: { plan: true },
    });
    if (!subscription) throw new AppException(HttpStatus.INTERNAL_SERVER_ERROR, "internal", "This organization has no subscription.");
    const plan = planFromRow(subscription.plan);
    const resolved = resolveEntitlement(plan, subscription.limitOverrides, subscription.featureOverrides);
    return {
      planCode: plan.code,
      planName: plan.name,
      monthlyPriceCents: subscription.plan.monthlyPriceCents,
      currency: subscription.plan.currency,
      status: subscription.status,
      currentPeriodEnd: subscription.currentPeriodEnd.toISOString(),
      limits: resolved.limits,
      features: resolved.features,
      reserved: reservedEnabled(resolved.reserved),
    };
  }

  async usage(organizationId: string) {
    const [projects, published, storage, members, workspaces, pendingInvitations] = await Promise.all([
      this.prisma.project.count({ where: { organizationId } }),
      this.prisma.publication.count({ where: { organizationId, status: "ACTIVE" } }),
      this.prisma.asset.aggregate({ where: { organizationId }, _sum: { byteSize: true } }),
      this.prisma.organizationMember.count({ where: { organizationId } }),
      this.prisma.workspace.count({ where: { organizationId } }),
      this.prisma.invitation.count({ where: { organizationId, acceptedAt: null, expiresAt: { gt: new Date() } } }),
    ]);
    return {
      projects,
      published,
      storageBytes: storage._sum.byteSize ?? 0,
      members,
      pendingInvitations,
      workspaces,
    };
  }

  async summary(organizationId: string) {
    const [entitlement, usage] = await Promise.all([this.context(organizationId), this.usage(organizationId)]);
    return { ...entitlement, usage };
  }

  async assertCanCreateProject(organizationId: string): Promise<void> {
    const [entitlement, usage] = await Promise.all([this.context(organizationId), this.usage(organizationId)]);
    if (usage.projects >= entitlement.limits.projects) {
      throw planLimit(`The current plan includes ${entitlement.limits.projects} project${entitlement.limits.projects === 1 ? "" : "s"}.`);
    }
  }

  async assertCanPublish(organizationId: string, configuratorId: string): Promise<void> {
    const entitlement = await this.context(organizationId);
    const others = await this.prisma.publication.count({
      where: { organizationId, status: "ACTIVE", configuratorId: { not: configuratorId } },
    });
    if (others >= entitlement.limits.publishedConfigurators) {
      throw planLimit(`The current plan includes ${entitlement.limits.publishedConfigurators} published configurator${entitlement.limits.publishedConfigurators === 1 ? "" : "s"}.`);
    }
  }

  async assertCanUpload(organizationId: string, byteSize: number, kind: "MODEL" | "TEXTURE" | "IMAGE"): Promise<void> {
    const [entitlement, usage] = await Promise.all([this.context(organizationId), this.usage(organizationId)]);
    if (kind === "MODEL" && !entitlement.features.customModels) {
      throw planFeature("Uploading your own 3D models is not included in the current plan.");
    }
    if (kind !== "MODEL" && !entitlement.features.materials) {
      throw planFeature("Uploading material images is not included in the current plan.");
    }
    if (usage.storageBytes + byteSize > entitlement.limits.storageBytes) {
      throw planLimit("This upload would pass the storage included in the current plan.");
    }
  }

  async assertDocument(organizationId: string, document: ConfiguratorDocument): Promise<void> {
    const entitlement = await this.context(organizationId);
    const needs = documentNeeds(document);
    if (needs.customModels && !entitlement.features.customModels) {
      throw planFeature("Using your own 3D models is not included in the current plan.");
    }
    if (needs.textureMaps && !entitlement.features.materials) {
      throw planFeature("Custom material images are not included in the current plan.");
    }
    if (needs.advancedRules && !entitlement.features.advancedRules) {
      throw planFeature("Extended configuration rules are not included in the current plan.");
    }
  }

  async assertCanAcceptLead(organizationId: string): Promise<void> {
    const entitlement = await this.context(organizationId);
    if (!entitlement.features.leads) throw planFeature("Requests are not included in the current plan.");
  }

  async assertCanAddMember(organizationId: string): Promise<void> {
    const [entitlement, usage] = await Promise.all([this.context(organizationId), this.usage(organizationId)]);
    if (!entitlement.features.team) throw planFeature("Team members are included in the Business plan.");
    if (usage.members + usage.pendingInvitations >= entitlement.limits.members) {
      throw planLimit(`The current plan includes ${entitlement.limits.members} people.`);
    }
  }

  async assertCanCreateWorkspace(organizationId: string): Promise<void> {
    const [entitlement, usage] = await Promise.all([this.context(organizationId), this.usage(organizationId)]);
    if (usage.workspaces >= 1 && !entitlement.features.multipleWorkspaces) {
      throw planFeature("Additional workspaces are included in the Business plan.");
    }
    if (usage.workspaces >= entitlement.limits.workspaces) {
      throw planLimit(`The current plan includes ${entitlement.limits.workspaces} workspace${entitlement.limits.workspaces === 1 ? "" : "s"}.`);
    }
  }

  async assertCanReadAnalytics(organizationId: string, advanced: boolean): Promise<EntitlementContext> {
    const entitlement = await this.context(organizationId);
    if (!entitlement.features.basicAnalytics) throw planFeature("Analytics are not included in the current plan.");
    if (advanced && !entitlement.features.advancedAnalytics) {
      throw planFeature("Extended analytics are not included in the current plan.");
    }
    return entitlement;
  }
}

function planLimit(message: string): never {
  throw new AppException(HttpStatus.FORBIDDEN, "plan_limit", message);
}

function planFeature(message: string): never {
  throw new AppException(HttpStatus.FORBIDDEN, "plan_feature", message);
}
