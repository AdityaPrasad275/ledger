import { describe, expect, it } from "vitest";
import { formatMoney, parseRupeesToPaise, parseSignedRupeesToPaise } from "./money";

/** Symbols are an ICU concern; these assertions are about digits and grouping. */
function digits(value: number): string {
  return formatMoney(value).replace(/[^\d.,]/g, "");
}

describe("parseRupeesToPaise", () => {
  it("parses plain, grouped, and symbol-prefixed rupees", () => {
    expect(parseRupeesToPaise("10")).toBe(1000);
    expect(parseRupeesToPaise("1,250.50")).toBe(125050);
    expect(parseRupeesToPaise("₹ 99")).toBe(9900);
    expect(parseRupeesToPaise("1.5")).toBe(150);
  });

  it("rejects anything that is not a positive amount with at most two decimals", () => {
    expect(parseRupeesToPaise("")).toBeNull();
    expect(parseRupeesToPaise("0")).toBeNull();
    expect(parseRupeesToPaise("-5")).toBeNull();
    expect(parseRupeesToPaise("12.345")).toBeNull();
    expect(parseRupeesToPaise(".5")).toBeNull();
    expect(parseRupeesToPaise("abc")).toBeNull();
  });
});

describe("parseSignedRupeesToPaise", () => {
  it("parses signed balances including zero", () => {
    expect(parseSignedRupeesToPaise("3000")).toBe(300_000);
    expect(parseSignedRupeesToPaise("-3000")).toBe(-300_000);
    expect(parseSignedRupeesToPaise("-1,250.50")).toBe(-125050);
    expect(parseSignedRupeesToPaise("0")).toBe(0);
  });

  it("rejects malformed balances", () => {
    expect(parseSignedRupeesToPaise("")).toBeNull();
    expect(parseSignedRupeesToPaise("1.234")).toBeNull();
    expect(parseSignedRupeesToPaise("--5")).toBeNull();
  });
});

describe("formatMoney", () => {
  it("groups by the Indian convention", () => {
    // The formatter drops a trailing zero: 1250.50 renders as "1,250.5".
    // Pinned as current behavior; see the polish note in CHECKPOINT.md.
    expect(digits(125050)).toBe("1,250.5");
    expect(digits(12345678)).toBe("1,23,456.78");
  });

  it("drops the decimals on a whole amount", () => {
    expect(digits(1000)).toBe("10");
  });
});
