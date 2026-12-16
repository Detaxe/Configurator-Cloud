import {
  CONDITION_OPS,
  EFFECT_TYPES,
  EXPR_TYPES,
  LIMITS,
  PERCENT_BASES,
  PROCEDURAL_SHAPES,
  SCHEMA_VERSION,
  SUPPORTED_CURRENCIES,
} from "./constants";
import type {
  AttributeValue,
  Condition,
  ConfiguratorDocument,
  Effect,
  Expr,
  Issue,
  ValidateResult,
  Vec3,
} from "./types";

const KEY = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const COLOR = /^#[0-9a-fA-F]{6}$/;
const SCALAR = /^-?\d+(\.\d{1,6})?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function push(issues: Issue[], path: string, message: string): void {
  issues.push({ path, message });
}

function exactKeys(value: Record<string, unknown>, allowed: readonly string[], path: string, issues: Issue[]): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) push(issues, `${path}.${key}`, "Unknown field.");
  }
}

function readString(value: unknown, path: string, issues: Issue[], max: number): string | null {
  if (typeof value !== "string" || value.trim().length === 0 || value.length > max) {
    push(issues, path, `Expected text up to ${max} characters.`);
    return null;
  }
  return value;
}

function readId(value: unknown, path: string, issues: Issue[]): string | null {
  if (typeof value !== "string" || !ID.test(value)) {
    push(issues, path, "Expected an id of letters, numbers, hyphens, or underscores.");
    return null;
  }
  return value;
}

function readKey(value: unknown, path: string, issues: Issue[]): string | null {
  if (typeof value !== "string" || !KEY.test(value) || value.length > LIMITS.key) {
    push(issues, path, "Expected a lowercase key such as left-armrest.");
    return null;
  }
  return value;
}

function readBoolean(value: unknown, path: string, issues: Issue[]): boolean | null {
  if (typeof value !== "boolean") {
    push(issues, path, "Expected true or false.");
    return null;
  }
  return value;
}

function readInteger(value: unknown, path: string, issues: Issue[], min: number, max: number): number | null {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
    push(issues, path, `Expected an integer from ${min} to ${max}.`);
    return null;
  }
  return value;
}

function readUnit(value: unknown, path: string, issues: Issue[]): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 1) {
    push(issues, path, "Expected a number from 0 to 1.");
    return null;
  }
  return value;
}

function readVec3(value: unknown, path: string, issues: Issue[]): Vec3 | null {
  if (
    !Array.isArray(value) ||
    value.length !== 3 ||
    value.some((item) => typeof item !== "number" || !Number.isFinite(item) || Math.abs(item) > LIMITS.maxAbsVector)
  ) {
    push(issues, path, "Expected three finite numbers.");
    return null;
  }
  return [value[0] as number, value[1] as number, value[2] as number];
}

function readAttributes(value: unknown, path: string, issues: Issue[]): Record<string, AttributeValue> | null {
  if (!isRecord(value)) {
    push(issues, path, "Expected an attribute object.");
    return null;
  }
  const entries = Object.entries(value);
  if (entries.length > LIMITS.attributes) {
    push(issues, path, "Too many attributes.");
    return null;
  }
  const attributes: Record<string, AttributeValue> = {};
  for (const [key, entry] of entries) {
    if (!KEY.test(key)) {
      push(issues, `${path}.${key}`, "Attribute names use the same form as keys.");
      continue;
    }
    if (typeof entry === "string") {
      if (entry.length > LIMITS.attributeString) push(issues, `${path}.${key}`, "Attribute text is too long.");
      else attributes[key] = entry;
    } else if (typeof entry === "boolean") {
      attributes[key] = entry;
    } else if (typeof entry === "number" && Number.isFinite(entry) && Math.abs(entry) <= LIMITS.maxAbsVector) {
      attributes[key] = entry;
    } else {
      push(issues, `${path}.${key}`, "Attributes must be text, numbers, or booleans.");
    }
  }
  return attributes;
}

function readCondition(value: unknown, path: string, issues: Issue[], depth: number): Condition | null {
  if (depth > LIMITS.conditionDepth) {
    push(issues, path, "Condition is nested too deeply.");
    return null;
  }
  if (!isRecord(value) || typeof value.op !== "string" || !CONDITION_OPS.includes(value.op as (typeof CONDITION_OPS)[number])) {
    push(issues, path, "Condition needs a known op.");
    return null;
  }
  const op = value.op;
  if (op === "and" || op === "or") {
    exactKeys(value, ["op", "conditions"], path, issues);
    if (!Array.isArray(value.conditions) || value.conditions.length === 0 || value.conditions.length > 20) {
      push(issues, `${path}.conditions`, "Expected a short list of conditions.");
      return null;
    }
    const conditions: Condition[] = [];
    value.conditions.forEach((entry, index) => {
      const child = readCondition(entry, `${path}.conditions[${index}]`, issues, depth + 1);
      if (child) conditions.push(child);
    });
    return conditions.length === value.conditions.length ? { op, conditions } : null;
  }
  if (op === "not") {
    exactKeys(value, ["op", "condition"], path, issues);
    const child = readCondition(value.condition, `${path}.condition`, issues, depth + 1);
    return child ? { op, condition: child } : null;
  }
  if (op === "option_selected" || op === "option_not_selected") {
    exactKeys(value, ["op", "groupKey", "optionKey"], path, issues);
    const groupKey = readKey(value.groupKey, `${path}.groupKey`, issues);
    const optionKey = readKey(value.optionKey, `${path}.optionKey`, issues);
    return groupKey && optionKey ? { op, groupKey, optionKey } : null;
  }
  if (op === "component_included" || op === "component_excluded") {
    exactKeys(value, ["op", "componentKey"], path, issues);
    const componentKey = readKey(value.componentKey, `${path}.componentKey`, issues);
    return componentKey ? { op, componentKey } : null;
  }
  if (op !== "attribute_eq" && op !== "attribute_neq") {
    push(issues, path, "Condition needs a known op.");
    return null;
  }
  exactKeys(value, ["op", "scope", "ownerKey", "attribute", "value"], path, issues);
  if (value.scope !== "component" && value.scope !== "option") {
    push(issues, `${path}.scope`, "Scope must be component or option.");
    return null;
  }
  const scope = value.scope;
  const ownerKey = readString(value.ownerKey, `${path}.ownerKey`, issues, 129);
  const attribute = readKey(value.attribute, `${path}.attribute`, issues);
  let attributeValue: AttributeValue | null = null;
  if (typeof value.value === "string" && value.value.length <= LIMITS.attributeString) attributeValue = value.value;
  else if (typeof value.value === "boolean") attributeValue = value.value;
  else if (typeof value.value === "number" && Number.isFinite(value.value)) attributeValue = value.value;
  else push(issues, `${path}.value`, "Attribute comparison needs text, a number, or a boolean.");
  if (!ownerKey || !attribute || attributeValue === null) return null;
  return { op, scope, ownerKey, attribute, value: attributeValue };
}

function readEffect(value: unknown, path: string, issues: Issue[]): Effect | null {
  if (!isRecord(value) || typeof value.type !== "string" || !EFFECT_TYPES.includes(value.type as (typeof EFFECT_TYPES)[number])) {
    push(issues, path, "Effect needs a known type.");
    return null;
  }
  const type = value.type;
  if (type === "include_component" || type === "exclude_component") {
    exactKeys(value, ["type", "componentKey"], path, issues);
    const componentKey = readKey(value.componentKey, `${path}.componentKey`, issues);
    return componentKey ? { type, componentKey } : null;
  }
  if (type !== "require_option" && type !== "forbid_option" && type !== "disable_option" && type !== "enable_option") {
    push(issues, path, "Effect needs a known type.");
    return null;
  }
  exactKeys(value, ["type", "groupKey", "optionKey"], path, issues);
  const groupKey = readKey(value.groupKey, `${path}.groupKey`, issues);
  const optionKey = readKey(value.optionKey, `${path}.optionKey`, issues);
  if (!groupKey || !optionKey) return null;
  return { type, groupKey, optionKey };
}

function countExprNodes(expr: Expr): number {
  if (expr.type === "add" || expr.type === "sub" || expr.type === "min" || expr.type === "max") {
    return 1 + expr.args.reduce((sum, arg) => sum + countExprNodes(arg), 0);
  }
  if (expr.type === "mul" || expr.type === "div") return 1 + countExprNodes(expr.money) + countExprNodes(expr.scalar);
  return 1;
}

function readExpr(value: unknown, path: string, issues: Issue[], depth: number): Expr | null {
  if (depth > LIMITS.exprDepth) {
    push(issues, path, "Formula is nested too deeply.");
    return null;
  }
  if (!isRecord(value) || typeof value.type !== "string" || !EXPR_TYPES.includes(value.type as (typeof EXPR_TYPES)[number])) {
    push(issues, path, "Formula node needs a known type. JavaScript expressions are not accepted.");
    return null;
  }
  const type = value.type;
  if (type === "money") {
    exactKeys(value, ["type", "amountMinor"], path, issues);
    const amountMinor = readInteger(value.amountMinor, `${path}.amountMinor`, issues, -LIMITS.maxAbsMoney, LIMITS.maxAbsMoney);
    return amountMinor === null ? null : { type: "money", amountMinor };
  }
  if (type === "scalar") {
    exactKeys(value, ["type", "value"], path, issues);
    if (typeof value.value !== "string" || !SCALAR.test(value.value)) {
      push(issues, `${path}.value`, "Scalar must be a decimal string such as 0.5.");
      return null;
    }
    return { type: "scalar", value: value.value };
  }
  if (type === "ref") {
    exactKeys(value, ["type", "ref"], path, issues);
    if (value.ref === "product.base") return { type: "ref", ref: "product.base" };
    if (typeof value.ref === "string" && value.ref.startsWith("component.")) {
      const key = value.ref.slice("component.".length);
      if (KEY.test(key)) return { type: "ref", ref: `component.${key}` };
    }
    push(issues, `${path}.ref`, "Formula refs must be product.base or component.<key>.");
    return null;
  }
  if (type === "add" || type === "sub" || type === "min" || type === "max") {
    exactKeys(value, ["type", "args"], path, issues);
    if (!Array.isArray(value.args) || value.args.length < 2 || value.args.length > 8) {
      push(issues, `${path}.args`, "Expected two to eight formula arguments.");
      return null;
    }
    const args: Expr[] = [];
    value.args.forEach((entry, index) => {
      const child = readExpr(entry, `${path}.args[${index}]`, issues, depth + 1);
      if (child) args.push(child);
    });
    return args.length === value.args.length ? { type, args } : null;
  }
  if (type !== "mul" && type !== "div") {
    push(issues, path, "Formula node needs a known type. JavaScript expressions are not accepted.");
    return null;
  }
  exactKeys(value, ["type", "money", "scalar"], path, issues);
  const money = readExpr(value.money, `${path}.money`, issues, depth + 1);
  const scalar = readExpr(value.scalar, `${path}.scalar`, issues, depth + 1);
  return money && scalar ? { type, money, scalar } : null;
}

function unique(values: string[], path: string, issues: Issue[], label: string): void {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) push(issues, path, `Duplicate ${label} "${value}".`);
    seen.add(value);
  }
}

export function validateDocument(input: unknown): ValidateResult {
  const issues: Issue[] = [];
  if (!isRecord(input)) return { ok: false, issues: [{ path: "$", message: "Document must be an object." }] };
  exactKeys(
    input,
    ["schemaVersion", "name", "currency", "product", "components", "optionGroups", "materials", "rules", "priceRules", "viewer"],
    "$",
    issues,
  );
  if (input.schemaVersion !== SCHEMA_VERSION) {
    push(issues, "$.schemaVersion", `Only schema ${SCHEMA_VERSION} is accepted.`);
  }
  const name = readString(input.name, "$.name", issues, LIMITS.name);
  if (typeof input.currency !== "string" || !SUPPORTED_CURRENCIES.includes(input.currency as (typeof SUPPORTED_CURRENCIES)[number])) {
    push(issues, "$.currency", `Currency must be one of ${SUPPORTED_CURRENCIES.join(", ")}.`);
  }

  if (!isRecord(input.product)) {
    push(issues, "$.product", "Product is required.");
  } else {
    exactKeys(input.product, ["id", "name", "sku", "basePriceMinor"], "$.product", issues);
    readId(input.product.id, "$.product.id", issues);
    readString(input.product.name, "$.product.name", issues, LIMITS.name);
    if (input.product.sku !== undefined) readString(input.product.sku, "$.product.sku", issues, 64);
    readInteger(input.product.basePriceMinor, "$.product.basePriceMinor", issues, 0, LIMITS.maxAbsMoney);
  }

  const componentKeys = new Set<string>();
  const groupKeys = new Set<string>();
  const optionKeys = new Map<string, Set<string>>();
  const materialIds = new Set<string>();

  if (!Array.isArray(input.components) || input.components.length > LIMITS.components) {
    push(issues, "$.components", "Expected a component list.");
  } else {
    input.components.forEach((entry, index) => {
      const path = `$.components[${index}]`;
      if (!isRecord(entry)) {
        push(issues, path, "Component must be an object.");
        return;
      }
      exactKeys(
        entry,
        ["id", "key", "name", "required", "defaultIncluded", "priceMinor", "mesh", "transform", "defaultMaterialId", "materialFromGroups", "attributes", "sortOrder"],
        path,
        issues,
      );
      readId(entry.id, `${path}.id`, issues);
      const key = readKey(entry.key, `${path}.key`, issues);
      if (key) componentKeys.add(key);
      readString(entry.name, `${path}.name`, issues, LIMITS.name);
      readBoolean(entry.required, `${path}.required`, issues);
      readBoolean(entry.defaultIncluded, `${path}.defaultIncluded`, issues);
      readInteger(entry.priceMinor, `${path}.priceMinor`, issues, 0, LIMITS.maxAbsMoney);
      readInteger(entry.sortOrder, `${path}.sortOrder`, issues, 0, 10_000);
      if (entry.defaultMaterialId !== undefined) readId(entry.defaultMaterialId, `${path}.defaultMaterialId`, issues);
      readAttributes(entry.attributes, `${path}.attributes`, issues);
      if (!Array.isArray(entry.materialFromGroups)) push(issues, `${path}.materialFromGroups`, "Expected a list of group keys.");
      else {
        for (const groupKey of entry.materialFromGroups) {
          if (typeof groupKey !== "string" || !KEY.test(groupKey)) push(issues, `${path}.materialFromGroups`, "Invalid group key.");
        }
      }
      if (!isRecord(entry.mesh) || (entry.mesh.type !== "procedural" && entry.mesh.type !== "glb")) {
        push(issues, `${path}.mesh`, "Mesh must be procedural or glb.");
      } else if (entry.mesh.type === "procedural") {
        exactKeys(entry.mesh, ["type", "shape", "variant"], `${path}.mesh`, issues);
        if (typeof entry.mesh.shape !== "string" || !PROCEDURAL_SHAPES.includes(entry.mesh.shape as (typeof PROCEDURAL_SHAPES)[number])) {
          push(issues, `${path}.mesh.shape`, "Unknown procedural shape.");
        }
        if (entry.mesh.variant !== undefined && (typeof entry.mesh.variant !== "string" || !KEY.test(entry.mesh.variant))) {
          push(issues, `${path}.mesh.variant`, "Variant must be a key.");
        }
      } else {
        exactKeys(entry.mesh, ["type", "assetId", "nodeName"], `${path}.mesh`, issues);
        readId(entry.mesh.assetId, `${path}.mesh.assetId`, issues);
        if (entry.mesh.nodeName !== undefined) readString(entry.mesh.nodeName, `${path}.mesh.nodeName`, issues, 120);
      }
      if (!isRecord(entry.transform)) push(issues, `${path}.transform`, "Transform is required.");
      else {
        exactKeys(entry.transform, ["position", "rotation", "scale"], `${path}.transform`, issues);
        readVec3(entry.transform.position, `${path}.transform.position`, issues);
        readVec3(entry.transform.rotation, `${path}.transform.rotation`, issues);
        readVec3(entry.transform.scale, `${path}.transform.scale`, issues);
      }
    });
  }

  if (!Array.isArray(input.optionGroups) || input.optionGroups.length > LIMITS.groups) {
    push(issues, "$.optionGroups", "Expected an option group list.");
  } else {
    input.optionGroups.forEach((entry, index) => {
      const path = `$.optionGroups[${index}]`;
      if (!isRecord(entry)) {
        push(issues, path, "Option group must be an object.");
        return;
      }
      exactKeys(entry, ["id", "key", "name", "selection", "required", "options", "sortOrder"], path, issues);
      readId(entry.id, `${path}.id`, issues);
      const key = readKey(entry.key, `${path}.key`, issues);
      if (key) groupKeys.add(key);
      readString(entry.name, `${path}.name`, issues, LIMITS.name);
      if (entry.selection !== "single" && entry.selection !== "multiple") push(issues, `${path}.selection`, "Selection must be single or multiple.");
      readBoolean(entry.required, `${path}.required`, issues);
      readInteger(entry.sortOrder, `${path}.sortOrder`, issues, 0, 10_000);
      if (!Array.isArray(entry.options) || entry.options.length === 0 || entry.options.length > LIMITS.optionsPerGroup) {
        push(issues, `${path}.options`, "A group needs at least one option.");
        return;
      }
      const keys = new Set<string>();
      let defaults = 0;
      entry.options.forEach((option, optionIndex) => {
        const optionPath = `${path}.options[${optionIndex}]`;
        if (!isRecord(option)) {
          push(issues, optionPath, "Option must be an object.");
          return;
        }
        exactKeys(option, ["id", "key", "name", "price", "materialId", "attributes", "bindings", "defaultSelected", "sortOrder"], optionPath, issues);
        readId(option.id, `${optionPath}.id`, issues);
        const optionKey = readKey(option.key, `${optionPath}.key`, issues);
        if (optionKey) keys.add(optionKey);
        readString(option.name, `${optionPath}.name`, issues, LIMITS.name);
        readBoolean(option.defaultSelected, `${optionPath}.defaultSelected`, issues);
        if (option.defaultSelected === true) defaults += 1;
        readInteger(option.sortOrder, `${optionPath}.sortOrder`, issues, 0, 10_000);
        if (option.materialId !== undefined) readId(option.materialId, `${optionPath}.materialId`, issues);
        readAttributes(option.attributes, `${optionPath}.attributes`, issues);
        if (!isRecord(option.price) || (option.price.mode !== "none" && option.price.mode !== "fixed" && option.price.mode !== "percent_of_base")) {
          push(issues, `${optionPath}.price`, "Price mode must be none, fixed, or percent_of_base.");
        } else if (option.price.mode === "none") {
          exactKeys(option.price, ["mode"], `${optionPath}.price`, issues);
        } else if (option.price.mode === "fixed") {
          exactKeys(option.price, ["mode", "amountMinor"], `${optionPath}.price`, issues);
          readInteger(option.price.amountMinor, `${optionPath}.price.amountMinor`, issues, -LIMITS.maxAbsMoney, LIMITS.maxAbsMoney);
        } else {
          exactKeys(option.price, ["mode", "bps"], `${optionPath}.price`, issues);
          readInteger(option.price.bps, `${optionPath}.price.bps`, issues, -LIMITS.maxAbsBps, LIMITS.maxAbsBps);
        }
        if (!Array.isArray(option.bindings) || option.bindings.length > LIMITS.bindings) {
          push(issues, `${optionPath}.bindings`, "Expected a binding list.");
        } else {
          option.bindings.forEach((binding, bindingIndex) => {
            const bindingPath = `${optionPath}.bindings[${bindingIndex}]`;
            if (!isRecord(binding)) {
              push(issues, bindingPath, "Binding must be an object.");
              return;
            }
            exactKeys(binding, ["componentKey", "position", "rotation", "scale", "variant"], bindingPath, issues);
            readKey(binding.componentKey, `${bindingPath}.componentKey`, issues);
            if (binding.position !== undefined) readVec3(binding.position, `${bindingPath}.position`, issues);
            if (binding.rotation !== undefined) readVec3(binding.rotation, `${bindingPath}.rotation`, issues);
            if (binding.scale !== undefined) readVec3(binding.scale, `${bindingPath}.scale`, issues);
            if (binding.variant !== undefined && (typeof binding.variant !== "string" || !KEY.test(binding.variant))) {
              push(issues, `${bindingPath}.variant`, "Variant must be a key.");
            }
          });
        }
      });
      if (key) optionKeys.set(key, keys);
      if (entry.selection === "single" && defaults > 1) push(issues, path, "A single-select group can mark only one default option.");
    });
  }

  if (!Array.isArray(input.materials) || input.materials.length > LIMITS.materials) {
    push(issues, "$.materials", "Expected a material list.");
  } else {
    input.materials.forEach((entry, index) => {
      const path = `$.materials[${index}]`;
      if (!isRecord(entry)) {
        push(issues, path, "Material must be an object.");
        return;
      }
      exactKeys(entry, ["id", "name", "color", "roughness", "metalness", "mapAssetId"], path, issues);
      const id = readId(entry.id, `${path}.id`, issues);
      if (id) materialIds.add(id);
      readString(entry.name, `${path}.name`, issues, LIMITS.name);
      if (typeof entry.color !== "string" || !COLOR.test(entry.color)) push(issues, `${path}.color`, "Color must be a #rrggbb hex.");
      readUnit(entry.roughness, `${path}.roughness`, issues);
      readUnit(entry.metalness, `${path}.metalness`, issues);
      if (entry.mapAssetId !== undefined) readId(entry.mapAssetId, `${path}.mapAssetId`, issues);
    });
  }

  if (!Array.isArray(input.rules) || input.rules.length > LIMITS.rules) push(issues, "$.rules", "Expected a rule list.");
  else {
    input.rules.forEach((entry, index) => {
      const path = `$.rules[${index}]`;
      if (!isRecord(entry)) {
        push(issues, path, "Rule must be an object.");
        return;
      }
      exactKeys(entry, ["id", "name", "when", "effects"], path, issues);
      readId(entry.id, `${path}.id`, issues);
      readString(entry.name, `${path}.name`, issues, LIMITS.name);
      readCondition(entry.when, `${path}.when`, issues, 0);
      if (!Array.isArray(entry.effects) || entry.effects.length === 0 || entry.effects.length > LIMITS.effects) {
        push(issues, `${path}.effects`, "A rule needs at least one effect.");
      } else entry.effects.forEach((effect, effectIndex) => readEffect(effect, `${path}.effects[${effectIndex}]`, issues));
    });
  }

  if (!Array.isArray(input.priceRules) || input.priceRules.length > LIMITS.priceRules) push(issues, "$.priceRules", "Expected a price rule list.");
  else {
    input.priceRules.forEach((entry, index) => {
      const path = `$.priceRules[${index}]`;
      if (!isRecord(entry)) {
        push(issues, path, "Price rule must be an object.");
        return;
      }
      exactKeys(entry, ["id", "name", "when", "apply"], path, issues);
      readId(entry.id, `${path}.id`, issues);
      readString(entry.name, `${path}.name`, issues, LIMITS.name);
      if (entry.when !== undefined) readCondition(entry.when, `${path}.when`, issues, 0);
      if (!isRecord(entry.apply) || typeof entry.apply.type !== "string" || !["fixed", "percent", "formula"].includes(entry.apply.type)) {
        push(issues, `${path}.apply`, "Price rule needs a fixed, percent, or formula apply block.");
        return;
      }
      if (entry.apply.type === "fixed") {
        exactKeys(entry.apply, ["type", "amountMinor", "label"], `${path}.apply`, issues);
        readInteger(entry.apply.amountMinor, `${path}.apply.amountMinor`, issues, -LIMITS.maxAbsMoney, LIMITS.maxAbsMoney);
        readString(entry.apply.label, `${path}.apply.label`, issues, LIMITS.name);
      } else if (entry.apply.type === "percent") {
        exactKeys(entry.apply, ["type", "basis", "bps", "label"], `${path}.apply`, issues);
        if (typeof entry.apply.basis !== "string" || !PERCENT_BASES.includes(entry.apply.basis as (typeof PERCENT_BASES)[number])) {
          push(issues, `${path}.apply.basis`, "Unknown percent basis.");
        }
        readInteger(entry.apply.bps, `${path}.apply.bps`, issues, -LIMITS.maxAbsBps, LIMITS.maxAbsBps);
        readString(entry.apply.label, `${path}.apply.label`, issues, LIMITS.name);
      } else {
        exactKeys(entry.apply, ["type", "label", "expr"], `${path}.apply`, issues);
        readString(entry.apply.label, `${path}.apply.label`, issues, LIMITS.name);
        const expr = readExpr(entry.apply.expr, `${path}.apply.expr`, issues, 0);
        if (expr && countExprNodes(expr) > LIMITS.exprNodes) push(issues, `${path}.apply.expr`, "Formula has too many nodes.");
      }
    });
  }

  if (!isRecord(input.viewer)) push(issues, "$.viewer", "Viewer settings are required.");
  else {
    exactKeys(input.viewer, ["background", "camera"], "$.viewer", issues);
    if (typeof input.viewer.background !== "string" || !COLOR.test(input.viewer.background)) {
      push(issues, "$.viewer.background", "Background must be a #rrggbb hex.");
    }
    if (!isRecord(input.viewer.camera)) push(issues, "$.viewer.camera", "Camera is required.");
    else {
      exactKeys(input.viewer.camera, ["position", "target", "fov"], "$.viewer.camera", issues);
      readVec3(input.viewer.camera.position, "$.viewer.camera.position", issues);
      readVec3(input.viewer.camera.target, "$.viewer.camera.target", issues);
      if (typeof input.viewer.camera.fov !== "number" || input.viewer.camera.fov < 20 || input.viewer.camera.fov > 80) {
        push(issues, "$.viewer.camera.fov", "Field of view must be between 20 and 80.");
      }
    }
  }

  if (issues.length > 0 || !name) return { ok: false, issues };

  const document = input as ConfiguratorDocument;
  unique(document.components.map((component) => component.id), "$.components", issues, "component id");
  unique(document.components.map((component) => component.key), "$.components", issues, "component key");
  unique(document.optionGroups.map((group) => group.id), "$.optionGroups", issues, "group id");
  unique(document.optionGroups.map((group) => group.key), "$.optionGroups", issues, "group key");
  unique(document.materials.map((material) => material.id), "$.materials", issues, "material id");
  unique(document.rules.map((rule) => rule.id), "$.rules", issues, "rule id");
  unique(document.priceRules.map((rule) => rule.id), "$.priceRules", issues, "price rule id");

  const attachSides = new Set(["left", "right", "front", "back", "center"]);
  const attachScales = new Set(["x", "z", "xz", "all", "perpendicular"]);
  for (const component of document.components) {
    if (component.defaultMaterialId && !materialIds.has(component.defaultMaterialId)) {
      push(issues, `$.components.${component.key}.defaultMaterialId`, "Material does not exist.");
    }
    for (const groupKey of component.materialFromGroups) {
      if (!groupKeys.has(groupKey)) push(issues, `$.components.${component.key}.materialFromGroups`, `Unknown group "${groupKey}".`);
    }
    const attachTo = component.attributes["attach-to"];
    const attachSide = component.attributes["attach-side"];
    const attachPath = `$.components.${component.key}.attributes`;
    if (attachTo !== undefined || attachSide !== undefined) {
      if (typeof attachTo !== "string" || !componentKeys.has(attachTo) || attachTo === component.key) {
        push(issues, `${attachPath}.attach-to`, "attach-to must name another component.");
      }
      if (typeof attachSide !== "string" || !attachSides.has(attachSide)) {
        push(issues, `${attachPath}.attach-side`, "attach-side must be left, right, front, back, or center.");
      }
    }
    const fallback = component.attributes["attach-fallback"];
    if (fallback !== undefined && (typeof fallback !== "string" || !componentKeys.has(fallback) || fallback === component.key)) {
      push(issues, `${attachPath}.attach-fallback`, "attach-fallback must name another component.");
    }
    const matchScale = component.attributes["attach-match-scale"];
    if (matchScale !== undefined && (typeof matchScale !== "string" || !attachScales.has(matchScale))) {
      push(issues, `${attachPath}.attach-match-scale`, "attach-match-scale is not a known mode.");
    }
    for (const key of ["span-x", "span-z", "span-y", "attach-gap", "attach-offset-x", "attach-offset-z"]) {
      const value = component.attributes[key];
      if (value !== undefined && typeof value !== "number") push(issues, `${attachPath}.${key}`, "Expected a number.");
    }
    if ((attachSide === "left" || attachSide === "right") && typeof component.attributes["span-x"] !== "number") {
      push(issues, `${attachPath}.span-x`, "This attachment needs span-x.");
    }
    if ((attachSide === "front" || attachSide === "back") && typeof component.attributes["span-z"] !== "number") {
      push(issues, `${attachPath}.span-z`, "This attachment needs span-z.");
    }
    if (typeof attachTo === "string") {
      const target = document.components.find((item) => item.key === attachTo);
      if (target && (attachSide === "left" || attachSide === "right") && typeof target.attributes["span-x"] !== "number") {
        push(issues, `${attachPath}.attach-to`, `${target.key} needs span-x.`);
      }
      if (target && (attachSide === "front" || attachSide === "back") && typeof target.attributes["span-z"] !== "number") {
        push(issues, `${attachPath}.attach-to`, `${target.key} needs span-z.`);
      }
    }
  }
  for (const group of document.optionGroups) {
    unique(group.options.map((option) => option.id), `$.optionGroups.${group.key}`, issues, "option id");
    unique(group.options.map((option) => option.key), `$.optionGroups.${group.key}`, issues, "option key");
    for (const option of group.options) {
      if (option.materialId && !materialIds.has(option.materialId)) {
        push(issues, `$.optionGroups.${group.key}.${option.key}.materialId`, "Material does not exist.");
      }
      for (const binding of option.bindings) {
        if (!componentKeys.has(binding.componentKey)) {
          push(issues, `$.optionGroups.${group.key}.${option.key}.bindings`, `Unknown component "${binding.componentKey}".`);
        }
      }
    }
  }

  const checkCondition = (condition: Condition, path: string): void => {
    if (condition.op === "and" || condition.op === "or") {
      condition.conditions.forEach((child, index) => checkCondition(child, `${path}[${index}]`));
      return;
    }
    if (condition.op === "not") {
      checkCondition(condition.condition, `${path}.not`);
      return;
    }
    if (condition.op === "option_selected" || condition.op === "option_not_selected") {
      if (!optionKeys.get(condition.groupKey)?.has(condition.optionKey)) {
        push(issues, path, `Unknown option ${condition.groupKey}/${condition.optionKey}.`);
      }
      return;
    }
    if (condition.op === "component_included" || condition.op === "component_excluded") {
      if (!componentKeys.has(condition.componentKey)) push(issues, path, `Unknown component "${condition.componentKey}".`);
      return;
    }
    if (condition.scope === "component" && !componentKeys.has(condition.ownerKey)) {
      push(issues, path, `Unknown component "${condition.ownerKey}".`);
    }
    if (condition.scope === "option") {
      const [groupKey, optionKey] = condition.ownerKey.split("/");
      if (!groupKey || !optionKey || !optionKeys.get(groupKey)?.has(optionKey)) {
        push(issues, path, "Option attribute ownerKey must be group/option.");
      }
    }
  };

  for (const rule of document.rules) {
    checkCondition(rule.when, `$.rules.${rule.id}`);
    for (const effect of rule.effects) {
      if ("componentKey" in effect && !componentKeys.has(effect.componentKey)) {
        push(issues, `$.rules.${rule.id}`, `Unknown component "${effect.componentKey}".`);
      }
      if ("groupKey" in effect && !optionKeys.get(effect.groupKey)?.has(effect.optionKey)) {
        push(issues, `$.rules.${rule.id}`, `Unknown option ${effect.groupKey}/${effect.optionKey}.`);
      }
    }
  }
  for (const rule of document.priceRules) {
    if (rule.when) checkCondition(rule.when, `$.priceRules.${rule.id}`);
    if (rule.apply.type === "formula") checkExprRefs(rule.apply.expr, componentKeys, `$.priceRules.${rule.id}`, issues);
  }

  return issues.length === 0 ? { ok: true, document } : { ok: false, issues };
}

function checkExprRefs(expr: Expr, componentKeys: Set<string>, path: string, issues: Issue[]): void {
  if (expr.type === "ref" && expr.ref.startsWith("component.")) {
    const key = expr.ref.slice("component.".length);
    if (!componentKeys.has(key)) push(issues, path, `Formula references unknown component "${key}".`);
  }
  if (expr.type === "add" || expr.type === "sub" || expr.type === "min" || expr.type === "max") {
    for (const arg of expr.args) checkExprRefs(arg, componentKeys, path, issues);
  }
  if (expr.type === "mul" || expr.type === "div") {
    checkExprRefs(expr.money, componentKeys, path, issues);
    checkExprRefs(expr.scalar, componentKeys, path, issues);
  }
}
