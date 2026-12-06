import { Hono } from "hono";
import type { AuthService } from "../auth/service.js";
import { requireAuth, type AppEnv } from "../http/middleware/require-auth.js";
import type { LedgerService } from "../ledger/service.js";

export function stateRoutes(ledger: LedgerService, auth: AuthService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(auth));

  app.get("/", (c) => {
    return c.json(ledger.getState());
  });

  return app;
}
