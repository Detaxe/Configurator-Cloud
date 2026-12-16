import type { Condition, ConfiguratorDocument, Effect } from "@configurator/config-schema";
import {
  IMPLEMENTED_FEATURES,
  type ImplementedFeature,
  type PlanDefinition,
  type PlanLimits,
  RESERVED_CAPABILITIES,
  type ReservedCapability,
} from "./catalog";

export type ResolvedEntitlement = {
  limits: PlanLimits;
  features: Record<ImplementedFeature, boolean>;
  reserved: Record<ReservedCapability, boolean>;
};

export function resolveEntitlement(
  plan: Pick<PlanDefinition, "limits" | "features" | "reserved">,
  limitOverrides: unknown,
  featureOverrides: unknown,
): ResolvedEntitlement {
  const limits = { ...plan.limits };
  if (isRecord(limitOverrides)) {
    for (const key of Object.keys(limits) as Array<keyof PlanLimits>) {
      const value = limitOverrides[key];
      if (typeof value === "number" && Number.isInteger(value) && value >= 0) limits[key] = value;
    }
  }
  const features = { ...plan.features };
  if (isRecord(featureOverrides)) {
    for (const key of IMPLEMENTED_FEATURES) {
      const value = featureOverrides[key];
      if (typeof value === "boolean") features[key] = value;
    }
  }
  const reserved = { ...plan.reserved };
  if (isRecord(featureOverrides)) {
    for (const key of RESERVED_CAPABILITIES) {
      const value = featureOverrides[key];
      if (typeof value === "boolean") reserved[key] = value;
    }
  }
  return { limits, features, reserved };
}

export type DocumentNeeds = {
  customModels: boolean;
  textureMaps: boolean;
  advancedRules: boolean;
};

const basicEffects = new Set<Effect["type"]>(["include_component", "exclude_component"]);
const basicConditions = new Set<Condition["op"]>(["option_selected", "component_included", "component_excluded"]);

export function documentNeeds(document: ConfiguratorDocument): DocumentNeeds {
  return {
    customModels: document.components.some((component) => component.mesh.type === "glb"),
    textureMaps: document.materials.some((material) => Boolean(material.mapAssetId)),
    advancedRules:
      document.rules.some((rule) => conditionIsAdvanced(rule.when) || rule.effects.some((effect) => !basicEffects.has(effect.type))) ||
      document.priceRules.some((rule) => rule.apply.type !== "fixed" || (rule.when ? conditionIsAdvanced(rule.when) : false)),
  };
}

function conditionIsAdvanced(condition: Condition): boolean {
  return !basicConditions.has(condition.op);
}

export function reservedEnabled(reserved: Record<ReservedCapability, boolean>): ReservedCapability[] {
  return RESERVED_CAPABILITIES.filter((key) => reserved[key]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
