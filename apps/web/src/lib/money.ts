import { formatPaise, paise } from "@ledger/core";

/** Parse a rupee string ("1,250.50") into integer paise, or null. */
export function parseRupeesToPaise(input: string): number | null {
  const cleaned = input.replace(/[,\s₹]/g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;

  const [whole = "0", fraction = ""] = cleaned.split(".");
  const value = Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(value) || value <= 0) return null;
  return value;
}

export function formatMoney(value: number): string {
  return formatPaise(paise(value), { maximumFractionDigits: 2 });
}
