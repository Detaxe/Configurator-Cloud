import {
  CONDITION_OPS,
  EFFECT_TYPES,
  EXPR_TYPES,
  PERCENT_BASES,
  PROCEDURAL_SHAPES,
  SCHEMA_VERSION,
  SUPPORTED_CURRENCIES,
} from "./constants";

export const CONFIGURATOR_SCHEMA_ID = "https://configurator.studio/schema/configurator/1.0.0.json";

const key = { type: "string", pattern: "^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$" };
const id = { type: "string", pattern: "^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$" };
const color = { type: "string", pattern: "^#[0-9a-fA-F]{6}$" };
const vec3 = { type: "array", minItems: 3, maxItems: 3, items: { type: "number" } };

export function buildConfiguratorJsonSchema(): Record<string, unknown> {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema",
    $id: CONFIGURATOR_SCHEMA_ID,
    title: "ConfiguratorDocument",
    type: "object",
    additionalProperties: false,
    required: ["schemaVersion", "name", "currency", "product", "components", "optionGroups", "materials", "rules", "priceRules", "viewer"],
    properties: {
      schemaVersion: { const: SCHEMA_VERSION },
      name: { type: "string", minLength: 1, maxLength: 120 },
      currency: { enum: [...SUPPORTED_CURRENCIES] },
      product: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "basePriceMinor"],
        properties: {
          id,
          name: { type: "string" },
          sku: { type: "string" },
          basePriceMinor: { type: "integer", minimum: 0 },
        },
      },
      components: { type: "array", items: { $ref: "#/$defs/component" } },
      optionGroups: { type: "array", items: { $ref: "#/$defs/optionGroup" } },
      materials: { type: "array", items: { $ref: "#/$defs/material" } },
      rules: { type: "array", items: { $ref: "#/$defs/rule" } },
      priceRules: { type: "array", items: { $ref: "#/$defs/priceRule" } },
      viewer: { $ref: "#/$defs/viewer" },
    },
    $defs: {
      component: {
        type: "object",
        additionalProperties: false,
        required: ["id", "key", "name", "required", "defaultIncluded", "priceMinor", "mesh", "transform", "materialFromGroups", "attributes", "sortOrder"],
        properties: {
          id,
          key,
          name: { type: "string" },
          required: { type: "boolean" },
          defaultIncluded: { type: "boolean" },
          priceMinor: { type: "integer", minimum: 0 },
          mesh: { $ref: "#/$defs/mesh" },
          transform: { $ref: "#/$defs/transform" },
          defaultMaterialId: id,
          materialFromGroups: { type: "array", items: key },
          attributes: { type: "object" },
          sortOrder: { type: "integer" },
        },
      },
      mesh: {
        oneOf: [
          {
            type: "object",
            additionalProperties: false,
            required: ["type", "shape"],
            properties: { type: { const: "procedural" }, shape: { enum: [...PROCEDURAL_SHAPES] }, variant: key },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["type", "assetId"],
            properties: { type: { const: "glb" }, assetId: id, nodeName: { type: "string" } },
          },
        ],
      },
      transform: {
        type: "object",
        additionalProperties: false,
        required: ["position", "rotation", "scale"],
        properties: { position: vec3, rotation: vec3, scale: vec3 },
      },
      material: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "color", "roughness", "metalness"],
        properties: { id, name: { type: "string" }, color, roughness: { type: "number" }, metalness: { type: "number" }, mapAssetId: id },
      },
      optionGroup: {
        type: "object",
        additionalProperties: false,
        required: ["id", "key", "name", "selection", "required", "options", "sortOrder"],
        properties: {
          id,
          key,
          name: { type: "string" },
          selection: { enum: ["single", "multiple"] },
          required: { type: "boolean" },
          options: { type: "array", items: { $ref: "#/$defs/option" } },
          sortOrder: { type: "integer" },
        },
      },
      option: {
        type: "object",
        additionalProperties: false,
        required: ["id", "key", "name", "price", "attributes", "bindings", "defaultSelected", "sortOrder"],
        properties: {
          id,
          key,
          name: { type: "string" },
          price: { $ref: "#/$defs/optionPrice" },
          materialId: id,
          attributes: { type: "object" },
          bindings: { type: "array", items: { $ref: "#/$defs/binding" } },
          defaultSelected: { type: "boolean" },
          sortOrder: { type: "integer" },
        },
      },
      optionPrice: {
        oneOf: [
          { type: "object", additionalProperties: false, required: ["mode"], properties: { mode: { const: "none" } } },
          {
            type: "object",
            additionalProperties: false,
            required: ["mode", "amountMinor"],
            properties: { mode: { const: "fixed" }, amountMinor: { type: "integer" } },
          },
          {
            type: "object",
            additionalProperties: false,
            required: ["mode", "bps"],
            properties: { mode: { const: "percent_of_base" }, bps: { type: "integer" } },
          },
        ],
      },
      binding: {
        type: "object",
        additionalProperties: false,
        required: ["componentKey"],
        properties: { componentKey: key, position: vec3, rotation: vec3, scale: vec3, variant: key },
      },
      condition: {
        type: "object",
        properties: { op: { enum: [...CONDITION_OPS] } },
        required: ["op"],
      },
      effect: {
        type: "object",
        properties: { type: { enum: [...EFFECT_TYPES] } },
        required: ["type"],
      },
      rule: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "when", "effects"],
        properties: {
          id,
          name: { type: "string" },
          when: { $ref: "#/$defs/condition" },
          effects: { type: "array", items: { $ref: "#/$defs/effect" } },
        },
      },
      priceRule: {
        type: "object",
        additionalProperties: false,
        required: ["id", "name", "apply"],
        properties: { id, name: { type: "string" }, when: { $ref: "#/$defs/condition" }, apply: { $ref: "#/$defs/apply" } },
      },
      apply: {
        type: "object",
        properties: {
          type: { enum: ["fixed", "percent", "formula"] },
          basis: { enum: [...PERCENT_BASES] },
        },
        required: ["type"],
      },
      expr: {
        type: "object",
        properties: { type: { enum: [...EXPR_TYPES] } },
        required: ["type"],
      },
      viewer: {
        type: "object",
        additionalProperties: false,
        required: ["background", "camera"],
        properties: {
          background: color,
          camera: {
            type: "object",
            additionalProperties: false,
            required: ["position", "target", "fov"],
            properties: { position: vec3, target: vec3, fov: { type: "number" } },
          },
        },
      },
    },
  };
}
