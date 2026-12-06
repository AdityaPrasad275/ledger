import { describe, expect, it } from "vitest";
import { TABS, pathForTab, tabFromPath } from "./routes";

describe("tabFromPath", () => {
  it("maps each tab's path back to its id", () => {
    for (const tab of TABS) {
      expect(tabFromPath(tab.path)).toBe(tab.id);
    }
  });

  it("ignores trailing slashes", () => {
    expect(tabFromPath("/accounts/")).toBe("accounts");
    expect(tabFromPath("/")).toBe("net");
  });

  it("falls back to net for an unknown path", () => {
    expect(tabFromPath("/nope")).toBe("net");
  });
});

describe("pathForTab", () => {
  it("round-trips every tab", () => {
    for (const tab of TABS) {
      expect(tabFromPath(pathForTab(tab.id))).toBe(tab.id);
    }
  });

  it("gives every tab a distinct path", () => {
    expect(new Set(TABS.map((tab) => tab.path)).size).toBe(TABS.length);
  });
});
