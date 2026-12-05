import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";

export function createApp(db: DatabaseSync): Hono {
  const app = new Hono();

  app.get("/api/health", (c) => {
    const row = db.prepare("SELECT 1 AS ok").get() as { ok: number } | undefined;
    return c.json({
      ok: true,
      db: row?.ok === 1,
      time: new Date().toISOString(),
    });
  });

  return app;
}
