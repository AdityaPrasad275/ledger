import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const secret = "x".repeat(32);

describe("loadConfig", () => {
  it("keeps the password source raw instead of hashing it", () => {
    const config = loadConfig({
      ADMIN_PASSWORD: "plain-password",
      JWT_SECRET: secret,
      NODE_ENV: "development",
    });

    expect(config.env).toBe("development");
    expect(config.adminPassword).toBe("plain-password");
    expect(config.adminPasswordHash).toBeUndefined();
  });

  it("keeps an explicitly supplied password hash", () => {
    const config = loadConfig({
      ADMIN_PASSWORD_HASH: "scrypt$salt$hash",
      JWT_SECRET: secret,
      NODE_ENV: "production",
    });

    expect(config.adminPasswordHash).toBe("scrypt$salt$hash");
    expect(config.cookies.secure).toBe(true);
  });

  it("uses the local defaults outside production", () => {
    const config = loadConfig({ NODE_ENV: "development" });

    expect(config.env).toBe("development");
    expect(config.adminUsername).toBe("admin");
    expect(config.jwtSecret).toBe("dev-only-secret-change-me");
    expect(config.cookies.secure).toBe(false);
  });

  it("treats test as a non-production environment", () => {
    const config = loadConfig({ NODE_ENV: "test" });

    expect(config.env).toBe("test");
    expect(config.cookies.secure).toBe(false);
  });

  it("reads an optional sign-up code", () => {
    expect(loadConfig({ NODE_ENV: "development" }).signupCode).toBeUndefined();

    const config = loadConfig({ NODE_ENV: "development", SIGNUP_CODE: "let-me-in" });
    expect(config.signupCode).toBe("let-me-in");
  });

  it("rejects an unknown NODE_ENV instead of silently using development", () => {
    expect(() => loadConfig({ NODE_ENV: "staging" })).toThrow(/NODE_ENV/);
  });

  it("requires a password source in production", () => {
    expect(() => loadConfig({ NODE_ENV: "production", JWT_SECRET: secret })).toThrow(
      /ADMIN_PASSWORD/,
    );
  });

  it("requires a long enough JWT secret in production", () => {
    expect(() =>
      loadConfig({
        NODE_ENV: "production",
        ADMIN_PASSWORD: "plain-password",
        JWT_SECRET: "short",
      }),
    ).toThrow(/JWT_SECRET/);
  });
});
