import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { createApp } from "./app.js";
import { openDatabase } from "./db.js";

const port = Number(process.env.PORT ?? 8787);
const db = openDatabase();
const app = createApp(db);

const webDist = process.env.WEB_DIST ?? resolve(import.meta.dirname, "../../web/dist");

if (existsSync(webDist)) {
  app.use("*", serveStatic({ root: webDist }));
  app.get("*", serveStatic({ path: resolve(webDist, "index.html") }));
}

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`ledger api listening on http://localhost:${info.port}`);
});
