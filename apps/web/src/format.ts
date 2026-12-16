import { formatMoney } from "@configurator/pricing-engine";

export function euros(amountMinor: number, currency = "EUR"): string {
  return formatMoney(amountMinor, currency, "en-GB");
}

export function bytes(value: number): string {
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${Math.round(value / 1024)} KB`;
  if (value < 1024 * 1024 * 1024) return `${Math.round(value / (1024 * 1024))} MB`;
  return `${Math.round(value / (1024 * 1024 * 1024))} GB`;
}
