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

const registerSchema = z.object({
  username: z.string().trim().min(3).max(32),
  password: z.string().min(8, "Password must be at least 8 characters.").max(200),
  signupCode: z.string().trim().max(200).optional(),
});

export function authRoutes(auth: AuthService, cookies: SessionCookieOptions): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.get("/config", (c) => {
    return c.json({ signupCodeRequired: auth.signupCodeRequired });
  });

  app.post("/login", async (c) => {
    const ip = clientIp(c);
    const body = await c.req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError("Username and password are required.");
    }

    const session = await auth.login({ ...parsed.data, ip });
    setSessionCookie(c, session.token, cookies);

    return c.json({ id: session.userId, username: session.username });
  });

  app.post("/register", async (c) => {
    const ip = clientIp(c);
    const body = await c.req.json().catch(() => null);
    const parsed = registerSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Invalid account details.",
      );
    }

    const session = await auth.register({ ...parsed.data, ip });
    setSessionCookie(c, session.token, cookies);

    return c.json({ id: session.userId, username: session.username }, 201);
  });

  app.post("/logout", (c) => {
    clearSessionCookie(c, cookies);
    return c.body(null, 204);
  });

  app.get("/me", requireAuth(auth), (c) => {
    return c.json({ id: c.get("userId"), username: c.get("username") });
  });

  return app;
}

function clientIp(c: { req: { header(name: string): string | undefined } }): string {
  return c.req.header("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
