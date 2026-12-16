import { modularSofaDocument, type ConfiguratorDocument } from "@configurator/config-schema";
import { applyShopperAction, createDefaultState, evaluateConfiguration } from "@configurator/configuration-engine";
import { describe, expect, it } from "vitest";
import { applyBps, majorToMinor, percentToBps } from "./money";
import { quoteConfiguration } from "./quote";

function total(document: ConfiguratorDocument, state = createDefaultState(document)): number {
  const evaluation = evaluateConfiguration(document, state);
  const result = quoteConfiguration(document, evaluation.state);
  if (!result.ok) throw new Error(result.issues.map((issue) => issue.message).join("; "));
  return result.quote.totalMinor;
}

describe("pricing engine", () => {
  const sofa = modularSofaDocument();

  it("prices the default sofa from base and arms", () => {
    expect(total(sofa)).toBe(233_000);
  });

  it("prices a velvet sectional on metal legs", () => {
    let state = createDefaultState(sofa);
    state = applyShopperAction(sofa, state, { type: "select_option", groupKey: "layout", optionKey: "sectional" }).state;
    state = applyShopperAction(sofa, state, { type: "select_option", groupKey: "upholstery", optionKey: "velvet" }).state;
    state = applyShopperAction(sofa, state, { type: "select_option", groupKey: "legs", optionKey: "metal" }).state;
    expect(total(sofa, state)).toBe(305_680);
  });

  it("adds the leather care kit only when leather is selected", () => {
    let state = createDefaultState(sofa);
    state = applyShopperAction(sofa, state, { type: "select_option", groupKey: "upholstery", optionKey: "leather" }).state;
    expect(total(sofa, state)).toBe(283_750);
  });

  it("prices an extra section and a high back without changing the default", () => {
    let state = createDefaultState(sofa);
    state = applyShopperAction(sofa, state, { type: "toggle_component", componentKey: "extra-section" }).state;
    expect(total(sofa, state)).toBe(233_000 + 54_000);
    state = applyShopperAction(sofa, state, { type: "select_option", groupKey: "back", optionKey: "high" }).state;
    expect(total(sofa, state)).toBe(233_000 + 54_000 + 6000);
    expect(total(sofa)).toBe(233_000);
  });

  it("adds both loose cushions", () => {
    let state = createDefaultState(sofa);
    state = applyShopperAction(sofa, state, { type: "select_option", groupKey: "cushions", optionKey: "lumbar" }).state;
    state = applyShopperAction(sofa, state, { type: "select_option", groupKey: "cushions", optionKey: "throw" }).state;
    expect(total(sofa, state)).toBe(240_500);
  });

  it("rounds half up and stays deterministic", () => {
    expect(applyBps(1, 5000)).toBe(1);
    expect(applyBps(1, 4999)).toBe(0);
    expect(applyBps(-1, 5000)).toBe(-1);
    const once = quoteConfiguration(sofa, createDefaultState(sofa));
    const twice = quoteConfiguration(sofa, createDefaultState(sofa));
    expect(once).toEqual(twice);
  });

  it("evaluates a declarative formula without running javascript", () => {
    const document = structuredClone(sofa);
    document.priceRules.push({
      id: "price-atelier",
      name: "Atelier",
      apply: {
        type: "formula",
        label: "Atelier adjustment",
        expr: {
          type: "add",
          args: [
            { type: "money", amountMinor: 1000 },
            { type: "mul", money: { type: "ref", ref: "product.base" }, scalar: { type: "scalar", value: "0.5" } },
          ],
        },
      },
    });
    expect(total(document)).toBe(233_000 + 1000 + 94_500);
  });

  it("parses money and percent inputs as integers", () => {
    expect(majorToMinor("80.00")).toBe(8000);
    expect(majorToMinor("80.5")).toBe(8050);
    expect(percentToBps("12.5")).toBe(1250);
    expect(majorToMinor("80.555")).toBeNull();
  });
});
