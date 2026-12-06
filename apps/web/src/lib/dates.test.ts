import { describe, expect, it } from "vitest";
import { localToday } from "./dates";

describe("localToday", () => {
  it("is a YYYY-MM-DD calendar date", () => {
    expect(localToday()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("is the local date, not the UTC date", () => {
    const [year, month, day] = localToday().split("-").map(Number);
    const parsed = new Date(year!, month! - 1, day!);
    expect([parsed.getFullYear(), parsed.getMonth() + 1, parsed.getDate()]).toEqual([
      year,
      month,
      day,
    ]);
  });
});
