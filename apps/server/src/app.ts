import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import type { AppEnv } from "./http/middleware/require-auth.js";
import type { AppConfig } from "./config.js";
import { errorHandler } from "./http/error-handler.js";
import { sameOrigin } from "./http/middleware/same-origin.js";
import { authRoutes } from "./routes/auth.js";
import { nodeRoutes } from "./routes/nodes.js";
import { stateRoutes } from "./routes/state.js";
import { transferRoutes } from "./routes/transfers.js";

export function createApp(db: DatabaseSync, config: AppConfig): Hono<AppEnv> {
  const app = new Hono<AppEnv>();

  app.use("*", sameOrigin);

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

  app.onError(errorHandler);

  return app;
}
