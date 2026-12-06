import type { DatabaseSync } from "node:sqlite";

/**
 * System nodes exist once per user. They are hidden from the UI and are the
 * other side of opening balances and balance adjustments.
 */
const SYSTEM_NODES = [
  { kind: "equity", name: "Genesis", path: "genesis" },
  { kind: "expense", name: "Unexplained", path: "unexplained" },
] as const;

/**
 * Idempotent: an upgraded database already has a genesis/unexplained pair that
 * was adopted from the single-user era, so only missing rows are inserted.
 */
export function seedSystemNodes(db: DatabaseSync, userId: string): void {
  const now = new Date().toISOString();
  const find = db.prepare("SELECT 1 AS present FROM nodes WHERE user_id = ? AND path = ?");
  const insert = db.prepare(`
    INSERT INTO nodes
      (id, user_id, kind, name, path, parent_id, system, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)
  `);

  for (const node of SYSTEM_NODES) {
    if (find.get(userId, node.path)) continue;
    insert.run(crypto.randomUUID(), userId, node.kind, node.name, node.path, now, now);
  }
}
