import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import { pingDatabase } from "../../db/connection.js";

export function healthRoutes(db: DatabaseSync): Hono {
  const app = new Hono();

  app.get("/", (c) => {
    return c.json({
      ok: true,
      db: pingDatabase(db),
      time: new Date().toISOString(),
    });
  });

  return app;
}
