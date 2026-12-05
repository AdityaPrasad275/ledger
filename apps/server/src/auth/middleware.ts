import type { MiddlewareHandler } from "hono";
import { getCookie } from "hono/cookie";
import type { AppConfig } from "../config.js";
import { SESSION_COOKIE } from "./cookie.js";
import { verifySession } from "./session.js";

export type AppEnv = {
  Variables: {
    username: string;
  };
};

export function requireAuth(config: AppConfig): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);

    if (!token) {
      return c.json({ error: { code: "UNAUTHORIZED", message: "Not signed in." } }, 401);
    }

    const session = await verifySession(token, config.jwtSecret);
    if (!session) {
      return c.json({ error: { code: "UNAUTHORIZED", message: "Session expired." } }, 401);
    }

    c.set("username", session.username);
    await next();
  };
}
