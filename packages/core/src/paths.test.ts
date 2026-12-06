import { describe, expect, it } from "vitest";
import { slugify } from "./paths.js";

describe("slugify", () => {
  it("lowercases and hyphenates", () => {
    expect(slugify("Chai")).toBe("chai");
    expect(slugify("Food & Drink")).toBe("food-drink");
    expect(slugify("UPI / Cash")).toBe("upi-cash");
  });

  it("strips accents without leaving gaps", () => {
    expect(slugify("Café")).toBe("cafe");
    expect(slugify("Rahul's Trip")).toBe("rahul-s-trip");
  });

  it("trims and collapses runs of separators", () => {
    expect(slugify("  food   ")).toBe("food");
    expect(slugify("--food--")).toBe("food");
    expect(slugify("a.b")).toBe("a-b");
  });

  it("returns an empty string when nothing survives", () => {
    expect(slugify("···")).toBe("");
    expect(slugify("   ")).toBe("");
  });

  it("caps the segment at 60 characters", () => {
    expect(slugify("a".repeat(100))).toHaveLength(60);
  });
});
