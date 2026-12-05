import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import type { AppEnv } from "./auth/middleware.js";
import type { AppConfig } from "./config.js";
import { authRoutes } from "./routes/auth.js";
import { nodeRoutes } from "./routes/nodes.js";
import { stateRoutes } from "./routes/state.js";
import { transferRoutes } from "./routes/transfers.js";

export function createApp(db: DatabaseSync, config: AppConfig): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  // Same-origin app, so a mutating request from another origin is a red flag.
  app.use("*", async (c, next) => {
    if (c.req.method !== "GET" && c.req.method !== "HEAD") {
      const origin = c.req.header("origin");
      if (origin) {
        try {
          if (new URL(origin).host !== new URL(c.req.url).host) {
            return c.json({ error: { code: "FORBIDDEN", message: "Bad origin." } }, 403);
          }
        } catch {
          return c.json({ error: { code: "FORBIDDEN", message: "Bad origin." } }, 403);
        }
      }
    }

    await next();
  });

  app.get("/api/health", (c) => {
    const row = db.prepare("SELECT 1 AS ok").get() as { ok: number } | undefined;
    return c.json({
      ok: true,
      db: row?.ok === 1,
      time: new Date().toISOString(),
    });
  });

  app.route("/api/auth", authRoutes(config));
  app.route("/api/state", stateRoutes(db, config));
  app.route("/api/nodes", nodeRoutes(db, config));
  app.route("/api/transfers", transferRoutes(db, config));

  app.onError((error, c) => {
    console.error(error);
    return c.json({ error: { code: "INTERNAL", message: "Something went wrong." } }, 500);
  });

  return app;
}
