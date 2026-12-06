import { describe, expect, it } from "vitest";
import { openDatabase } from "../db/connection.js";
import {
  ConflictError,
  ForbiddenError,
  RateLimitError,
  UnauthorizedError,
  ValidationError,
} from "../errors.js";
import { ensureAdminUser } from "./bootstrap.js";
import { hashPassword } from "./password.js";
import { createLoginRateLimiter } from "./rate-limit.js";
import { createAuthService } from "./service.js";

const config = {
  adminUsername: "admin",
  adminPasswordHash: hashPassword("correct-password"),
  jwtSecret: "test-secret-that-is-long-enough-1234",
};

const credentials = {
  username: "admin",
  password: "correct-password",
  ip: "127.0.0.1",
};

function makeAuth(
  overrides: Partial<typeof config> & { signupCode?: string } = {},
  rateLimiter?: ReturnType<typeof createLoginRateLimiter>,
) {
  const resolved = { ...config, ...overrides };
  const db = openDatabase(":memory:");
  ensureAdminUser(db, resolved);
  return createAuthService(resolved, { db, rateLimiter });
}

describe("auth service", () => {
  it("logs in and authenticates the issued token", async () => {
    const auth = makeAuth();
    const session = await auth.login(credentials);

    expect(session.username).toBe("admin");
    expect(await auth.authenticate(session.token)).toEqual({
      id: session.userId,
      username: "admin",
    });
  });

  it("rejects a wrong password", async () => {
    const auth = makeAuth();

    await expect(auth.login({ ...credentials, password: "wrong" })).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it("rejects an unknown username", async () => {
    const auth = makeAuth();

    await expect(
      auth.login({ ...credentials, username: "nobody" }),
    ).rejects.toBeInstanceOf(UnauthorizedError);
  });

  it("hashes a raw password source once", async () => {
    const auth = makeAuth({ adminPassword: "plain-password", adminPasswordHash: undefined });

    await expect(
      auth.login({ ...credentials, password: "plain-password" }),
    ).resolves.toMatchObject({ username: "admin" });
  });

  it("rate limits failures and lets the window expire", async () => {
    let time = 0;
    const auth = makeAuth(
      {},
      createLoginRateLimiter({
        maxAttempts: 2,
        windowMs: 1_000,
        now: () => time,
      }),
    );

    await expect(auth.login({ ...credentials, password: "wrong" })).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    await expect(auth.login({ ...credentials, password: "wrong" })).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
    await expect(auth.login(credentials)).rejects.toBeInstanceOf(RateLimitError);

    time = 1_001;
    await expect(auth.login(credentials)).resolves.toMatchObject({ username: "admin" });
  });

  it("returns null for an invalid token", async () => {
    const auth = makeAuth();
    expect(await auth.authenticate("not-a-token")).toBeNull();
  });

  it("registers a user who can then sign in", async () => {
    const auth = makeAuth();
    const session = await auth.register({
      username: "asha",
      password: "a-good-password",
      ip: "127.0.0.1",
    });

    expect(session.username).toBe("asha");
    expect(await auth.authenticate(session.token)).toEqual({
      id: session.userId,
      username: "asha",
    });

    const again = await auth.login({
      username: "asha",
      password: "a-good-password",
      ip: "127.0.0.1",
    });
    expect(again.userId).toBe(session.userId);
  });

  it("rejects a duplicate username regardless of case", async () => {
    const auth = makeAuth();
    await auth.register({ username: "asha", password: "a-good-password", ip: "127.0.0.1" });

    await expect(
      auth.register({ username: "ASHA", password: "another-password", ip: "127.0.0.1" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("reserves the owner username", async () => {
    const auth = makeAuth();

    await expect(
      auth.register({ username: "Admin", password: "another-password", ip: "127.0.0.1" }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("rejects a password that is too short", async () => {
    const auth = makeAuth();

    await expect(
      auth.register({ username: "asha", password: "short", ip: "127.0.0.1" }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("requires the sign-up code when the server has one", async () => {
    const auth = makeAuth({ signupCode: "let-me-in" });

    expect(auth.signupCodeRequired).toBe(true);
    await expect(
      auth.register({ username: "asha", password: "a-good-password", ip: "127.0.0.1" }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      auth.register({
        username: "asha",
        password: "a-good-password",
        ip: "127.0.0.1",
        signupCode: "wrong",
      }),
    ).rejects.toBeInstanceOf(ForbiddenError);

    await expect(
      auth.register({
        username: "asha",
        password: "a-good-password",
        ip: "127.0.0.1",
        signupCode: "let-me-in",
      }),
    ).resolves.toMatchObject({ username: "asha" });
  });
});
