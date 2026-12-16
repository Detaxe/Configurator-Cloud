import type { ConfiguratorDocument, ConfigurationState, Expr } from "@configurator/config-schema";
import { mulDiv, parseDecimal } from "./money";

type Value =
  | { kind: "money"; amount: bigint }
  | { kind: "scalar"; numerator: bigint; denominator: bigint };

export function evaluateFormula(
  expr: Expr,
  document: ConfiguratorDocument,
  state: ConfigurationState,
): { ok: true; amountMinor: number } | { ok: false; message: string } {
  try {
    const value = evaluateNode(expr, document, state, 0);
    if (typeof value === "string") return { ok: false, message: value };
    if (value.kind !== "money") return { ok: false, message: "A price formula must resolve to money." };
    if (value.amount > BigInt(Number.MAX_SAFE_INTEGER) || value.amount < BigInt(Number.MIN_SAFE_INTEGER)) {
      return { ok: false, message: "Formula result is out of range." };
    }
    return { ok: true, amountMinor: Number(value.amount) };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Formula failed." };
  }
}

function evaluateNode(expr: Expr, document: ConfiguratorDocument, state: ConfigurationState, depth: number): Value | string {
  if (depth > 8) return "Formula is nested too deeply.";
  if (expr.type === "money") return { kind: "money", amount: BigInt(expr.amountMinor) };
  if (expr.type === "scalar") {
    const parsed = parseDecimal(expr.value);
    if (!parsed) return "Scalar is not a decimal.";
    return { kind: "scalar", numerator: parsed.numerator, denominator: parsed.denominator };
  }
  if (expr.type === "ref") {
    if (expr.ref === "product.base") return { kind: "money", amount: BigInt(document.product.basePriceMinor) };
    const key = expr.ref.slice("component.".length);
    const component = document.components.find((item) => item.key === key);
    if (!component) return `Unknown component “${key}”.`;
    const included = state.components[key]?.included === true;
    return { kind: "money", amount: included ? BigInt(component.priceMinor) : 0n };
  }
  if (expr.type === "add" || expr.type === "sub" || expr.type === "min" || expr.type === "max") {
    const values: bigint[] = [];
    for (const arg of expr.args) {
      const child = evaluateNode(arg, document, state, depth + 1);
      if (typeof child === "string") return child;
      if (child.kind !== "money") return "Add, subtract, min, and max accept money only.";
      values.push(child.amount);
    }
    const first = values[0];
    if (first === undefined) return "Formula is missing arguments.";
    if (expr.type === "add") return { kind: "money", amount: values.reduce((sum, value) => sum + value, 0n) };
    if (expr.type === "sub") return { kind: "money", amount: values.slice(1).reduce((sum, value) => sum - value, first) };
    if (expr.type === "min") return { kind: "money", amount: values.reduce((min, value) => (value < min ? value : min), first) };
    return { kind: "money", amount: values.reduce((max, value) => (value > max ? value : max), first) };
  }
  if (expr.type !== "mul" && expr.type !== "div") return "Formula node is not supported.";
  const money = evaluateNode(expr.money, document, state, depth + 1);
  if (typeof money === "string") return money;
  const scalar = evaluateNode(expr.scalar, document, state, depth + 1);
  if (typeof scalar === "string") return scalar;
  if (money.kind !== "money" || scalar.kind !== "scalar") return "Multiply and divide a price by a scalar.";
  if (expr.type === "div" && scalar.numerator === 0n) return "Formula divides by zero.";
  const amount =
    expr.type === "mul"
      ? mulDiv(money.amount, scalar.numerator, scalar.denominator)
      : mulDiv(money.amount, scalar.denominator, scalar.numerator);
  return { kind: "money", amount };
}
