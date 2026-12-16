import type { Condition, ConfiguratorDocument, ConfigurationState } from "@configurator/config-schema";

export function matchCondition(
  condition: Condition,
  document: ConfiguratorDocument,
  state: ConfigurationState,
): boolean {
  switch (condition.op) {
    case "and":
      return condition.conditions.every((child) => matchCondition(child, document, state));
    case "or":
      return condition.conditions.some((child) => matchCondition(child, document, state));
    case "not":
      return !matchCondition(condition.condition, document, state);
    case "option_selected":
      return (state.selections[condition.groupKey] ?? []).includes(condition.optionKey);
    case "option_not_selected":
      return !(state.selections[condition.groupKey] ?? []).includes(condition.optionKey);
    case "component_included":
      return state.components[condition.componentKey]?.included === true;
    case "component_excluded":
      return state.components[condition.componentKey]?.included !== true;
    case "attribute_eq":
      return attributesMatch(condition, document, state);
    case "attribute_neq":
      return !attributesMatch(condition, document, state);
    default: {
      const unreachable: never = condition;
      return unreachable;
    }
  }
}

function attributesMatch(
  condition: Extract<Condition, { op: "attribute_eq" | "attribute_neq" }>,
  document: ConfiguratorDocument,
  state: ConfigurationState,
): boolean {
  if (condition.scope === "component") {
    const component = document.components.find((item) => item.key === condition.ownerKey);
    return component?.attributes[condition.attribute] === condition.value;
  }
  const slash = condition.ownerKey.indexOf("/");
  if (slash <= 0) return false;
  const groupKey = condition.ownerKey.slice(0, slash);
  const optionKey = condition.ownerKey.slice(slash + 1);
  if (!(state.selections[groupKey] ?? []).includes(optionKey)) return false;
  const group = document.optionGroups.find((item) => item.key === groupKey);
  const option = group?.options.find((item) => item.key === optionKey);
  return option?.attributes[condition.attribute] === condition.value;
}
