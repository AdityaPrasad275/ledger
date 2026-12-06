import type { DatabaseSync } from "node:sqlite";

export function seed(db: DatabaseSync): void {
  const now = new Date().toISOString();
  const insert = db.prepare(`
    INSERT INTO nodes (id, kind, name, path, parent_id, system, created_at, updated_at)
    VALUES (?, ?, ?, ?, NULL, 1, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `);

  insert.run("genesis", "equity", "Genesis", "genesis", now, now);
  insert.run("unexplained", "expense", "Unexplained", "unexplained", now, now);
}
