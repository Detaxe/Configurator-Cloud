import type { ConfiguratorDocument, ConfigurationState } from "@configurator/config-schema";
import { matchCondition } from "@configurator/configuration-engine";
import { evaluateFormula } from "./formula";
import { applyBps } from "./money";

export type QuoteLine = {
  id: string;
  code: "base" | "component" | "option" | "rule";
  label: string;
  amountMinor: number;
};

export type Quote = {
  currency: ConfiguratorDocument["currency"];
  lines: QuoteLine[];
  totalMinor: number;
};

export type QuoteResult = { ok: true; quote: Quote } | { ok: false; issues: { path: string; message: string }[] };

export function quoteConfiguration(document: ConfiguratorDocument, state: ConfigurationState): QuoteResult {
  const lines: QuoteLine[] = [];
  const issues: { path: string; message: string }[] = [];
  const push = (line: QuoteLine) => {
    if (!Number.isSafeInteger(line.amountMinor)) {
      issues.push({ path: line.id, message: "A price line is out of range." });
      return;
    }
    lines.push(line);
  };

  const base = document.product.basePriceMinor;
  push({ id: "base", code: "base", label: document.product.name, amountMinor: base });

  let componentSum = 0;
  for (const component of [...document.components].sort((left, right) => left.sortOrder - right.sortOrder)) {
    if (state.components[component.key]?.included !== true) continue;
    componentSum += component.priceMinor;
    if (component.priceMinor !== 0) {
      push({ id: `component:${component.key}`, code: "component", label: component.name, amountMinor: component.priceMinor });
    }
  }

  let optionsFixed = 0;
  const percentOptions: { id: string; label: string; bps: number }[] = [];
  for (const group of [...document.optionGroups].sort((left, right) => left.sortOrder - right.sortOrder)) {
    const selected = new Set(state.selections[group.key] ?? []);
    for (const option of [...group.options].sort((left, right) => left.sortOrder - right.sortOrder)) {
      if (!selected.has(option.key)) continue;
      if (option.price.mode === "fixed") {
        optionsFixed += option.price.amountMinor;
        if (option.price.amountMinor !== 0) {
          push({ id: `option:${group.key}/${option.key}`, code: "option", label: option.name, amountMinor: option.price.amountMinor });
        }
      } else if (option.price.mode === "percent_of_base") {
        percentOptions.push({ id: `option:${group.key}/${option.key}`, label: option.name, bps: option.price.bps });
      }
    }
  }
  for (const option of percentOptions) {
    const amountMinor = applyBps(base, option.bps);
    if (amountMinor !== 0) push({ id: option.id, code: "option", label: option.label, amountMinor });
  }

  let running = sum(lines);
  for (const rule of document.priceRules) {
    if (rule.when && !matchCondition(rule.when, document, state)) continue;
    let amountMinor = 0;
    let label = rule.name;
    if (rule.apply.type === "fixed") {
      amountMinor = rule.apply.amountMinor;
      label = rule.apply.label;
    } else if (rule.apply.type === "percent") {
      const basis = rule.apply.basis === "base" ? base : rule.apply.basis === "components" ? componentSum : rule.apply.basis === "options_fixed" ? optionsFixed : running;
      amountMinor = applyBps(basis, rule.apply.bps);
      label = rule.apply.label;
    } else {
      const result = evaluateFormula(rule.apply.expr, document, state);
      if (!result.ok) {
        issues.push({ path: `priceRules.${rule.id}`, message: result.message });
        continue;
      }
      amountMinor = result.amountMinor;
      label = rule.apply.label;
    }
    if (amountMinor !== 0) {
      push({ id: `rule:${rule.id}`, code: "rule", label, amountMinor });
      running += amountMinor;
    }
  }

  if (issues.length > 0) return { ok: false, issues };
  const totalMinor = sum(lines);
  if (!Number.isSafeInteger(totalMinor)) return { ok: false, issues: [{ path: "total", message: "Total is out of range." }] };
  return { ok: true, quote: { currency: document.currency, lines, totalMinor } };
}

function sum(lines: QuoteLine[]): number {
  return lines.reduce((total, line) => total + line.amountMinor, 0);
}
