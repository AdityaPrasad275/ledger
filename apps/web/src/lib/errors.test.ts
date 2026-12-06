import { describe, expect, it } from "vitest";
import { messageOf } from "./errors";

describe("messageOf", () => {
  it("prefers the error's own message", () => {
    expect(messageOf(new Error("Nope."), "Could not save.")).toBe("Nope.");
  });

  it("falls back when the message is blank", () => {
    expect(messageOf(new Error(""), "Could not save.")).toBe("Could not save.");
  });

  it("falls back for anything that is not an error", () => {
    expect(messageOf("oops", "Could not save.")).toBe("Could not save.");
    expect(messageOf(undefined, "Could not save.")).toBe("Could not save.");
  });
});
