import { describe, expect, it } from "vitest";
import { RateLimitError, UnauthorizedError } from "../errors.js";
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

describe("auth service", () => {
  it("logs in and authenticates the issued token", async () => {
    const auth = createAuthService(config);
    const session = await auth.login(credentials);

    expect(session.username).toBe("admin");
    expect(await auth.authenticate(session.token)).toEqual({ username: "admin" });
  });

  it("rejects a wrong password", async () => {
    const auth = createAuthService(config);

    await expect(auth.login({ ...credentials, password: "wrong" })).rejects.toBeInstanceOf(
      UnauthorizedError,
    );
  });

  it("hashes a raw password source once", async () => {
    const auth = createAuthService({
      adminUsername: "admin",
      adminPassword: "plain-password",
      jwtSecret: config.jwtSecret,
    });

    await expect(
      auth.login({ ...credentials, password: "plain-password" }),
    ).resolves.toMatchObject({ username: "admin" });
  });

  it("rate limits failures and lets the window expire", async () => {
    let time = 0;
    const auth = createAuthService(config, {
      rateLimiter: createLoginRateLimiter({
        maxAttempts: 2,
        windowMs: 1_000,
        now: () => time,
      }),
    });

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
    const auth = createAuthService(config);
    expect(await auth.authenticate("not-a-token")).toBeNull();
  });
});
