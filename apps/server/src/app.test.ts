import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import type { AppConfig } from "./config.js";
import { openDatabase } from "./db.js";

const config: AppConfig = {
  adminUsername: "admin",
  adminPasswordHash: hashPassword("test-password"),
  jwtSecret: "test-secret-that-is-long-enough-1234",
  isProduction: false,
};

function makeApp() {
  return createApp(openDatabase(":memory:"), config);
}

async function login(app: ReturnType<typeof makeApp>, password = "test-password") {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "admin", password }),
  });

  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  return { response, cookie };
}

describe("auth", () => {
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
