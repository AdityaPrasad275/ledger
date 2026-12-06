export interface AppConfig {
  adminUsername: string;
  adminPassword?: string;
  adminPasswordHash?: string;
  jwtSecret: string;
  isProduction: boolean;
}

/**
 * Reads and validates the environment. It does not hash passwords or decide
 * auth defaults; those are auth policy, not configuration.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const isProduction = env.NODE_ENV === "production";
  const adminUsername = env.ADMIN_USERNAME ?? "admin";
  const adminPassword = env.ADMIN_PASSWORD || undefined;
  const adminPasswordHash = env.ADMIN_PASSWORD_HASH || undefined;

  if (isProduction && !adminPassword && !adminPasswordHash) {
    throw new Error("Set ADMIN_PASSWORD or ADMIN_PASSWORD_HASH.");
  }

  const jwtSecret = env.JWT_SECRET ?? (!isProduction ? "dev-only-secret-change-me" : undefined);

  if (!jwtSecret) {
    throw new Error("Set JWT_SECRET.");
  }
  if (isProduction && jwtSecret.length < 32) {
    throw new Error("JWT_SECRET must be at least 32 characters.");
  }

  return { adminUsername, adminPassword, adminPasswordHash, jwtSecret, isProduction };
}
