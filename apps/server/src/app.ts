import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import type { AuthService } from "./auth/service.js";
import type { LedgerService } from "./ledger/service.js";
import type { SessionCookieOptions } from "./http/cookies.js";
import type { AppEnv } from "./http/middleware/require-auth.js";
import { errorHandler } from "./http/error-handler.js";
import { sameOrigin } from "./http/middleware/same-origin.js";
import { authRoutes } from "./routes/auth.js";
import { nodeRoutes } from "./routes/nodes.js";
import { stateRoutes } from "./routes/state.js";
import { transferRoutes } from "./routes/transfers.js";
// TODO: revisit shared type placement once the API surface grows.
export type AppDependencies = {
  db: DatabaseSync;
  auth: AuthService;
  ledger: LedgerService;
  cookies: SessionCookieOptions;
};

export function createApp({ db, auth, ledger, cookies }: AppDependencies): Hono<AppEnv> {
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

  app.route("/api/auth", authRoutes(auth, cookies));
  app.route("/api/state", stateRoutes(ledger, auth));
  app.route("/api/nodes", nodeRoutes(ledger, auth));
  app.route("/api/transfers", transferRoutes(ledger, auth));

  app.onError(errorHandler);

  return app;
}
