import {
  canonicalJson,
  validateDocument,
  type ConfiguratorDocument,
  type ConfigurationState,
  type Effect,
  type Violation,
} from "@configurator/config-schema";
import { matchCondition } from "./match";

const MAX_ITERATIONS = 8;

export type FlaggedOption = {
  groupKey: string;
  optionKey: string;
  ruleId: string;
  ruleName: string;
};

export type Evaluation = {
  state: ConfigurationState;
  violations: Violation[];
  disabledOptions: FlaggedOption[];
  forbiddenOptions: FlaggedOption[];
  iterations: number;
};

export function createDefaultState(document: ConfiguratorDocument): ConfigurationState {
  const components: ConfigurationState["components"] = {};
  for (const component of document.components) {
    components[component.key] = { included: component.defaultIncluded };
  }
  const selections: ConfigurationState["selections"] = {};
  for (const group of document.optionGroups) {
    selections[group.key] = defaultSelection(group);
  }
  return { components, selections };
}

export function evaluateConfiguration(document: ConfiguratorDocument, input?: ConfigurationState): Evaluation {
  const validated = validateDocument(document);
  if (!validated.ok) {
    return {
      state: input ?? { components: {}, selections: {} },
      violations: validated.issues.map((issue) => ({
        code: "invalid_document" as const,
        message: issue.message,
        path: issue.path,
      })),
      disabledOptions: [],
      forbiddenOptions: [],
      iterations: 0,
    };
  }
  const source = validated.document;
  const normalized = normalize(source, input ?? createDefaultState(source));
  const state = normalized.state;
  const violations = [...normalized.violations];
  const disabled = new Map<string, FlaggedOption>();
  const forbidden = new Map<string, FlaggedOption>();
  let iterationViolations: Violation[] = [];
  let iterations = 0;
  let stable = false;
  let cycle = false;

  while (iterations < MAX_ITERATIONS && !cycle) {
    iterations += 1;
    const snapshot = canonicalJson(state);
    disabled.clear();
    forbidden.clear();
    iterationViolations = [];
    const seen = new Set<string>([snapshot]);
    let cursor = snapshot;
    for (const rule of source.rules) {
      if (!matchCondition(rule.when, source, state)) continue;
      for (const effect of rule.effects) {
        applyEffect(effect, rule.id, rule.name, source, state, disabled, forbidden, iterationViolations);
        const signature = canonicalJson(state);
        if (signature === cursor) continue;
        if (seen.has(signature)) {
          cycle = true;
          break;
        }
        seen.add(cursor);
        cursor = signature;
      }
      if (cycle) break;
    }
    if (cycle) break;
    if (canonicalJson(state) === snapshot) {
      stable = true;
      break;
    }
  }

  if (!stable) {
    violations.push({
      code: "rule_limit",
      message: "Rules did not settle. Check for contradictory include and exclude effects.",
    });
  }
  violations.push(...dedupe(iterationViolations));

  for (const component of source.components) {
    if (component.required && state.components[component.key]?.included !== true) {
      violations.push({
        code: "required_component",
        message: `${component.name} is required.`,
        path: component.key,
      });
    }
  }
  for (const group of source.optionGroups) {
    const selected = state.selections[group.key] ?? [];
    if (group.required && selected.length === 0) {
      violations.push({
        code: "required_option",
        message: `${group.name} needs a selection.`,
        path: group.key,
      });
    }
    for (const optionKey of selected) {
      const flagKey = `${group.key}/${optionKey}`;
      if (forbidden.has(flagKey)) {
        violations.push({
          code: "forbidden_option",
          message: `${optionKey} is forbidden in ${group.name}.`,
          path: flagKey,
        });
      }
      if (disabled.has(flagKey)) {
        violations.push({
          code: "disabled_option",
          message: `${optionKey} is disabled in ${group.name}.`,
          path: flagKey,
        });
      }
    }
  }

  return {
    state,
    violations: dedupe(violations),
    disabledOptions: [...disabled.values()],
    forbiddenOptions: [...forbidden.values()],
    iterations,
  };
}

export function controlledComponentKeys(document: ConfiguratorDocument): string[] {
  const keys = new Set<string>();
  for (const rule of document.rules) {
    for (const effect of rule.effects) {
      if (effect.type === "include_component" || effect.type === "exclude_component") keys.add(effect.componentKey);
    }
  }
  return [...keys];
}

function defaultSelection(group: ConfiguratorDocument["optionGroups"][number]): string[] {
  const defaults = [...group.options].filter((option) => option.defaultSelected).sort((a, b) => a.sortOrder - b.sortOrder);
  if (group.selection === "single") {
    const chosen = defaults[0] ?? (group.required ? [...group.options].sort((a, b) => a.sortOrder - b.sortOrder)[0] : undefined);
    return chosen ? [chosen.key] : [];
  }
  return defaults.map((option) => option.key);
}

function normalize(
  document: ConfiguratorDocument,
  input: ConfigurationState,
): { state: ConfigurationState; violations: Violation[] } {
  const violations: Violation[] = [];
  const knownComponents = new Set(document.components.map((component) => component.key));
  for (const key of Object.keys(input.components ?? {})) {
    if (!knownComponents.has(key)) {
      violations.push({ code: "unknown_component", message: `Unknown component "${key}".`, path: key });
    }
  }
  const components: ConfigurationState["components"] = {};
  for (const component of document.components) {
    const given = input.components?.[component.key];
    components[component.key] = { included: given ? given.included === true : component.defaultIncluded };
  }

  const knownGroups = new Set(document.optionGroups.map((group) => group.key));
  for (const key of Object.keys(input.selections ?? {})) {
    if (!knownGroups.has(key)) violations.push({ code: "unknown_option", message: `Unknown group "${key}".`, path: key });
  }
  const selections: ConfigurationState["selections"] = {};
  for (const group of document.optionGroups) {
    const allowed = new Set(group.options.map((option) => option.key));
    const provided = Object.prototype.hasOwnProperty.call(input.selections ?? {}, group.key);
    if (!provided) {
      selections[group.key] = defaultSelection(group);
      continue;
    }
    const unique: string[] = [];
    for (const optionKey of input.selections[group.key] ?? []) {
      if (!allowed.has(optionKey)) {
        violations.push({ code: "unknown_option", message: `Unknown option ${group.key}/${optionKey}.`, path: `${group.key}/${optionKey}` });
        continue;
      }
      if (!unique.includes(optionKey)) unique.push(optionKey);
    }
    selections[group.key] = group.selection === "single" ? unique.slice(0, 1) : unique;
    if (group.required && selections[group.key].length === 0) selections[group.key] = defaultSelection(group);
  }
  return { state: { components, selections }, violations };
}

function applyEffect(
  effect: Effect,
  ruleId: string,
  ruleName: string,
  document: ConfiguratorDocument,
  state: ConfigurationState,
  disabled: Map<string, FlaggedOption>,
  forbidden: Map<string, FlaggedOption>,
  violations: Violation[],
): void {
  if (effect.type === "include_component") {
    const slot = state.components[effect.componentKey];
    if (slot) slot.included = true;
    return;
  }
  if (effect.type === "exclude_component") {
    const component = document.components.find((item) => item.key === effect.componentKey);
    const slot = state.components[effect.componentKey];
    if (!component || !slot) return;
    if (component.required) {
      violations.push({
        code: "conflict",
        message: `${ruleName} cannot remove the required component ${component.name}.`,
        path: component.key,
      });
      slot.included = true;
      return;
    }
    slot.included = false;
    return;
  }
  const flagKey = `${effect.groupKey}/${effect.optionKey}`;
  if (effect.type === "forbid_option") {
    forbidden.set(flagKey, { groupKey: effect.groupKey, optionKey: effect.optionKey, ruleId, ruleName });
    removeSelection(state, effect.groupKey, effect.optionKey);
    return;
  }
  if (effect.type === "disable_option") {
    disabled.set(flagKey, { groupKey: effect.groupKey, optionKey: effect.optionKey, ruleId, ruleName });
    removeSelection(state, effect.groupKey, effect.optionKey);
    return;
  }
  if (effect.type === "enable_option") {
    disabled.delete(flagKey);
    return;
  }
  if (forbidden.has(flagKey)) {
    violations.push({
      code: "conflict",
      message: `${ruleName} requires an option that another rule forbids.`,
      path: flagKey,
    });
    return;
  }
  const group = document.optionGroups.find((item) => item.key === effect.groupKey);
  if (!group) return;
  const selected = state.selections[group.key] ?? [];
  state.selections[group.key] = group.selection === "single" ? [effect.optionKey] : selected.includes(effect.optionKey) ? selected : [...selected, effect.optionKey];
  disabled.delete(flagKey);
}

function removeSelection(state: ConfigurationState, groupKey: string, optionKey: string): void {
  state.selections[groupKey] = (state.selections[groupKey] ?? []).filter((key) => key !== optionKey);
}

function dedupe(violations: Violation[]): Violation[] {
  const seen = new Set<string>();
  const result: Violation[] = [];
  for (const violation of violations) {
    const key = `${violation.code}|${violation.path ?? ""}|${violation.message}`;
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(violation);
  }
  return result;
}
