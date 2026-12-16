import type { ConfiguratorDocument } from "@configurator/config-schema";

export type Selection =
  | { kind: "product" }
  | { kind: "component"; key: string }
  | { kind: "group"; key: string }
  | { kind: "option"; groupKey: string; optionKey: string }
  | { kind: "material"; id: string }
  | { kind: "rule"; id: string }
  | { kind: "price"; id: string }
  | { kind: "publish" };

export function keepSelection(document: ConfiguratorDocument, selection: Selection): Selection {
  if (selection.kind === "component" && !document.components.some((item) => item.key === selection.key)) return { kind: "product" };
  if (selection.kind === "group" && !document.optionGroups.some((item) => item.key === selection.key)) return { kind: "product" };
  if (selection.kind === "option") {
    const group = document.optionGroups.find((item) => item.key === selection.groupKey);
    if (!group?.options.some((item) => item.key === selection.optionKey)) return { kind: "product" };
  }
  if (selection.kind === "material" && !document.materials.some((item) => item.id === selection.id)) return { kind: "product" };
  if (selection.kind === "rule" && !document.rules.some((item) => item.id === selection.id)) return { kind: "product" };
  if (selection.kind === "price" && !document.priceRules.some((item) => item.id === selection.id)) return { kind: "product" };
  return selection;
}
