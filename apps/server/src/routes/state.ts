import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import { requireAuth, type AppEnv } from "../http/middleware/require-auth.js";
import type { AppConfig } from "../config.js";
import { buildState, listNodes, listTransfers } from "../store.js";

export function stateRoutes(db: DatabaseSync, config: AppConfig): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(config));

  app.get("/", (c) => {
    return c.json(buildState(listNodes(db), listTransfers(db)));
  });

  return app;
}
