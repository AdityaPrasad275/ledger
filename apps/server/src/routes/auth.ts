import { Hono } from "hono";
import { z } from "zod";
import { clearSessionCookie, setSessionCookie } from "../auth/cookie.js";
import { requireAuth, type AppEnv } from "../auth/middleware.js";
import { verifyPassword } from "../auth/password.js";
import { signSession } from "../auth/session.js";
import type { AppConfig } from "../config.js";

const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
});

const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

export function authRoutes(config: AppConfig): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  const attempts = new Map<string, { count: number; resetAt: number }>();

  app.post("/login", async (c) => {
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const now = Date.now();
    const record = attempts.get(ip);

    if (record && record.resetAt > now && record.count >= MAX_ATTEMPTS) {
      return c.json(
        { error: { code: "RATE_LIMITED", message: "Too many attempts. Try again later." } },
        429,
      );
    }

    const body = await c.req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      return c.json(
        { error: { code: "VALIDATION", message: "Username and password are required." } },
        400,
      );
    }

    const ok =
      parsed.data.username === config.adminUsername &&
      verifyPassword(parsed.data.password, config.adminPasswordHash);

    if (!ok) {
      attempts.set(ip, {
        count: record && record.resetAt > now ? record.count + 1 : 1,
        resetAt: record && record.resetAt > now ? record.resetAt : now + ATTEMPT_WINDOW_MS,
      });
      return c.json(
        { error: { code: "UNAUTHORIZED", message: "Invalid username or password." } },
        401,
      );
    }

    attempts.delete(ip);
    const token = await signSession(config.adminUsername, config.jwtSecret);
    setSessionCookie(c, token, config.isProduction);
    return c.json({ username: config.adminUsername });
  });

  app.post("/logout", (c) => {
    clearSessionCookie(c, config.isProduction);
    return c.body(null, 204);
  });

  app.get("/me", requireAuth(config), (c) => {
    return c.json({ username: c.get("username") });
  });

  return app;
}
