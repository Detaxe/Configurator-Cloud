import { modularSofaDocument } from "@configurator/config-schema";
import { describe, expect, it } from "vitest";
import { PLAN_CATALOG, catalogPlan } from "./catalog";
import { documentNeeds, resolveEntitlement } from "./entitlements";
import { ManualBillingProvider, StripeBillingProvider } from "./provider";

describe("plan catalog", () => {
  it("keeps the four monthly prices in euro minor units", () => {
    expect(PLAN_CATALOG.map((plan) => [plan.code, plan.monthlyPriceCents])).toEqual([
      ["free", 0],
      ["starter", 2900],
      ["studio", 7900],
      ["business", 19900],
    ]);
    expect(PLAN_CATALOG.every((plan) => plan.currency === "EUR")).toBe(true);
  });
});

describe("entitlements", () => {
  it("treats the modular sofa as a basic document", () => {
    expect(documentNeeds(modularSofaDocument())).toEqual({
      customModels: false,
      textureMaps: false,
      advancedRules: false,
    });
  });

  it("treats formula prices and nested conditions as extended rules", () => {
    const document = modularSofaDocument();
    document.priceRules.push({
      id: "formula",
      name: "Formula",
      apply: { type: "formula", label: "Adjustment", expr: { type: "money", amountMinor: 1 } },
    });
    expect(documentNeeds(document).advancedRules).toBe(true);
  });

  it("applies integer limit overrides and boolean feature overrides", () => {
    const resolved = resolveEntitlement(catalogPlan("free"), { projects: 4, storageBytes: -1 }, { leads: true, customDomain: true });
    expect(resolved.limits.projects).toBe(4);
    expect(resolved.limits.storageBytes).toBe(0);
    expect(resolved.features.leads).toBe(true);
    expect(resolved.features.customModels).toBe(false);
    expect(resolved.reserved.customDomain).toBe(true);
  });
});

describe("billing providers", () => {
  it("does not report a completed checkout", async () => {
    await expect(new ManualBillingProvider().startCheckout({ organizationId: "org", planCode: "starter" })).resolves.toMatchObject({
      status: "unavailable",
    });
    await expect(new StripeBillingProvider().startCheckout({ organizationId: "org", planCode: "starter" })).resolves.toMatchObject({
      provider: "stripe",
      status: "unavailable",
    });
  });
});
