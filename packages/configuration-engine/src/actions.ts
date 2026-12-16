import type { ConfiguratorDocument, ConfigurationState } from "@configurator/config-schema";
import { evaluateConfiguration, type Evaluation } from "./evaluate";

export type ShopperAction =
  | { type: "toggle_component"; componentKey: string }
  | { type: "select_option"; groupKey: string; optionKey: string };

export function applyShopperAction(
  document: ConfiguratorDocument,
  state: ConfigurationState,
  action: ShopperAction,
): { state: ConfigurationState; evaluation: Evaluation; notice?: string } {
  const current = evaluateConfiguration(document, state);
  if (action.type === "toggle_component") {
    const component = document.components.find((item) => item.key === action.componentKey);
    if (!component) return { state: current.state, evaluation: current, notice: "That component is not in this product." };
    if (component.required) {
      return { state: current.state, evaluation: current, notice: `${component.name} stays in the configuration.` };
    }
    const next = structuredClone(current.state);
    const included = current.state.components[component.key]?.included === true;
    next.components[component.key] = { included: !included };
    const evaluation = evaluateConfiguration(document, next);
    const unchanged = evaluation.state.components[component.key]?.included === included;
    return {
      state: evaluation.state,
      evaluation,
      ...(unchanged ? { notice: "A compatibility rule keeps this module as it is." } : {}),
    };
  }

  const group = document.optionGroups.find((item) => item.key === action.groupKey);
  const option = group?.options.find((item) => item.key === action.optionKey);
  if (!group || !option) return { state: current.state, evaluation: current, notice: "That option is not available." };
  const blocked = [...current.disabledOptions, ...current.forbiddenOptions].find(
    (flag) => flag.groupKey === group.key && flag.optionKey === option.key,
  );
  if (blocked) {
    return {
      state: current.state,
      evaluation: current,
      notice: `${option.name} is unavailable because of “${blocked.ruleName}”.`,
    };
  }
  const next = structuredClone(current.state);
  const selected = next.selections[group.key] ?? [];
  if (group.selection === "single") next.selections[group.key] = [option.key];
  else next.selections[group.key] = selected.includes(option.key) ? selected.filter((key) => key !== option.key) : [...selected, option.key];
  const evaluation = evaluateConfiguration(document, next);
  return { state: evaluation.state, evaluation };
}
