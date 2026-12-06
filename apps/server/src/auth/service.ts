import type { DatabaseSync } from "node:sqlite";
import type { AppConfig } from "../config.js";
import { withTransaction } from "../db/connection.js";
import { seedSystemNodes } from "../db/seed.js";
import {
  ConflictError,
  ForbiddenError,
  RateLimitError,
  UnauthorizedError,
  ValidationError,
} from "../errors.js";
import { hashPassword, verifyPassword } from "./password.js";
import { createLoginRateLimiter, type LoginRateLimiter } from "./rate-limit.js";
import { signSession, verifySession } from "./session.js";
import { createUserRepository, type UserRecord } from "./users.js";

type AuthConfig = Pick<
  AppConfig,
  "adminUsername" | "adminPassword" | "adminPasswordHash" | "jwtSecret" | "signupCode"
>;

export type Session = {
  userId: string;
  username: string;
  token: string;
};

export type RegisteredUser = {
  id: string;
  username: string;
};

export interface AuthService {
  /** True when creating an account needs an invite code. */
  readonly signupCodeRequired: boolean;
  login(input: { username: string; password: string; ip: string }): Promise<Session>;
  register(input: {
    username: string;
    password: string;
    ip: string;
    signupCode?: string;
  }): Promise<Session>;
  authenticate(token: string): Promise<RegisteredUser | null>;
}

/** Valid but unusable: verifying against it makes a missing user cost the same as a wrong password. */
const DUMMY_HASH = hashPassword("not-a-real-password");

const USERNAME = /^[A-Za-z0-9][A-Za-z0-9._-]{2,31}$/;
const PASSWORD_MIN = 8;

export function createAuthService(
  config: AuthConfig,
  options: {
    db: DatabaseSync;
    rateLimiter?: LoginRateLimiter;
    signupRateLimiter?: LoginRateLimiter;
  },
): AuthService {
  const users = createUserRepository(options.db);
  const limiter = options.rateLimiter ?? createLoginRateLimiter();
  const signupLimiter =
    options.signupRateLimiter ??
    createLoginRateLimiter({ windowMs: 60 * 60 * 1000, maxAttempts: 10 });

  async function sessionFor(user: UserRecord): Promise<Session> {
    return {
      userId: user.id,
      username: user.username,
      token: await signSession({ id: user.id, username: user.username }, config.jwtSecret),
    };
  }

  return {
    signupCodeRequired: Boolean(config.signupCode),

    async login({ username, password, ip }) {
      if (limiter.isLimited(ip)) {
        throw new RateLimitError("Too many attempts. Try again later.");
      }

      // Verify the password even when the username is wrong, so both failure
      // paths do the same expensive work.
      const user = users.findByUsername(username);
      const passwordMatches = verifyPassword(password, user?.passwordHash ?? DUMMY_HASH);

      if (!user || !passwordMatches) {
        limiter.recordFailure(ip);
        throw new UnauthorizedError("Invalid username or password.");
      }

      limiter.reset(ip);
      return sessionFor(user);
    },

    async register({ username, password, ip, signupCode }) {
      if (signupLimiter.isLimited(ip)) {
        throw new RateLimitError("Too many sign-up attempts. Try again later.");
      }
      signupLimiter.recordFailure(ip);

      if (config.signupCode && signupCode !== config.signupCode) {
        throw new ForbiddenError("That sign-up code is not valid.");
      }
      if (!USERNAME.test(username)) {
        throw new ValidationError(
          "Usernames are 3–32 letters, digits, dots, hyphens, or underscores.",
        );
      }
      if (password.length < PASSWORD_MIN) {
        throw new ValidationError(`Password must be at least ${PASSWORD_MIN} characters.`);
      }
      if (username.toLowerCase() === config.adminUsername.toLowerCase()) {
        throw new ConflictError("That username is taken.");
      }
      if (users.findByUsername(username)) {
        throw new ConflictError("That username is taken.");
      }

      const user: UserRecord = {
        id: crypto.randomUUID(),
        username,
        passwordHash: hashPassword(password),
        createdAt: new Date().toISOString(),
      };

      try {
        withTransaction(options.db, () => {
          users.insert(user);
          seedSystemNodes(options.db, user.id);
        });
      } catch (error) {
        // Two simultaneous sign-ups can both pass the lookup above.
        if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
          throw new ConflictError("That username is taken.");
        }
        throw error;
      }

      return sessionFor(user);
    },

    async authenticate(token) {
      const session = await verifySession(token, config.jwtSecret);
      if (!session) return null;

      // New tokens carry the id; tokens from before multi-user carried the
      // username in `sub`, so the username lookup keeps those sessions alive.
      const user =
        users.findById(session.subject) ??
        users.findByUsername(session.username ?? session.subject);

      return user ? { id: user.id, username: user.username } : null;
    },
  };
}
