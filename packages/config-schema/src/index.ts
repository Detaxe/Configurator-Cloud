export {
  CONDITION_OPS,
  EFFECT_TYPES,
  EXPR_TYPES,
  LIMITS,
  PERCENT_BASES,
  PRICE_APPLY_TYPES,
  PROCEDURAL_SHAPES,
  SCHEMA_VERSION,
  SUPPORTED_CURRENCIES,
} from "./constants";
export type { ConditionOp, CurrencyCode, EffectType, PercentBasis, ProceduralShape } from "./constants";
export { CONFIGURATOR_SCHEMA_ID, buildConfiguratorJsonSchema } from "./json-schema";
export { canonicalJson } from "./canonical";
export { collectAssetIds } from "./assets";
export { validateDocument } from "./validate";
export { blankDocument } from "./examples/blank";
export { modularSofaDocument } from "./examples/modular-sofa";
export { SOFA_METRICS } from "./examples/sofa-metrics";
export type {
  AttributeValue,
  Binding,
  Condition,
  ConfigurationRule,
  ConfigurationState,
  ConfiguratorDocument,
  Effect,
  Expr,
  Issue,
  Material,
  MeshSource,
  Option,
  OptionGroup,
  OptionPrice,
  PriceRule,
  ProductComponent,
  Transform,
  ValidateResult,
  Vec3,
  ViewerSettings,
  Violation,
  ViolationCode,
  VisualMaterial,
  VisualNode,
  VisualScene,
} from "./types";
