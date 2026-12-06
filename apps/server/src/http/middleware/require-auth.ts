import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { SESSION_COOKIE } from "../../auth/cookie.js";
import { verifySession } from "../../auth/session.js";
import type { AppConfig } from "../../config.js";
import { UnauthorizedError } from "../../errors.js";

export type AppEnv = {
  Variables: {
    username: string;
  };
};

export function requireAuth(config: Pick<AppConfig, "jwtSecret">): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);

    if (!token) {
      throw new UnauthorizedError("Not signed in.");
    }

    const session = await verifySession(token, config.jwtSecret);
    if (!session) {
      throw new UnauthorizedError("Session expired.");
    }

    c.set("username", session.username);
    await next();
  };
}
