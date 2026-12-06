import { describe, expect, it } from "vitest";
import { login, makeApp } from "../../test/helpers.js";

describe("auth routes", () => {
  it("rejects a wrong password", async () => {
    const { response } = await login(makeApp(), "wrong");
    expect(response.status).toBe(401);
  });

  it("sets a session cookie on success", async () => {
    const { response, cookie } = await login(makeApp());
    expect(response.status).toBe(200);
    expect(cookie).toContain("ledger_session=");
  });

  it("guards the state route", async () => {
    const response = await makeApp().request("/api/state");
    expect(response.status).toBe(401);
  });

  it("returns state with a session", async () => {
    const app = makeApp();
    const { cookie } = await login(app);
    const response = await app.request("/api/state", { headers: { cookie } });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { accounts: unknown[]; categories: unknown[] };
    expect(body.accounts).toEqual([]);
    expect(body.categories).toEqual([]);
  });

  it("returns the signed-in user", async () => {
    const app = makeApp();
    const { cookie } = await login(app);
    const response = await app.request("/api/auth/me", { headers: { cookie } });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ username: "admin" });
  });
});
