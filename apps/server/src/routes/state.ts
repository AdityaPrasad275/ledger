import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import type { AuthService } from "../auth/service.js";
import { requireAuth, type AppEnv } from "../http/middleware/require-auth.js";
import { buildState, listNodes, listTransfers } from "../store.js";

export function stateRoutes(db: DatabaseSync, auth: AuthService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(auth));

  app.get("/", (c) => {
    return c.json(buildState(listNodes(db), listTransfers(db)));
  });

  return app;
}
