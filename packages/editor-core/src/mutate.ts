import { validateDocument, type ConfiguratorDocument, type ConfigurationRule, type Material, type Option, type OptionGroup, type PriceRule, type ProductComponent } from "@configurator/config-schema";

export type EditResult = { ok: true; document: ConfiguratorDocument } | { ok: false; message: string };

export function createId(): string {
  return crypto.randomUUID();
}

export function keyFromName(name: string, taken: string[]): string {
  const base =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .replace(/^[0-9]+-?/, "")
      .slice(0, 40) || "item";
  if (!taken.includes(base)) return base;
  let index = 2;
  while (taken.includes(`${base}-${index}`)) index += 1;
  return `${base}-${index}`;
}

export function editDocument(document: ConfiguratorDocument, mutate: (draft: ConfiguratorDocument) => void): EditResult {
  const next = structuredClone(document);
  mutate(next);
  return accept(next);
}

export function accept(document: ConfiguratorDocument): EditResult {
  const result = validateDocument(document);
  if (!result.ok) return { ok: false, message: result.issues.map((issue) => `${issue.path}: ${issue.message}`).join("\n") };
  return { ok: true, document: result.document };
}

export function renameDocument(document: ConfiguratorDocument, name: string): EditResult {
  const next = structuredClone(document);
  next.name = name;
  next.product.name = name;
  return accept(next);
}

export function setBasePrice(document: ConfiguratorDocument, basePriceMinor: number): EditResult {
  const next = structuredClone(document);
  next.product.basePriceMinor = basePriceMinor;
  return accept(next);
}

export function setCurrency(document: ConfiguratorDocument, currency: ConfiguratorDocument["currency"]): EditResult {
  const next = structuredClone(document);
  next.currency = currency;
  return accept(next);
}

export function addComponent(document: ConfiguratorDocument, component: ProductComponent): EditResult {
  const next = structuredClone(document);
  next.components.push(component);
  return accept(next);
}

export function updateComponent(document: ConfiguratorDocument, key: string, patch: Partial<ProductComponent>): EditResult {
  const next = structuredClone(document);
  const component = next.components.find((item) => item.key === key);
  if (!component) return { ok: false, message: "Component was not found." };
  Object.assign(component, patch, { id: component.id, key: component.key });
  return accept(next);
}

export function removeComponent(document: ConfiguratorDocument, key: string): EditResult {
  if (documentIsUsingComponent(document, key)) {
    return { ok: false, message: "Remove the rules and bindings that use this component first." };
  }
  const next = structuredClone(document);
  next.components = next.components.filter((item) => item.key !== key);
  return accept(next);
}

export function addMaterial(document: ConfiguratorDocument, material: Material): EditResult {
  const next = structuredClone(document);
  next.materials.push(material);
  return accept(next);
}

export function updateMaterial(document: ConfiguratorDocument, id: string, patch: Partial<Material>): EditResult {
  const next = structuredClone(document);
  const material = next.materials.find((item) => item.id === id);
  if (!material) return { ok: false, message: "Material was not found." };
  Object.assign(material, patch, { id: material.id });
  return accept(next);
}

export function removeMaterial(document: ConfiguratorDocument, id: string): EditResult {
  const used =
    document.components.some((component) => component.defaultMaterialId === id) ||
    document.optionGroups.some((group) => group.options.some((option) => option.materialId === id));
  if (used) return { ok: false, message: "This material is still assigned." };
  const next = structuredClone(document);
  next.materials = next.materials.filter((item) => item.id !== id);
  return accept(next);
}

export function addOptionGroup(document: ConfiguratorDocument, group: OptionGroup): EditResult {
  const next = structuredClone(document);
  next.optionGroups.push(group);
  return accept(next);
}

export function updateOptionGroup(document: ConfiguratorDocument, key: string, patch: Partial<OptionGroup>): EditResult {
  const next = structuredClone(document);
  const group = next.optionGroups.find((item) => item.key === key);
  if (!group) return { ok: false, message: "Option group was not found." };
  Object.assign(group, patch, { id: group.id, key: group.key, options: patch.options ?? group.options });
  return accept(next);
}

export function removeOptionGroup(document: ConfiguratorDocument, key: string): EditResult {
  const used = document.components.some((component) => component.materialFromGroups.includes(key)) || documentUsesGroup(document, key);
  if (used) return { ok: false, message: "Remove the rules and material links that use this group first." };
  const next = structuredClone(document);
  next.optionGroups = next.optionGroups.filter((item) => item.key !== key);
  return accept(next);
}

export function addOption(document: ConfiguratorDocument, groupKey: string, option: Option): EditResult {
  const next = structuredClone(document);
  const group = next.optionGroups.find((item) => item.key === groupKey);
  if (!group) return { ok: false, message: "Option group was not found." };
  if (group.selection === "single" && option.defaultSelected) {
    for (const existing of group.options) existing.defaultSelected = false;
  }
  group.options.push(option);
  return accept(next);
}

export function updateOption(document: ConfiguratorDocument, groupKey: string, optionKey: string, patch: Partial<Option>): EditResult {
  const next = structuredClone(document);
  const group = next.optionGroups.find((item) => item.key === groupKey);
  const option = group?.options.find((item) => item.key === optionKey);
  if (!group || !option) return { ok: false, message: "Option was not found." };
  if (group.selection === "single" && patch.defaultSelected === true) {
    for (const existing of group.options) existing.defaultSelected = false;
  }
  Object.assign(option, patch, { id: option.id, key: option.key });
  return accept(next);
}

export function removeOption(document: ConfiguratorDocument, groupKey: string, optionKey: string): EditResult {
  const group = document.optionGroups.find((item) => item.key === groupKey);
  if (!group) return { ok: false, message: "Option group was not found." };
  if (group.options.length === 1) return { ok: false, message: "A group needs at least one option." };
  if (documentUsesOption(document, groupKey, optionKey)) {
    return { ok: false, message: "Remove the rules that use this option first." };
  }
  const next = structuredClone(document);
  const target = next.optionGroups.find((item) => item.key === groupKey);
  if (!target) return { ok: false, message: "Option group was not found." };
  target.options = target.options.filter((item) => item.key !== optionKey);
  return accept(next);
}

export function addRule(document: ConfiguratorDocument, rule: ConfigurationRule): EditResult {
  const next = structuredClone(document);
  next.rules.push(rule);
  return accept(next);
}

export function removeRule(document: ConfiguratorDocument, id: string): EditResult {
  const next = structuredClone(document);
  next.rules = next.rules.filter((rule) => rule.id !== id);
  return accept(next);
}

export function addPriceRule(document: ConfiguratorDocument, rule: PriceRule): EditResult {
  const next = structuredClone(document);
  next.priceRules.push(rule);
  return accept(next);
}

export function removePriceRule(document: ConfiguratorDocument, id: string): EditResult {
  const next = structuredClone(document);
  next.priceRules = next.priceRules.filter((rule) => rule.id !== id);
  return accept(next);
}

function documentIsUsingComponent(document: ConfiguratorDocument, key: string): boolean {
  const inBinding = document.optionGroups.some((group) => group.options.some((option) => option.bindings.some((binding) => binding.componentKey === key)));
  const inRule = document.rules.some((rule) => ruleMentionsComponent(rule, key));
  const inFormula = JSON.stringify(document.priceRules).includes(`"component.${key}"`);
  return inBinding || inRule || inFormula;
}

function ruleMentionsComponent(rule: ConfigurationRule, key: string): boolean {
  return JSON.stringify(rule).includes(`"${key}"`);
}

function documentUsesGroup(document: ConfiguratorDocument, key: string): boolean {
  return JSON.stringify(document.rules).includes(`"${key}"`) || JSON.stringify(document.priceRules).includes(`"${key}"`);
}

function documentUsesOption(document: ConfiguratorDocument, groupKey: string, optionKey: string): boolean {
  const text = JSON.stringify({ rules: document.rules, priceRules: document.priceRules });
  return text.includes(`"${groupKey}"`) && text.includes(`"${optionKey}"`);
}
