import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import type { AuthService } from "./auth/service.js";
import type { LedgerService } from "./ledger/service.js";
import type { SessionCookieOptions } from "./http/cookies.js";
import type { AppEnv } from "./http/types.js";
import { errorHandler } from "./http/error-handler.js";
import { sameOrigin } from "./http/middleware/same-origin.js";
import { authRoutes } from "./http/routes/auth.js";
import { accountRoutes } from "./http/routes/accounts.js";
import { healthRoutes } from "./http/routes/health.js";
import { nodeRoutes } from "./http/routes/nodes.js";
import { operationRoutes } from "./http/routes/operations.js";
import { stateRoutes } from "./http/routes/state.js";
import { transferRoutes } from "./http/routes/transfers.js";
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

  app.route("/api/health", healthRoutes(db));

  app.route("/api/auth", authRoutes(auth, cookies));
  app.route("/api/accounts", accountRoutes(ledger, auth));
  app.route("/api/state", stateRoutes(ledger, auth));
  app.route("/api/nodes", nodeRoutes(ledger, auth));
  app.route("/api/operations", operationRoutes(ledger, auth));
  app.route("/api/transfers", transferRoutes(ledger, auth));

  app.onError(errorHandler);

  return app;
}
