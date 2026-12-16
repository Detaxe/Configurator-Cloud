export const PLAN_CODES = ["free", "starter", "studio", "business"] as const;

export type PlanCode = (typeof PLAN_CODES)[number];

export const IMPLEMENTED_FEATURES = [
  "customModels",
  "materials",
  "basicAnalytics",
  "leads",
  "advancedRules",
  "advancedAnalytics",
  "team",
  "multipleWorkspaces",
  "removeBranding",
] as const;

export type ImplementedFeature = (typeof IMPLEMENTED_FEATURES)[number];

/** Reserved for a later provider. A true value does not enable a product surface. */
export const RESERVED_CAPABILITIES = [
  "customDomain",
  "apiAccess",
  "prioritySupport",
  "marketplace",
  "whiteLabel",
  "aiCredits",
  "agencyWorkspace",
  "assetPacks",
] as const;

export type ReservedCapability = (typeof RESERVED_CAPABILITIES)[number];

export type PlanLimits = {
  projects: number;
  publishedConfigurators: number;
  storageBytes: number;
  workspaces: number;
  members: number;
};

export type PlanDefinition = {
  code: PlanCode;
  name: string;
  monthlyPriceCents: number;
  currency: "EUR";
  sortOrder: number;
  limits: PlanLimits;
  features: Record<ImplementedFeature, boolean>;
  reserved: Record<ReservedCapability, boolean>;
};

const noReserved: Record<ReservedCapability, boolean> = {
  customDomain: false,
  apiAccess: false,
  prioritySupport: false,
  marketplace: false,
  whiteLabel: false,
  aiCredits: false,
  agencyWorkspace: false,
  assetPacks: false,
};

const gibibyte = 1024 * 1024 * 1024;

export const PLAN_CATALOG: readonly PlanDefinition[] = [
  {
    code: "free",
    name: "Free",
    monthlyPriceCents: 0,
    currency: "EUR",
    sortOrder: 0,
    limits: { projects: 1, publishedConfigurators: 1, storageBytes: 0, workspaces: 1, members: 1 },
    features: {
      customModels: false,
      materials: false,
      basicAnalytics: false,
      leads: false,
      advancedRules: false,
      advancedAnalytics: false,
      team: false,
      multipleWorkspaces: false,
      removeBranding: false,
    },
    reserved: noReserved,
  },
  {
    code: "starter",
    name: "Starter",
    monthlyPriceCents: 2900,
    currency: "EUR",
    sortOrder: 1,
    limits: { projects: 3, publishedConfigurators: 2, storageBytes: gibibyte, workspaces: 1, members: 1 },
    features: {
      customModels: true,
      materials: true,
      basicAnalytics: true,
      leads: true,
      advancedRules: false,
      advancedAnalytics: false,
      team: false,
      multipleWorkspaces: false,
      removeBranding: false,
    },
    reserved: noReserved,
  },
  {
    code: "studio",
    name: "Studio",
    monthlyPriceCents: 7900,
    currency: "EUR",
    sortOrder: 2,
    limits: { projects: 10, publishedConfigurators: 10, storageBytes: 10 * gibibyte, workspaces: 1, members: 1 },
    features: {
      customModels: true,
      materials: true,
      basicAnalytics: true,
      leads: true,
      advancedRules: true,
      advancedAnalytics: true,
      team: false,
      multipleWorkspaces: false,
      removeBranding: false,
    },
    reserved: { ...noReserved, customDomain: true },
  },
  {
    code: "business",
    name: "Business",
    monthlyPriceCents: 19900,
    currency: "EUR",
    sortOrder: 3,
    limits: { projects: 50, publishedConfigurators: 50, storageBytes: 50 * gibibyte, workspaces: 10, members: 25 },
    features: {
      customModels: true,
      materials: true,
      basicAnalytics: true,
      leads: true,
      advancedRules: true,
      advancedAnalytics: true,
      team: true,
      multipleWorkspaces: true,
      removeBranding: true,
    },
    reserved: {
      ...noReserved,
      customDomain: true,
      apiAccess: true,
      prioritySupport: true,
      whiteLabel: true,
    },
  },
];

export function isPlanCode(value: string): value is PlanCode {
  return (PLAN_CODES as readonly string[]).includes(value);
}

export function catalogPlan(code: PlanCode): PlanDefinition {
  const plan = PLAN_CATALOG.find((item) => item.code === code);
  if (!plan) throw new Error(`Unknown plan ${code}.`);
  return plan;
}
