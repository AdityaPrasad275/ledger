import { hashPassword } from "./auth/password.js";

export interface AppConfig {
  adminUsername: string;
  adminPasswordHash: string;
  jwtSecret: string;
  isProduction: boolean;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === "production";
  const adminUsername = env.ADMIN_USERNAME ?? "admin";

  const adminPasswordHash =
    env.ADMIN_PASSWORD_HASH ??
    (env.ADMIN_PASSWORD ? hashPassword(env.ADMIN_PASSWORD) : undefined) ??
    (!isProduction ? hashPassword("admin") : undefined);

  if (!adminPasswordHash) {
    throw new Error("Set ADMIN_PASSWORD or ADMIN_PASSWORD_HASH.");
  }

  const jwtSecret = env.JWT_SECRET ?? (!isProduction ? "dev-only-secret-change-me" : undefined);

  if (!jwtSecret) {
    throw new Error("Set JWT_SECRET.");
  }
  if (isProduction && jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters.");
  }

  return { adminUsername, adminPasswordHash, jwtSecret, isProduction };
}
