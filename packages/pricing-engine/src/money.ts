export function applyBps(amountMinor: number, bps: number): number {
  return fromBigInt(mulDiv(BigInt(amountMinor), BigInt(bps), 10_000n));
}

export function mulDiv(amount: bigint, numerator: bigint, denominator: bigint): bigint {
  if (denominator === 0n) throw new Error("Division by zero.");
  const negatives = [amount, numerator, denominator].filter((value) => value < 0n).length;
  const absoluteAmount = amount < 0n ? -amount : amount;
  const absoluteNumerator = numerator < 0n ? -numerator : numerator;
  const absoluteDenominator = denominator < 0n ? -denominator : denominator;
  const product = absoluteAmount * absoluteNumerator;
  const quotient = product / absoluteDenominator;
  const remainder = product % absoluteDenominator;
  const rounded = quotient + (remainder * 2n >= absoluteDenominator ? 1n : 0n);
  return negatives % 2 === 1 ? -rounded : rounded;
}

export function parseDecimal(value: string): { numerator: bigint; denominator: bigint } | null {
  if (!/^-?\d+(\.\d{1,6})?$/.test(value)) return null;
  const negative = value.startsWith("-");
  const unsigned = negative ? value.slice(1) : value;
  const [whole, fraction = ""] = unsigned.split(".");
  const denominator = 10n ** BigInt(fraction.length || 0);
  const digits = `${whole}${fraction}`.replace(/^0+(?=\d)/, "");
  const numerator = BigInt(digits.length === 0 ? "0" : digits) * (negative ? -1n : 1n);
  return { numerator, denominator: fraction.length === 0 ? 1n : denominator };
}

export function majorToMinor(input: string): number | null {
  const trimmed = input.trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const negative = trimmed.startsWith("-");
  const [whole, fraction = ""] = trimmed.replace("-", "").split(".");
  const minor = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(minor)) return null;
  return negative ? -minor : minor;
}

export function minorToMajorInput(amountMinor: number): string {
  const negative = amountMinor < 0;
  const absolute = Math.abs(amountMinor);
  const whole = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

export function percentToBps(input: string): number | null {
  const trimmed = input.trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(trimmed)) return null;
  const negative = trimmed.startsWith("-");
  const [whole, fraction = ""] = trimmed.replace("-", "").split(".");
  const bps = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(bps) || Math.abs(bps) > 100_000) return null;
  return negative ? -bps : bps;
}

export function bpsToPercentInput(bps: number): string {
  const negative = bps < 0;
  const absolute = Math.abs(bps);
  const whole = Math.floor(absolute / 100);
  const fraction = String(absolute % 100).padStart(2, "0");
  return `${negative ? "-" : ""}${whole}.${fraction}`;
}

export function formatMoney(amountMinor: number, currency: string, locale?: string): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency }).format(amountMinor / 100);
}

function fromBigInt(value: bigint): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new Error("Money value is outside the safe integer range.");
  }
  return Number(value);
}
