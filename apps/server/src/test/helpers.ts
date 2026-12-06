import { createApp } from "../app.js";
import { ensureAdminUser } from "../auth/bootstrap.js";
import { hashPassword } from "../auth/password.js";
import { createAuthService } from "../auth/service.js";
import type { AppConfig } from "../config.js";
import { openDatabase } from "../db/connection.js";
import { createLedgerRepository } from "../ledger/repository.js";
import { createLedgerService } from "../ledger/service.js";

export const testConfig: AppConfig = {
  env: "test",
  adminUsername: "admin",
  adminPasswordHash: hashPassword("test-password"),
  jwtSecret: "test-secret-that-is-long-enough-1234",
  cookies: { secure: false },
};

export type TestApp = ReturnType<typeof makeApp>;

export function makeApp(config: AppConfig = testConfig) {
  const db = openDatabase(":memory:");
  // Tests start with the same owner the server bootstraps in production.
  ensureAdminUser(db, config);

  return createApp({
    db,
    auth: createAuthService(config, { db }),
    ledger: createLedgerService({ db, repository: createLedgerRepository(db) }),
    cookies: config.cookies,
  });
}

export async function login(app: TestApp, password = "test-password") {
  const response = await app.request("/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "admin", password }),
  });

  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  return { response, cookie };
}

export async function register(
  app: TestApp,
  username: string,
  password = "friend-password",
  signupCode?: string,
) {
  const response = await app.request("/api/auth/register", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username, password, signupCode }),
  });

  const cookie = response.headers.get("set-cookie")?.split(";")[0] ?? "";
  return { response, cookie };
}

export async function signedInApp() {
  const app = makeApp();
  const { cookie } = await login(app);
  return { app, cookie };
}

/** The app plus a session cookie for a freshly registered, separate user. */
export async function signedInAs(username: string) {
  const app = makeApp();
  const { cookie } = await register(app, username);
  return { app, cookie };
}

export type LedgerStateBody = {
  accounts: Array<{ id: string; path: string; balancePaise: number }>;
  categories: Array<{ id: string; path: string; totalPaise: number }>;
};

export type NodeBody = {
  node: { id: string; path: string; kind: string };
  state: LedgerStateBody;
};

export type TransferBody = {
  transfer: { id: string; amountPaise: number };
  state: LedgerStateBody;
};

export type OperationBody = {
  operation: string;
  transfer: { id: string; amountPaise: number; counterparty: string | null };
  state: LedgerStateBody;
};

export async function postJson<T>(
  app: TestApp,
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

export async function createNode(
  app: TestApp,
  cookie: string,
  body: Record<string, unknown>,
) {
  return postJson<NodeBody>(app, "/api/nodes", cookie, body);
}

export async function createTransfer(
  app: TestApp,
  cookie: string,
  body: Record<string, unknown>,
) {
  return postJson<TransferBody>(app, "/api/transfers", cookie, body);
}

export async function createOperation(
  app: TestApp,
  cookie: string,
  body: Record<string, unknown>,
) {
  return postJson<OperationBody>(app, "/api/operations", cookie, body);
}

export async function getState(app: TestApp, cookie: string) {
  const response = await app.request("/api/state", { headers: { cookie } });
  return (await response.json()) as LedgerStateBody;
}
