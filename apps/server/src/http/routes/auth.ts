import { Hono } from "hono";
import { z } from "zod";
import type { AuthService } from "../../auth/service.js";
import { ValidationError } from "../../errors.js";
import {
  clearSessionCookie,
  setSessionCookie,
  type SessionCookieOptions,
} from "../cookies.js";
import { requireAuth } from "../middleware/require-auth.js";
import type { AppEnv } from "../types.js";

const loginSchema = z.object({
  username: z.string().min(1).max(64),
  password: z.string().min(1).max(256),
});

export function authRoutes(auth: AuthService, cookies: SessionCookieOptions): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.post("/login", async (c) => {
    const ip = c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    const body = await c.req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError("Username and password are required.");
    }

    const session = await auth.login({ ...parsed.data, ip });
    setSessionCookie(c, session.token, cookies);

    return c.json({ username: session.username });
  });

  app.post("/logout", (c) => {
    clearSessionCookie(c, cookies);
    return c.body(null, 204);
  });

  app.get("/me", requireAuth(auth), (c) => {
    return c.json({ username: c.get("username") });
  });

  return app;
}
