import { Hono } from "hono";
import type { AuthService } from "../../auth/service.js";
import { requireAuth } from "../middleware/require-auth.js";
import type { AppEnv } from "../types.js";
import type { LedgerService } from "../../ledger/service.js";

export function stateRoutes(ledger: LedgerService, auth: AuthService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(auth));

  app.get("/", (c) => {
    return c.json(ledger.forUser(c.get("userId")).getState());
  });

  return app;
}
