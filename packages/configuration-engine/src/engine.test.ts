import { blankDocument, modularSofaDocument, SOFA_METRICS, type ConfiguratorDocument, type VisualNode } from "@configurator/config-schema";
import { describe, expect, it } from "vitest";
import { applyShopperAction } from "./actions";
import { createDefaultState, evaluateConfiguration } from "./evaluate";
import { matchCondition } from "./match";
import { toVisualScene } from "./present";

describe("configuration engine", () => {
  const sofa = modularSofaDocument();

  it("starts from the sofa defaults without violations", () => {
    const evaluation = evaluateConfiguration(sofa, createDefaultState(sofa));
    expect(evaluation.violations).toEqual([]);
    expect(evaluation.state.selections.layout).toEqual(["sofa"]);
    expect(evaluation.state.components["left-armrest"]?.included).toBe(true);
    expect(evaluation.state.components["corner-module"]?.included).toBe(false);
    expect(evaluation.state.components.ottoman?.included).toBe(false);
  });

  it("switches to a sectional and drops the left arm", () => {
    const result = applyShopperAction(sofa, createDefaultState(sofa), {
      type: "select_option",
      groupKey: "layout",
      optionKey: "sectional",
    });
    expect(result.evaluation.violations).toEqual([]);
    expect(result.state.components["corner-module"]?.included).toBe(true);
    expect(result.state.components["left-armrest"]?.included).toBe(false);
    expect(result.state.components["right-armrest"]?.included).toBe(true);
    expect(result.state.components.ottoman?.included).toBe(false);
  });

  it("keeps a module when a rule immediately reverses the toggle", () => {
    const sectional = applyShopperAction(sofa, createDefaultState(sofa), {
      type: "select_option",
      groupKey: "layout",
      optionKey: "sectional",
    });
    const toggled = applyShopperAction(sofa, sectional.state, { type: "toggle_component", componentKey: "left-armrest" });
    expect(toggled.state.components["left-armrest"]?.included).toBe(false);
    expect(toggled.notice).toContain("compatibility rule");
  });

  it("paints upholstery onto the soft modules", () => {
    const velvet = applyShopperAction(sofa, createDefaultState(sofa), {
      type: "select_option",
      groupKey: "upholstery",
      optionKey: "velvet",
    });
    const scene = toVisualScene(sofa, velvet.evaluation);
    const seat = scene.nodes.find((node) => node.key === "central-seat");
    const legs = scene.nodes.find((node) => node.key === "legs");
    expect(seat?.material.color).toBe("#1f3d32");
    expect(legs?.material.color).toBe("#8a5a32");
    expect(legs?.visible).toBe(true);
    expect(scene.nodes.find((node) => node.key === "ottoman")?.visible).toBe(false);
  });

  it("reports a rule cycle instead of looping", () => {
    const document = blankDocument("Cycle");
    document.components.push({
      ...document.components[0]!,
      id: "cmp-extra",
      key: "extra",
      name: "Extra",
      required: false,
      defaultIncluded: true,
      sortOrder: 1,
    });
    document.rules = [
      {
        id: "rule-a",
        name: "Drop extra",
        when: { op: "component_included", componentKey: "extra" },
        effects: [{ type: "exclude_component", componentKey: "extra" }],
      },
      {
        id: "rule-b",
        name: "Restore extra",
        when: { op: "component_excluded", componentKey: "extra" },
        effects: [{ type: "include_component", componentKey: "extra" }],
      },
    ];
    const evaluation = evaluateConfiguration(document, createDefaultState(document));
    expect(evaluation.violations.some((violation) => violation.code === "rule_limit")).toBe(true);
    expect(evaluation.iterations).toBeLessThanOrEqual(8);
  });

  it("treats attribute_neq as the opposite of attribute_eq", () => {
    const document = blankDocument("Neq");
    document.components[0]!.attributes = { finish: "oak" };
    document.components.push({
      ...document.components[0]!,
      id: "cmp-extra",
      key: "extra",
      name: "Extra",
      required: false,
      defaultIncluded: true,
      sortOrder: 1,
    });
    document.rules = [
      {
        id: "rule-neq",
        name: "Hide extra unless the body is oak",
        when: { op: "attribute_neq", scope: "component", ownerKey: "body", attribute: "finish", value: "oak" },
        effects: [{ type: "exclude_component", componentKey: "extra" }],
      },
    ];
    const kept = evaluateConfiguration(document, createDefaultState(document));
    expect(kept.violations).toEqual([]);
    expect(kept.state.components.extra?.included).toBe(true);

    document.components[0]!.attributes = { finish: "walnut" };
    const dropped = evaluateConfiguration(document, createDefaultState(document));
    expect(dropped.state.components.extra?.included).toBe(false);
  });

  it("disables an option and evaluates not-equals groups", () => {
    const defaults = createDefaultState(sofa);
    expect(matchCondition({ op: "option_not_selected", groupKey: "layout", optionKey: "sectional" }, sofa, defaults)).toBe(true);
    expect(
      matchCondition(
        {
          op: "or",
          conditions: [
            { op: "option_selected", groupKey: "layout", optionKey: "sectional" },
            { op: "attribute_eq", scope: "option", ownerKey: "size/regular", attribute: "width-cm", value: 180 },
          ],
        },
        sofa,
        defaults,
      ),
    ).toBe(true);

    const document = structuredClone(sofa);
    document.rules.push({
      id: "rule-no-express",
      name: "Leather skips express",
      when: { op: "option_selected", groupKey: "upholstery", optionKey: "leather" },
      effects: [{ type: "disable_option", groupKey: "schedule", optionKey: "express" }],
    });
    const leather = applyShopperAction(document, defaults, { type: "select_option", groupKey: "upholstery", optionKey: "leather" });
    const blocked = applyShopperAction(document, leather.state, { type: "select_option", groupKey: "schedule", optionKey: "express" });
    expect(blocked.state.selections.schedule).toEqual(["standard"]);
    expect(blocked.notice).toContain("unavailable");
    expect(blocked.evaluation.disabledOptions.some((flag) => flag.optionKey === "express")).toBe(true);
  });

  it("joins the default sofa without gaps", () => {
    const scene = toVisualScene(sofa, evaluateConfiguration(sofa, createDefaultState(sofa)));
    expect(face(sofa, scene.nodes, "left-armrest", "right")).toBeCloseTo(face(sofa, scene.nodes, "central-seat", "left"));
    expect(face(sofa, scene.nodes, "right-armrest", "left")).toBeCloseTo(face(sofa, scene.nodes, "central-seat", "right"));
    expect(face(sofa, scene.nodes, "backrest", "front")).toBeCloseTo(face(sofa, scene.nodes, "central-seat", "back"));
    const legs = node(scene.nodes, "legs");
    const seat = node(scene.nodes, "central-seat");
    expect(legs.transform.position[0]).toBeCloseTo(seat.transform.position[0]);
    expect(legs.transform.position[2]).toBeCloseTo(seat.transform.position[2]);
    expect(seat.transform.position[1]).toBeCloseTo(SOFA_METRICS.legHeight);
  });

  it("keeps modules flush for a deep sectional with an extra section and an ottoman", () => {
    let state = createDefaultState(sofa);
    state = applyShopperAction(sofa, state, { type: "select_option", groupKey: "layout", optionKey: "sectional" }).state;
    state = applyShopperAction(sofa, state, { type: "select_option", groupKey: "size", optionKey: "deep" }).state;
    state = applyShopperAction(sofa, state, { type: "toggle_component", componentKey: "extra-section" }).state;
    state = applyShopperAction(sofa, state, { type: "toggle_component", componentKey: "ottoman" }).state;
    const scene = toVisualScene(sofa, evaluateConfiguration(sofa, state));
    expect(node(scene.nodes, "left-armrest").visible).toBe(false);
    expect(node(scene.nodes, "corner-module").visible).toBe(true);
    expect(node(scene.nodes, "corner-back").visible).toBe(true);
    expect(node(scene.nodes, "corner-legs").visible).toBe(true);
    expect(face(sofa, scene.nodes, "corner-module", "right")).toBeCloseTo(face(sofa, scene.nodes, "central-seat", "left"));
    expect(face(sofa, scene.nodes, "corner-back", "front")).toBeCloseTo(face(sofa, scene.nodes, "corner-module", "back"));
    expect(face(sofa, scene.nodes, "corner-back", "front")).toBeCloseTo(face(sofa, scene.nodes, "backrest", "front"));
    expect(face(sofa, scene.nodes, "extra-section", "left")).toBeCloseTo(face(sofa, scene.nodes, "central-seat", "right"));
    expect(face(sofa, scene.nodes, "right-armrest", "left")).toBeCloseTo(face(sofa, scene.nodes, "extra-section", "right"));
    expect(face(sofa, scene.nodes, "ottoman", "back")).toBeCloseTo(face(sofa, scene.nodes, "central-seat", "front"));
    expect(node(scene.nodes, "extra-legs").visible).toBe(true);
    expect(node(scene.nodes, "extra-legs").transform.position[0]).toBeCloseTo(node(scene.nodes, "extra-section").transform.position[0]);
  });

  it("restores a saved configuration state", () => {
    const sectional = applyShopperAction(sofa, createDefaultState(sofa), { type: "select_option", groupKey: "layout", optionKey: "sectional" });
    const saved = JSON.parse(JSON.stringify({ schemaVersion: sofa.schemaVersion, kind: "configuration-state", state: sectional.state })) as {
      state: typeof sectional.state;
    };
    const restored = evaluateConfiguration(sofa, saved.state);
    expect(restored.violations).toEqual([]);
    expect(restored.state).toEqual(sectional.state);
  });

  it("does not execute a string as code", () => {
    const hostile = {
      ...sofa,
      rules: [
        {
          id: "rule-js",
          name: "nope",
          when: { op: "eval", code: "process.exit(1)" },
          effects: [],
        },
      ],
    } as unknown as ConfiguratorDocument;
    const evaluation = evaluateConfiguration(hostile, createDefaultState(sofa));
    expect(evaluation.violations.some((violation) => violation.code === "invalid_document")).toBe(true);
  });
});

function node(nodes: VisualNode[], key: string): VisualNode {
  const found = nodes.find((item) => item.key === key);
  if (!found) throw new Error(`Missing ${key}`);
  return found;
}

function face(document: ConfiguratorDocument, nodes: VisualNode[], key: string, side: "left" | "right" | "front" | "back"): number {
  const item = node(nodes, key);
  const component = document.components.find((entry) => entry.key === key);
  const spanX = component?.attributes["span-x"];
  const spanZ = component?.attributes["span-z"];
  const [x, , z] = item.transform.position;
  const [sx, , sz] = item.transform.scale;
  if (side === "left") return x - (Number(spanX) * sx) / 2;
  if (side === "right") return x + (Number(spanX) * sx) / 2;
  if (side === "back") return z - (Number(spanZ) * sz) / 2;
  return z + (Number(spanZ) * sz) / 2;
}
