import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { hashPassword } from "./auth/password.js";
import { createAuthService } from "./auth/service.js";
import type { AppConfig } from "./config.js";
import { openDatabase } from "./db.js";
import { createLedgerRepository } from "./ledger/repository.js";
import { createLedgerService } from "./ledger/service.js";

const config: AppConfig = {
  env: "test",
  adminUsername: "admin",
  adminPasswordHash: hashPassword("test-password"),
  jwtSecret: "test-secret-that-is-long-enough-1234",
  cookies: { secure: false },
};

function makeApp() {
  const db = openDatabase(":memory:");
  return createApp({
    db,
    auth: createAuthService(config),
    ledger: createLedgerService({ db, repository: createLedgerRepository(db) }),
    cookies: config.cookies,
  });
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

type LedgerStateBody = {
  accounts: Array<{ id: string; path: string; balancePaise: number }>;
  categories: Array<{ id: string; path: string; totalPaise: number }>;
};

type NodeBody = {
  node: { id: string; path: string; kind: string };
  state: LedgerStateBody;
};

type TransferBody = {
  transfer: { id: string; amountPaise: number };
  state: LedgerStateBody;
};

async function signedInApp() {
  const app = makeApp();
  const { cookie } = await login(app);
  return { app, cookie };
}

async function postJson<T>(
  app: ReturnType<typeof makeApp>,
  path: string,
  cookie: string,
  body: unknown,
): Promise<{ response: Response; body: T }> {
  const response = await app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });
  return { response, body: (await response.json()) as T };
}

async function createNode(
  app: ReturnType<typeof makeApp>,
  cookie: string,
  body: Record<string, unknown>,
) {
  return postJson<NodeBody>(app, "/api/nodes", cookie, body);
}

async function createTransfer(
  app: ReturnType<typeof makeApp>,
  cookie: string,
  body: Record<string, unknown>,
) {
  return postJson<TransferBody>(app, "/api/transfers", cookie, body);
}

async function getState(app: ReturnType<typeof makeApp>, cookie: string) {
  const response = await app.request("/api/state", { headers: { cookie } });
  return (await response.json()) as LedgerStateBody;
}

describe("nodes", () => {
  it("requires a session", async () => {
    const response = await makeApp().request("/api/nodes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "asset", name: "upi" }),
    });
    expect(response.status).toBe(401);
  });

  it("creates an asset with an opening balance from genesis", async () => {
    const { app, cookie } = await signedInApp();
    const { response, body } = await createNode(app, cookie, {
      kind: "asset",
      name: "UPI",
      openingBalancePaise: 500_000,
      openingBalanceDate: "2026-12-01",
    });

    expect(response.status).toBe(201);
    expect(body.node.path).toBe("upi");
    expect(body.state.accounts).toEqual([
      expect.objectContaining({ path: "upi", balancePaise: 500_000 }),
    ]);

    const register = (await (
      await app.request("/api/transfers?accountId=" + body.node.id, { headers: { cookie } })
    ).json()) as { transfers: Array<{ from: { path: string }; to: { path: string } }> };

    expect(register.transfers).toHaveLength(1);
    expect(register.transfers[0]).toMatchObject({
      from: { path: "genesis" },
      to: { path: "upi" },
    });
  });

  it("creates a liability opening balance in the owed direction", async () => {
    const { app, cookie } = await signedInApp();
    const { body } = await createNode(app, cookie, {
      kind: "liability",
      name: "Card",
      openingBalancePaise: 300_000,
      openingBalanceDate: "2026-12-01",
    });

    expect(body.state.accounts).toEqual([
      expect.objectContaining({ path: "card", balancePaise: 300_000 }),
    ]);
  });

  it("derives a child category path from its parent", async () => {
    const { app, cookie } = await signedInApp();
    const food = await createNode(app, cookie, { kind: "expense", name: "Food" });
    const chai = await createNode(app, cookie, {
      kind: "expense",
      name: "Chai",
      parentId: food.body.node.id,
    });

    expect(chai.response.status).toBe(201);
    expect(chai.body.node.path).toBe("food/chai");
  });

  it("rejects a duplicate path", async () => {
    const { app, cookie } = await signedInApp();
    await createNode(app, cookie, { kind: "asset", name: "UPI" });
    const second = await createNode(app, cookie, { kind: "asset", name: "upi" });
    expect(second.response.status).toBe(409);
  });

  it("rejects an opening balance on a category", async () => {
    const { app, cookie } = await signedInApp();
    const { response } = await createNode(app, cookie, {
      kind: "expense",
      name: "Food",
      openingBalancePaise: 10_000,
    });
    expect(response.status).toBe(400);
  });

  it("rejects a missing parent", async () => {
    const { app, cookie } = await signedInApp();
    const { response } = await createNode(app, cookie, {
      kind: "expense",
      name: "Chai",
      parentId: "missing",
    });
    expect(response.status).toBe(404);
  });
});

describe("transfers", () => {
  async function ledger() {
    const { app, cookie } = await signedInApp();
    const upi = await createNode(app, cookie, {
      kind: "asset",
      name: "UPI",
      openingBalancePaise: 500_000,
      openingBalanceDate: "2026-12-01",
    });
    const food = await createNode(app, cookie, { kind: "expense", name: "Food" });
    const chai = await createNode(app, cookie, {
      kind: "expense",
      name: "Chai",
      parentId: food.body.node.id,
    });
    return { app, cookie, upi: upi.body.node.id, food: food.body.node.id, chai: chai.body.node.id };
  }

  it("records a spend and moves the account and category totals", async () => {
    const { app, cookie, upi, chai } = await ledger();
    const { response, body } = await createTransfer(app, cookie, {
      fromId: upi,
      toId: chai,
      amountPaise: 1_000,
      date: "2026-12-05",
      note: "chai",
    });

    expect(response.status).toBe(201);
    expect(body.transfer.amountPaise).toBe(1_000);

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(499_000);
    expect(state.categories.find((category) => category.path === "food")?.totalPaise).toBe(1_000);
    expect(state.categories.find((category) => category.path === "food/chai")?.totalPaise).toBe(
      1_000,
    );
  });

  it("is idempotent on a retried transfer id", async () => {
    const { app, cookie, upi, food } = await ledger();
    const payload = {
      id: "retry-1",
      fromId: upi,
      toId: food,
      amountPaise: 2_000,
      date: "2026-12-05",
    };

    const first = await createTransfer(app, cookie, payload);
    const second = await createTransfer(app, cookie, payload);
    expect(first.response.status).toBe(201);
    expect(second.response.status).toBe(200);

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(498_000);
  });

  it("rejects category to category", async () => {
    const { app, cookie, food } = await ledger();
    const salary = await createNode(app, cookie, { kind: "income", name: "Salary" });
    const { response } = await createTransfer(app, cookie, {
      fromId: food,
      toId: salary.body.node.id,
      amountPaise: 1_000,
      date: "2026-12-05",
    });
    expect(response.status).toBe(400);
  });

  it("rejects the same node and non-positive amounts", async () => {
    const { app, cookie, upi } = await ledger();

    for (const body of [
      { fromId: upi, toId: upi, amountPaise: 1_000, date: "2026-12-05" },
      { fromId: upi, toId: upi, amountPaise: 0, date: "2026-12-05" },
    ]) {
      const { response } = await createTransfer(app, cookie, body);
      expect(response.status).toBe(400);
    }
  });

  it("rejects an impossible date", async () => {
    const { app, cookie, upi, food } = await ledger();
    const { response } = await createTransfer(app, cookie, {
      fromId: upi,
      toId: food,
      amountPaise: 1_000,
      date: "2026-02-30",
    });
    expect(response.status).toBe(400);
  });

  it("lists the register newest first and filters it", async () => {
    const { app, cookie, upi, food } = await ledger();

    await createTransfer(app, cookie, {
      id: "t-old",
      fromId: upi,
      toId: food,
      amountPaise: 1_000,
      date: "2026-12-01",
    });
    await createTransfer(app, cookie, {
      id: "t-new",
      fromId: upi,
      toId: food,
      amountPaise: 2_000,
      date: "2026-12-05",
    });

    const all = (await (
      await app.request("/api/transfers", { headers: { cookie } })
    ).json()) as { transfers: Array<{ id: string; from: { path: string }; to: { path: string } }> };

    expect(all.transfers.map((transfer) => transfer.id)).toEqual([
      "t-new",
      "t-old",
      "opening-" + upi,
    ]);
    expect(all.transfers[0]).toMatchObject({ from: { path: "upi" }, to: { path: "food" } });

    const narrowed = (await (
      await app.request("/api/transfers?from=2026-12-02&to=2026-12-05", {
        headers: { cookie },
      })
    ).json()) as { transfers: Array<{ id: string }> };
    expect(narrowed.transfers.map((transfer) => transfer.id)).toEqual(["t-new"]);

    const byCategory = (await (
      await app.request("/api/transfers?categoryPath=food", { headers: { cookie } })
    ).json()) as { transfers: Array<{ id: string }> };
    expect(byCategory.transfers.map((transfer) => transfer.id)).toEqual(["t-new", "t-old"]);
  });
});

describe("errors", () => {
  it("maps validation failures to the standard error shape", async () => {
    const { app, cookie } = await signedInApp();
    const { response, body } = await createNode(app, cookie, {
      kind: "not-a-kind",
      name: "",
    });

    expect(response.status).toBe(400);
    const errorBody = body as unknown as {
      error: { code: string; message: string; details?: unknown[] };
    };
    expect(errorBody.error.code).toBe("VALIDATION");
    expect(typeof errorBody.error.message).toBe("string");
    expect(Array.isArray(errorBody.error.details)).toBe(true);
  });

  it("maps auth failures to the standard error shape", async () => {
    const response = await makeApp().request("/api/state");
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "UNAUTHORIZED", message: "Not signed in." },
    });
  });

  it("rejects a cross-origin mutation", async () => {
    const { app, cookie } = await signedInApp();
    const response = await app.request("/api/nodes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie,
        origin: "https://evil.example",
      },
      body: JSON.stringify({ kind: "asset", name: "UPI" }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: "FORBIDDEN", message: "Bad origin." },
    });
  });
});
