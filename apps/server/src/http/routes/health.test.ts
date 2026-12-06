import { describe, expect, it } from "vitest";
import { makeApp } from "../../test/helpers.js";

describe("health route", () => {
  it("reports database health without a session", async () => {
    const response = await makeApp().request("/api/health");

    expect(response.status).toBe(200);
    const body = (await response.json()) as { ok: boolean; db: boolean; time: string };
    expect(body.ok).toBe(true);
    expect(body.db).toBe(true);
    expect(typeof body.time).toBe("string");
  });
});
