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
  });

  it("uses the local defaults outside production", () => {
    const config = loadConfig({ NODE_ENV: "development" });

    expect(config.adminUsername).toBe("admin");
    expect(config.jwtSecret).toBe("dev-only-secret-change-me");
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
