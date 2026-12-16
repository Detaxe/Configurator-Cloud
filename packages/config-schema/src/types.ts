import type { CurrencyCode, PercentBasis, ProceduralShape, SCHEMA_VERSION } from "./constants";

export type Vec3 = [number, number, number];

export type AttributeValue = string | number | boolean;

export type Transform = {
  position: Vec3;
  rotation: Vec3;
  scale: Vec3;
};

export type MeshSource =
  | { type: "procedural"; shape: ProceduralShape; variant?: string }
  | { type: "glb"; assetId: string; nodeName?: string };

export type Material = {
  id: string;
  name: string;
  color: string;
  roughness: number;
  metalness: number;
  mapAssetId?: string;
};

export type ProductComponent = {
  id: string;
  key: string;
  name: string;
  required: boolean;
  defaultIncluded: boolean;
  priceMinor: number;
  mesh: MeshSource;
  transform: Transform;
  defaultMaterialId?: string;
  materialFromGroups: string[];
  attributes: Record<string, AttributeValue>;
  sortOrder: number;
};

export type OptionPrice =
  | { mode: "none" }
  | { mode: "fixed"; amountMinor: number }
  | { mode: "percent_of_base"; bps: number };

export type Binding = {
  componentKey: string;
  position?: Vec3;
  rotation?: Vec3;
  scale?: Vec3;
  variant?: string;
};

export type Option = {
  id: string;
  key: string;
  name: string;
  price: OptionPrice;
  materialId?: string;
  attributes: Record<string, AttributeValue>;
  bindings: Binding[];
  defaultSelected: boolean;
  sortOrder: number;
};

export type OptionGroup = {
  id: string;
  key: string;
  name: string;
  selection: "single" | "multiple";
  required: boolean;
  options: Option[];
  sortOrder: number;
};

export type Condition =
  | { op: "and"; conditions: Condition[] }
  | { op: "or"; conditions: Condition[] }
  | { op: "not"; condition: Condition }
  | { op: "option_selected"; groupKey: string; optionKey: string }
  | { op: "option_not_selected"; groupKey: string; optionKey: string }
  | { op: "component_included"; componentKey: string }
  | { op: "component_excluded"; componentKey: string }
  | {
      op: "attribute_eq" | "attribute_neq";
      scope: "component" | "option";
      ownerKey: string;
      attribute: string;
      value: AttributeValue;
    };

export type Effect =
  | { type: "include_component"; componentKey: string }
  | { type: "exclude_component"; componentKey: string }
  | { type: "require_option"; groupKey: string; optionKey: string }
  | { type: "forbid_option"; groupKey: string; optionKey: string }
  | { type: "disable_option"; groupKey: string; optionKey: string }
  | { type: "enable_option"; groupKey: string; optionKey: string };

export type ConfigurationRule = {
  id: string;
  name: string;
  when: Condition;
  effects: Effect[];
};

export type Expr =
  | { type: "money"; amountMinor: number }
  | { type: "scalar"; value: string }
  | { type: "ref"; ref: "product.base" | `component.${string}` }
  | { type: "add" | "sub" | "min" | "max"; args: Expr[] }
  | { type: "mul" | "div"; money: Expr; scalar: Expr };

export type PriceRule = {
  id: string;
  name: string;
  when?: Condition;
  apply:
    | { type: "fixed"; amountMinor: number; label: string }
    | { type: "percent"; basis: PercentBasis; bps: number; label: string }
    | { type: "formula"; label: string; expr: Expr };
};

export type ViewerSettings = {
  background: string;
  camera: {
    position: Vec3;
    target: Vec3;
    fov: number;
  };
};

export type ConfiguratorDocument = {
  schemaVersion: typeof SCHEMA_VERSION;
  name: string;
  currency: CurrencyCode;
  product: {
    id: string;
    name: string;
    sku?: string;
    basePriceMinor: number;
  };
  components: ProductComponent[];
  optionGroups: OptionGroup[];
  materials: Material[];
  rules: ConfigurationRule[];
  priceRules: PriceRule[];
  viewer: ViewerSettings;
};

export type ConfigurationState = {
  components: Record<string, { included: boolean }>;
  selections: Record<string, string[]>;
};

export type ViolationCode =
  | "required_component"
  | "required_option"
  | "forbidden_option"
  | "disabled_option"
  | "conflict"
  | "unknown_component"
  | "unknown_option"
  | "rule_limit"
  | "invalid_document";

export type Violation = {
  code: ViolationCode;
  message: string;
  path?: string;
};

export type VisualMaterial = {
  color: string;
  roughness: number;
  metalness: number;
  mapAssetId?: string;
};

export type VisualNode = {
  id: string;
  key: string;
  name: string;
  visible: boolean;
  mesh: MeshSource;
  transform: Transform;
  material: VisualMaterial;
};

export type VisualScene = {
  background: string;
  camera: ViewerSettings["camera"];
  nodes: VisualNode[];
};

export type Issue = {
  path: string;
  message: string;
};

export type ValidateResult =
  | { ok: true; document: ConfiguratorDocument }
  | { ok: false; issues: Issue[] };
