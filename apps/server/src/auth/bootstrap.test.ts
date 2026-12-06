import { describe, expect, it } from "vitest";
import { openDatabase } from "../db/connection.js";
import { ensureAdminUser } from "./bootstrap.js";
import { createUserRepository } from "./users.js";

const now = "2026-12-01T00:00:00.000Z";
const owner = { adminUsername: "admin", adminPassword: "a-good-password" };

function insertLegacyLedger(db: ReturnType<typeof openDatabase>) {
  const node = db.prepare(
    `INSERT INTO nodes
       (id, user_id, kind, name, path, parent_id, system, created_at, updated_at)
     VALUES (?, NULL, ?, ?, ?, NULL, ?, ?, ?)`,
  );

  node.run("genesis", "equity", "Genesis", "genesis", 1, now, now);
  node.run("unexplained", "expense", "Unexplained", "unexplained", 1, now, now);
  node.run("upi", "asset", "UPI", "upi", 0, now, now);

  db.prepare(
    `INSERT INTO transfers
       (id, user_id, from_id, to_id, amount_paise, date, note, counterparty, created_at, updated_at)
     VALUES ('legacy-transfer', NULL, 'genesis', 'upi', 5000, '2026-11-30', NULL, NULL, ?, ?)`,
  ).run(now, now);
}

describe("ensureAdminUser", () => {
  it("adopts rows written before user accounts existed", () => {
    const db = openDatabase(":memory:");
    insertLegacyLedger(db);

    const userId = ensureAdminUser(db, owner);

    const nodes = db.prepare("SELECT id, user_id FROM nodes ORDER BY id").all() as Array<{
      id: string;
      user_id: string;
    }>;
    expect(nodes.every((node) => node.user_id === userId)).toBe(true);

    const transfer = db.prepare("SELECT user_id FROM transfers WHERE id = 'legacy-transfer'").get() as {
      user_id: string;
    };
    expect(transfer.user_id).toBe(userId);
  });

  it("reuses the adopted system nodes instead of seeding duplicates", () => {
    const db = openDatabase(":memory:");
    insertLegacyLedger(db);

    ensureAdminUser(db, owner);

    const genesis = db
      .prepare("SELECT COUNT(*) AS count FROM nodes WHERE path = 'genesis' AND system = 1")
      .get() as { count: number };
    expect(genesis.count).toBe(1);
  });

  it("is idempotent across boots", () => {
    const db = openDatabase(":memory:");
    const first = ensureAdminUser(db, owner);
    const second = ensureAdminUser(db, owner);

    expect(second).toBe(first);
    const count = db.prepare("SELECT COUNT(*) AS count FROM nodes").get() as { count: number };
    expect(count.count).toBe(2);

    const users = createUserRepository(db);
    expect(users.findByUsername("admin")?.id).toBe(first);
  });
});
