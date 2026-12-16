import { describe, expect, it } from "vitest";
import { blankDocument } from "./examples/blank";
import { modularSofaDocument } from "./examples/modular-sofa";
import { CONDITION_OPS, EFFECT_TYPES, SCHEMA_VERSION } from "./constants";
import { buildConfiguratorJsonSchema, CONFIGURATOR_SCHEMA_ID } from "./json-schema";
import { canonicalJson } from "./canonical";
import { validateDocument } from "./validate";

describe("config schema", () => {
  it("accepts the modular sofa and a blank document", () => {
    expect(validateDocument(modularSofaDocument()).ok).toBe(true);
    expect(validateDocument(blankDocument("Untitled")).ok).toBe(true);
  });

  it("rejects unknown fields and javascript formulas", () => {
    const document = modularSofaDocument();
    const withExtra = { ...document, script: "alert(1)" };
    const extra = validateDocument(withExtra);
    expect(extra.ok).toBe(false);

    const formula = structuredClone(document);
    formula.priceRules.push({
      id: "price-script",
      name: "Script",
      apply: { type: "formula", label: "Script", expr: { type: "eval", code: "1+1" } as never },
    });
    const rejected = validateDocument(formula);
    expect(rejected.ok).toBe(false);
    if (!rejected.ok) {
      expect(rejected.issues.some((issue) => issue.message.includes("JavaScript"))).toBe(true);
    }
  });

  it("publishes a versioned schema whose enums match the runtime", () => {
    const schema = buildConfiguratorJsonSchema();
    expect(schema.$id).toBe(CONFIGURATOR_SCHEMA_ID);
    expect(schema.$id).toContain(SCHEMA_VERSION);
    const defs = schema.$defs as {
      condition: { properties: { op: { enum: string[] } } };
      effect: { properties: { type: { enum: string[] } } };
    };
    expect(defs.condition.properties.op.enum).toEqual([...CONDITION_OPS]);
    expect(defs.effect.properties.type.enum).toEqual([...EFFECT_TYPES]);
  });

  it("canonicalizes objects independently of key order", () => {
    expect(canonicalJson({ b: 1, a: { d: true, c: "x" } })).toBe(canonicalJson({ a: { c: "x", d: true }, b: 1 }));
  });
});
