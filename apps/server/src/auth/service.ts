import type { AppConfig } from "../config.js";
import { RateLimitError, UnauthorizedError } from "../errors.js";
import { hashPassword, verifyPassword } from "./password.js";
import { createLoginRateLimiter, type LoginRateLimiter } from "./rate-limit.js";
import { signSession, verifySession } from "./session.js";

type AuthConfig = Pick<
  AppConfig,
  "adminUsername" | "adminPassword" | "adminPasswordHash" | "jwtSecret"
>;

export interface AuthService {
  login(input: { username: string; password: string; ip: string }): Promise<{
    username: string;
    token: string;
  }>;
  authenticate(token: string): Promise<{ username: string } | null>;
}

export function createAuthService(
  config: AuthConfig,
  options: { rateLimiter?: LoginRateLimiter } = {},
): AuthService {
  // Resolve the password source once, at boot. The hash always wins.
  const adminPasswordHash =
    config.adminPasswordHash ?? hashPassword(config.adminPassword ?? "admin");
  const limiter = options.rateLimiter ?? createLoginRateLimiter();

  return {
    async login({ username, password, ip }) {
      if (limiter.isLimited(ip)) {
        throw new RateLimitError("Too many attempts. Try again later.");
      }

      // Verify the password even when the username is wrong, so both failure
      // paths do the same expensive work.
      const usernameMatches = username === config.adminUsername;
      const passwordMatches = verifyPassword(password, adminPasswordHash);

      if (!usernameMatches || !passwordMatches) {
        limiter.recordFailure(ip);
        throw new UnauthorizedError("Invalid username or password.");
      }

      limiter.reset(ip);
      return {
        username: config.adminUsername,
        token: await signSession(config.adminUsername, config.jwtSecret),
      };
    },

    authenticate(token) {
      return verifySession(token, config.jwtSecret);
    },
  };
}
