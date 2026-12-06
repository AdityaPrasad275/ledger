import { describe, expect, it } from "vitest";
import { login, makeApp, register, testConfig } from "../../test/helpers.js";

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
    expect(await response.json()).toEqual({ id: expect.any(String), username: "admin" });
  });

  it("creates an account, signs it in, and gives it an empty ledger", async () => {
    const app = makeApp();
    const { response, cookie } = await register(app, "asha", "a-good-password");

    expect(response.status).toBe(201);
    expect(cookie).toContain("ledger_session=");
    expect(await response.json()).toEqual({ id: expect.any(String), username: "asha" });

    const me = await app.request("/api/auth/me", { headers: { cookie } });
    expect(await me.json()).toEqual({ id: expect.any(String), username: "asha" });

    const state = await app.request("/api/state", { headers: { cookie } });
    expect(await state.json()).toEqual({ accounts: [], categories: [] });
  });

  it("can still sign in with the new credentials", async () => {
    const app = makeApp();
    await register(app, "asha", "a-good-password");

    const response = await app.request("/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ username: "asha", password: "a-good-password" }),
    });

    expect(response.status).toBe(200);
  });

  it("rejects a duplicate username", async () => {
    const app = makeApp();
    await register(app, "asha", "a-good-password");
    const { response } = await register(app, "asha", "another-password");

    expect(response.status).toBe(409);
  });

  it("rejects a short password before touching the database", async () => {
    const app = makeApp();
    const { response } = await register(app, "asha", "short");

    expect(response.status).toBe(400);
  });

  it("reports whether a sign-up code is needed", async () => {
    const open = await makeApp().request("/api/auth/config");
    expect(await open.json()).toEqual({ signupCodeRequired: false });

    const gated = makeApp({ ...testConfig, signupCode: "let-me-in" });
    const closed = await gated.request("/api/auth/config");
    expect(await closed.json()).toEqual({ signupCodeRequired: true });
  });

  it("enforces the sign-up code when set", async () => {
    const app = makeApp({ ...testConfig, signupCode: "let-me-in" });

    const denied = await register(app, "asha", "a-good-password");
    expect(denied.response.status).toBe(403);

    const deniedWithWrongCode = await register(app, "asha", "a-good-password", "nope");
    expect(deniedWithWrongCode.response.status).toBe(403);

    const allowed = await register(app, "asha", "a-good-password", "let-me-in");
    expect(allowed.response.status).toBe(201);
  });
});

describe("login rate limiting", () => {
  it("counts attempts per Fly-Client-IP and ignores spoofed X-Forwarded-For", async () => {
    const app = makeApp();
    const attempt = (headers: Record<string, string>) =>
      app.request("/api/auth/login", {
        method: "POST",
        headers: { "content-type": "application/json", ...headers },
        body: JSON.stringify({ username: "admin", password: "wrong" }),
      });

    for (let i = 0; i < 5; i += 1) {
      const response = await attempt({
        "fly-client-ip": "203.0.113.7",
        "x-forwarded-for": `10.0.0.${i}`,
      });
      expect(response.status).toBe(401);
    }

    // A new fake forwarded address must not buy another attempt.
    const limited = await attempt({
      "fly-client-ip": "203.0.113.7",
      "x-forwarded-for": "10.0.0.99",
    });
    expect(limited.status).toBe(429);
    expect(await limited.json()).toMatchObject({ error: { code: "RATE_LIMITED" } });

    // A different real address keeps its own budget.
    const other = await attempt({
      "fly-client-ip": "198.51.100.2",
      "x-forwarded-for": "10.0.0.99",
    });
    expect(other.status).toBe(401);
  });
});
