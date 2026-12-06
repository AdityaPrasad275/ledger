import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import { SESSION_COOKIE } from "../cookies.js";
import type { AuthService } from "../../auth/service.js";
import { UnauthorizedError } from "../../errors.js";
import type { AppEnv } from "../types.js";

export function requireAuth(auth: AuthService): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);

    if (!token) {
      throw new UnauthorizedError("Not signed in.");
    }

    const session = await auth.authenticate(token);
    if (!session) {
      throw new UnauthorizedError("Session expired.");
    }

    c.set("userId", session.id);
    c.set("username", session.username);
    await next();
  };
}
