import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.js";
import { ensureAdminUser } from "./auth/bootstrap.js";
import { createAuthService } from "./auth/service.js";
import { loadConfig } from "./config.js";
import { createLedgerRepository } from "./ledger/repository.js";
import { createLedgerService } from "./ledger/service.js";
import { openDatabase } from "./db/connection.js";

// Local convenience: load <repo>/.env if it exists. Deployments set env vars directly.
const envFile = resolve(import.meta.dirname, "../../../.env");
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig();
const port = Number(process.env.PORT ?? 8787);

// Opens SQLite and runs migrations.
const db = openDatabase();

// Adopt pre-multi-user rows and make sure the owner login exists before serving.
ensureAdminUser(db, config);

// Build the long-lived pieces once, then hand them to the HTTP layer.
const auth = createAuthService(config, { db });
const ledger = createLedgerService({
  db,
  repository: createLedgerRepository(db),
});
const app = createApp({ db, auth, ledger, cookies: config.cookies });

// The built frontend. Development uses Vite on 5173 instead.
const webDist = process.env.WEB_DIST ?? resolve(import.meta.dirname, "../../web/dist");

if (existsSync(webDist)) {
  // Serve real files first: JS, CSS, icons.
  app.use("*", serveStatic({ root: webDist }));
  // Any other GET is a client-side route, so return index.html.
  app.get("*", serveStatic({ path: resolve(webDist, "index.html") }));
}

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`ledger api listening on http://localhost:${info.port}`);
});
