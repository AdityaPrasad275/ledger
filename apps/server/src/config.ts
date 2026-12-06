export type Environment = "development" | "test" | "production";

export interface CookiePolicy {
  secure: boolean;
}

export interface AppConfig {
  env: Environment;
  adminUsername: string;
  adminPassword?: string;
  adminPasswordHash?: string;
  jwtSecret: string;
  /** When set, creating an account requires this code. Unset means open sign-up. */
  signupCode?: string;
  cookies: CookiePolicy;
}

function readEnvironment(env: NodeJS.ProcessEnv): Environment {
  const value = env.NODE_ENV;

  if (!value) return "development";
  if (value === "development" || value === "test" || value === "production") {
    return value;
  }

  throw new Error(
    `NODE_ENV must be development, test, or production (got "${value}").`,
  );
}

/**
 * Reads and validates the environment. It does not hash passwords or decide
 * auth defaults; those are auth policy, not configuration.
 */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const environment = readEnvironment(env);
  const isProduction = environment === "production";
  const adminUsername = env.ADMIN_USERNAME ?? "admin";
  const adminPassword = env.ADMIN_PASSWORD || undefined;
  const adminPasswordHash = env.ADMIN_PASSWORD_HASH || undefined;
  const signupCode = env.SIGNUP_CODE || undefined;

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

  return {
    env: environment,
    adminUsername,
    adminPassword,
    adminPasswordHash,
    jwtSecret,
    signupCode,
    // The one environment decision, resolved here instead of in HTTP code.
    cookies: { secure: isProduction },
  };
}
