import { SCHEMA_VERSION, type ProceduralShape } from "../constants";
import type { AttributeValue, Binding, ConfiguratorDocument, ConfigurationRule, Effect, Option, ProductComponent, Vec3 } from "../types";
import { SOFA_METRICS as M } from "./sofa-metrics";

const zero: Vec3 = [0, 0, 0];
const one: Vec3 = [1, 1, 1];
const seatY = M.legHeight;
const backY = M.legHeight + M.seat.body;

function at(position: Vec3, scale: Vec3 = one): ProductComponent["transform"] {
  return { position, rotation: zero, scale };
}

function component(
  key: string,
  name: string,
  shape: ProceduralShape,
  position: Vec3,
  extras: Partial<ProductComponent> = {},
): ProductComponent {
  return {
    name,
    required: false,
    defaultIncluded: false,
    priceMinor: 0,
    mesh: { type: "procedural", shape },
    transform: at(position),
    materialFromGroups: ["upholstery"],
    attributes: {},
    sortOrder: 0,
    ...extras,
    id: `cmp-${key}`,
    key,
  };
}

function option(group: string, key: string, name: string, extras: Partial<Option> = {}): Option {
  return {
    name,
    price: { mode: "none" },
    attributes: {},
    bindings: [],
    defaultSelected: false,
    sortOrder: 0,
    ...extras,
    id: `opt-${group}-${key}`,
    key,
  };
}

function include(componentKey: string): Effect {
  return { type: "include_component", componentKey };
}

function exclude(componentKey: string): Effect {
  return { type: "exclude_component", componentKey };
}

function bind(componentKey: string, patch: Omit<Binding, "componentKey">): Binding {
  return { componentKey, ...patch };
}

function follow(moduleKey: string, partKey: string): ConfigurationRule[] {
  return [
    {
      id: `rule-${partKey}-on`,
      name: `${partKey} follows ${moduleKey}`,
      when: { op: "component_included", componentKey: moduleKey },
      effects: [include(partKey)],
    },
    {
      id: `rule-${partKey}-off`,
      name: `${partKey} leaves with ${moduleKey}`,
      when: { op: "component_excluded", componentKey: moduleKey },
      effects: [exclude(partKey)],
    },
  ];
}

function span(width: number, depth: number, extra: Record<string, AttributeValue> = {}): Record<string, AttributeValue> {
  return { "span-x": width, "span-z": depth, ...extra };
}

function legVariant(style: "tapered" | "metal" | "plinth"): Binding[] {
  return [
    bind("legs", { variant: style }),
    bind("corner-legs", { variant: `${style}-l` }),
    bind("ottoman-legs", { variant: style }),
    bind("extra-legs", { variant: style }),
  ];
}

function backVariant(variant: string): Binding[] {
  return [bind("backrest", { variant }), bind("corner-back", { variant }), bind("corner-module", { variant })];
}

const body = ["central-seat", "backrest", "upholstery", "legs"];

export function modularSofaDocument(): ConfiguratorDocument {
  return {
    schemaVersion: SCHEMA_VERSION,
    name: "Modular Sofa",
    currency: "EUR",
    product: {
      id: "prod-modular-sofa",
      name: "Modular Sofa",
      sku: "SOFA-MOD-01",
      basePriceMinor: 189_000,
    },
    materials: [
      { id: "mat-linen", name: "Linen sand", color: "#c8b79a", roughness: 0.86, metalness: 0 },
      { id: "mat-velvet", name: "Velvet forest", color: "#1f3d32", roughness: 0.55, metalness: 0 },
      { id: "mat-leather", name: "Leather cognac", color: "#6b3a22", roughness: 0.42, metalness: 0.06 },
      { id: "mat-boucle", name: "Bouclé ivory", color: "#e6e0d4", roughness: 0.94, metalness: 0 },
      { id: "mat-oak", name: "Oak", color: "#8a5a32", roughness: 0.62, metalness: 0.02 },
      { id: "mat-metal", name: "Blackened steel", color: "#2c2c2a", roughness: 0.35, metalness: 0.72 },
      { id: "mat-plinth", name: "Plinth", color: "#d9d3c7", roughness: 0.78, metalness: 0.02 },
    ],
    components: [
      component("central-seat", "Central seat", "seat", [0, seatY, 0], {
        required: true,
        defaultIncluded: true,
        defaultMaterialId: "mat-linen",
        attributes: span(M.seat.width, M.seat.depth),
        sortOrder: 0,
      }),
      component("left-armrest", "Left armrest", "arm-left", [-(M.seat.width + M.arm.width) / 2, seatY, 0], {
        defaultIncluded: true,
        priceMinor: 22_000,
        defaultMaterialId: "mat-linen",
        attributes: span(M.arm.width, M.arm.depth, {
          "attach-to": "central-seat",
          "attach-side": "left",
          "attach-match-scale": "perpendicular",
        }),
        sortOrder: 1,
      }),
      component("right-armrest", "Right armrest", "arm-right", [(M.seat.width + M.arm.width) / 2, seatY, 0], {
        defaultIncluded: true,
        priceMinor: 22_000,
        defaultMaterialId: "mat-linen",
        attributes: span(M.arm.width, M.arm.depth, {
          "attach-to": "extra-section",
          "attach-fallback": "central-seat",
          "attach-side": "right",
          "attach-match-scale": "perpendicular",
        }),
        sortOrder: 2,
      }),
      component("extra-section", "Extra section", "seat", [M.seat.width, seatY, 0], {
        priceMinor: 54_000,
        defaultMaterialId: "mat-linen",
        attributes: span(M.seat.width, M.seat.depth, {
          "attach-to": "central-seat",
          "attach-side": "right",
          "attach-match-scale": "perpendicular",
        }),
        sortOrder: 3,
      }),
      component("corner-module", "Corner module", "corner", [-M.seat.width, seatY, 0], {
        priceMinor: 64_000,
        defaultMaterialId: "mat-linen",
        mesh: { type: "procedural", shape: "corner", variant: "standard" },
        attributes: span(M.seat.width, M.seat.depth, {
          "attach-to": "central-seat",
          "attach-side": "left",
          "attach-match-scale": "perpendicular",
        }),
        sortOrder: 4,
      }),
      component("corner-back", "Corner back", "backrest", [-M.seat.width, backY, -(M.seat.depth + M.back.depth) / 2], {
        defaultMaterialId: "mat-linen",
        mesh: { type: "procedural", shape: "backrest", variant: "standard" },
        attributes: {
          ...span(M.back.width, M.back.depth, {
            "attach-to": "corner-module",
            "attach-side": "back",
            "attach-match-scale": "perpendicular",
          }),
          toggle: false,
        },
        sortOrder: 5,
      }),
      component("ottoman", "Ottoman", "ottoman", [0, seatY, M.seat.depth], {
        priceMinor: 42_000,
        defaultMaterialId: "mat-linen",
        attributes: span(M.seat.width, M.seat.depth, {
          "attach-to": "central-seat",
          "attach-side": "front",
          "attach-match-scale": "perpendicular",
        }),
        sortOrder: 6,
      }),
      component("backrest", "Backrest", "backrest", [0, backY, -(M.seat.depth + M.back.depth) / 2], {
        required: true,
        defaultIncluded: true,
        defaultMaterialId: "mat-linen",
        mesh: { type: "procedural", shape: "backrest", variant: "standard" },
        attributes: span(M.back.width, M.back.depth, {
          "attach-to": "central-seat",
          "attach-side": "back",
          "attach-match-scale": "perpendicular",
        }),
        sortOrder: 7,
      }),
      component("legs", "Legs", "legs", [0, 0, 0], {
        required: true,
        defaultIncluded: true,
        mesh: { type: "procedural", shape: "legs", variant: "tapered" },
        materialFromGroups: ["legs"],
        defaultMaterialId: "mat-oak",
        attributes: span(M.seat.width, M.seat.depth, {
          "attach-to": "central-seat",
          "attach-side": "center",
          "attach-match-scale": "xz",
        }),
        sortOrder: 8,
      }),
      component("corner-legs", "Corner legs", "legs", [-M.seat.width, 0, 0], {
        mesh: { type: "procedural", shape: "legs", variant: "tapered-l" },
        materialFromGroups: ["legs"],
        defaultMaterialId: "mat-oak",
        attributes: {
          ...span(M.seat.width, M.seat.depth, {
            "attach-to": "corner-module",
            "attach-side": "center",
            "attach-match-scale": "xz",
          }),
          toggle: false,
        },
        sortOrder: 9,
      }),
      component("ottoman-legs", "Ottoman legs", "legs", [0, 0, M.seat.depth], {
        mesh: { type: "procedural", shape: "legs", variant: "tapered" },
        materialFromGroups: ["legs"],
        defaultMaterialId: "mat-oak",
        attributes: {
          ...span(M.seat.width, M.seat.depth, {
            "attach-to": "ottoman",
            "attach-side": "center",
            "attach-match-scale": "xz",
          }),
          toggle: false,
        },
        sortOrder: 10,
      }),
      component("extra-legs", "Extra section legs", "legs", [M.seat.width, 0, 0], {
        mesh: { type: "procedural", shape: "legs", variant: "tapered" },
        materialFromGroups: ["legs"],
        defaultMaterialId: "mat-oak",
        attributes: {
          ...span(M.seat.width, M.seat.depth, {
            "attach-to": "extra-section",
            "attach-side": "center",
            "attach-match-scale": "xz",
          }),
          toggle: false,
        },
        sortOrder: 11,
      }),
      component("upholstery", "Upholstery", "cushion", [0, backY + M.seat.pad, 0.04], {
        required: true,
        defaultIncluded: true,
        defaultMaterialId: "mat-linen",
        attributes: span(M.cushion.width, M.cushion.depth, {
          "attach-to": "central-seat",
          "attach-side": "center",
          "attach-match-scale": "xz",
          "attach-offset-z": 0.04,
        }),
        sortOrder: 12,
      }),
    ],
    optionGroups: [
      group("layout", "Layout", 0, true, [
        option("layout", "sofa", "Sofa", { defaultSelected: true, sortOrder: 0 }),
        option("layout", "sectional", "Sectional", { sortOrder: 1 }),
        option("layout", "lounge", "Lounge", { sortOrder: 2 }),
      ]),
      group("size", "Size", 1, true, [
        option("size", "compact", "Compact", {
          sortOrder: 0,
          attributes: { "width-cm": 160 },
          bindings: [bind("central-seat", { scale: [0.9, 1, 0.94] })],
        }),
        option("size", "regular", "Regular", {
          defaultSelected: true,
          sortOrder: 1,
          attributes: { "width-cm": 180 },
        }),
        option("size", "deep", "Deep", {
          sortOrder: 2,
          attributes: { "width-cm": 210 },
          bindings: [bind("central-seat", { scale: [1.22, 1, 1.08] })],
        }),
      ]),
      group("upholstery", "Upholstery", 2, true, [
        option("upholstery", "linen", "Linen sand", { defaultSelected: true, materialId: "mat-linen", sortOrder: 0 }),
        option("upholstery", "velvet", "Velvet forest", {
          materialId: "mat-velvet",
          price: { mode: "percent_of_base", bps: 1200 },
          sortOrder: 1,
        }),
        option("upholstery", "leather", "Leather cognac", {
          materialId: "mat-leather",
          price: { mode: "percent_of_base", bps: 2500 },
          sortOrder: 2,
        }),
        option("upholstery", "boucle", "Bouclé ivory", {
          materialId: "mat-boucle",
          price: { mode: "percent_of_base", bps: 800 },
          sortOrder: 3,
        }),
      ]),
      group("legs", "Legs", 3, true, [
        option("legs", "oak", "Oak tapered", {
          defaultSelected: true,
          materialId: "mat-oak",
          bindings: legVariant("tapered"),
          sortOrder: 0,
        }),
        option("legs", "metal", "Blackened steel", {
          materialId: "mat-metal",
          price: { mode: "fixed", amountMinor: 8000 },
          bindings: legVariant("metal"),
          sortOrder: 1,
        }),
        option("legs", "plinth", "Hidden plinth", {
          materialId: "mat-plinth",
          price: { mode: "fixed", amountMinor: 15000 },
          bindings: legVariant("plinth"),
          sortOrder: 2,
        }),
      ]),
      group("back", "Backrest", 4, true, [
        option("back", "low", "Low", { bindings: backVariant("low"), sortOrder: 0 }),
        option("back", "standard", "Standard", { defaultSelected: true, bindings: backVariant("standard"), sortOrder: 1 }),
        option("back", "high", "High", {
          price: { mode: "fixed", amountMinor: 6000 },
          bindings: backVariant("high"),
          sortOrder: 2,
        }),
      ]),
      group("cushions", "Loose cushions", 5, false, [
        option("cushions", "lumbar", "Lumbar", { price: { mode: "fixed", amountMinor: 4000 }, sortOrder: 0 }),
        option("cushions", "throw", "Throw", { price: { mode: "fixed", amountMinor: 3500 }, sortOrder: 1 }),
      ]),
      group("schedule", "Schedule", 6, true, [
        option("schedule", "standard", "Standard", { defaultSelected: true, sortOrder: 0 }),
        option("schedule", "express", "Express", { price: { mode: "fixed", amountMinor: 15000 }, sortOrder: 1 }),
      ]),
    ],
    rules: [
      {
        id: "rule-layout-sofa",
        name: "Sofa layout",
        when: { op: "option_selected", groupKey: "layout", optionKey: "sofa" },
        effects: [...body.map(include), exclude("corner-module")],
      },
      {
        id: "rule-layout-sectional",
        name: "Sectional layout",
        when: { op: "option_selected", groupKey: "layout", optionKey: "sectional" },
        effects: [...body.map(include), include("corner-module"), exclude("left-armrest")],
      },
      {
        id: "rule-layout-lounge",
        name: "Lounge layout",
        when: { op: "option_selected", groupKey: "layout", optionKey: "lounge" },
        effects: [...body.map(include), include("ottoman"), exclude("corner-module")],
      },
      {
        id: "rule-corner-blocks-left",
        name: "Corner replaces the left arm",
        when: { op: "component_included", componentKey: "corner-module" },
        effects: [exclude("left-armrest")],
      },
      ...follow("corner-module", "corner-back"),
      ...follow("corner-module", "corner-legs"),
      ...follow("ottoman", "ottoman-legs"),
      ...follow("extra-section", "extra-legs"),
    ],
    priceRules: [
      {
        id: "price-leather-care",
        name: "Leather care kit",
        when: { op: "option_selected", groupKey: "upholstery", optionKey: "leather" },
        apply: { type: "fixed", amountMinor: 3500, label: "Leather care kit" },
      },
    ],
    viewer: {
      background: "#141311",
      camera: {
        position: [2.55, 1.25, 2.8],
        target: [0, 0.38, 0.05],
        fov: 32,
      },
    },
  };
}

function group(key: string, name: string, sortOrder: number, required: boolean, options: Option[]): ConfiguratorDocument["optionGroups"][number] {
  return {
    id: `grp-${key}`,
    key,
    name,
    selection: key === "cushions" ? "multiple" : "single",
    required,
    options,
    sortOrder,
  };
}
