export const SCHEMA_VERSION = "1.0.0" as const;

export const SUPPORTED_CURRENCIES = [
  "EUR",
  "USD",
  "GBP",
  "RUB",
  "CHF",
  "SEK",
  "NOK",
  "DKK",
  "PLN",
  "CZK",
] as const;

export const PROCEDURAL_SHAPES = [
  "seat",
  "arm-left",
  "arm-right",
  "corner",
  "ottoman",
  "backrest",
  "legs",
  "cushion",
  "box",
] as const;

export const CONDITION_OPS = [
  "and",
  "or",
  "not",
  "option_selected",
  "option_not_selected",
  "component_included",
  "component_excluded",
  "attribute_eq",
  "attribute_neq",
] as const;

export const EFFECT_TYPES = [
  "include_component",
  "exclude_component",
  "require_option",
  "forbid_option",
  "disable_option",
  "enable_option",
] as const;

export const PRICE_APPLY_TYPES = ["fixed", "percent", "formula"] as const;

export const PERCENT_BASES = ["base", "components", "options_fixed", "subtotal"] as const;

export const EXPR_TYPES = ["money", "scalar", "ref", "add", "sub", "min", "max", "mul", "div"] as const;

export const LIMITS = {
  name: 120,
  text: 400,
  key: 64,
  id: 64,
  components: 200,
  groups: 80,
  optionsPerGroup: 80,
  materials: 80,
  rules: 200,
  priceRules: 100,
  effects: 24,
  conditionDepth: 8,
  exprDepth: 8,
  exprNodes: 40,
  attributes: 24,
  bindings: 24,
  attributeString: 80,
  maxAbsMoney: 100_000_000_000,
  maxAbsBps: 100_000,
  maxAbsVector: 1000,
} as const;

export type CurrencyCode = (typeof SUPPORTED_CURRENCIES)[number];
export type ProceduralShape = (typeof PROCEDURAL_SHAPES)[number];
export type ConditionOp = (typeof CONDITION_OPS)[number];
export type EffectType = (typeof EFFECT_TYPES)[number];
export type PercentBasis = (typeof PERCENT_BASES)[number];
