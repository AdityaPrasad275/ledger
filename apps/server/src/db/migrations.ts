import type { DatabaseSync } from "node:sqlite";

type Migration = { version: number; sql: string };

const MIGRATIONS: Migration[] = [
  {
    version: 1,
    sql: `
      -- One row per account or category. Transfers reference these ids.
      CREATE TABLE nodes (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL CHECK (kind IN ('asset', 'liability', 'equity', 'expense', 'income')),
        name TEXT NOT NULL,
        path TEXT NOT NULL UNIQUE,
        parent_id TEXT REFERENCES nodes(id),
        system INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        archived_at TEXT
      );

      -- One movement: value leaves from_id and arrives at to_id.
      CREATE TABLE transfers (
        id TEXT PRIMARY KEY,
        from_id TEXT NOT NULL REFERENCES nodes(id),
        to_id TEXT NOT NULL REFERENCES nodes(id),
        amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
        date TEXT NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      -- A dated reading of what the outside world says an account holds.
      CREATE TABLE observations (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES nodes(id),
        observed_on TEXT NOT NULL,
        balance_paise INTEGER NOT NULL,
        note TEXT,
        created_at TEXT NOT NULL
      );

      CREATE INDEX idx_transfers_date ON transfers(date);
      CREATE INDEX idx_transfers_from ON transfers(from_id);
      CREATE INDEX idx_transfers_to ON transfers(to_id);
      CREATE INDEX idx_nodes_parent ON nodes(parent_id);
      CREATE INDEX idx_observations_account ON observations(account_id, observed_on);
    `,
  },
  {
    version: 2,
    sql: `
      -- The other party on a spend/receive/refund: payee or payer.
      ALTER TABLE transfers ADD COLUMN counterparty TEXT;
    `,
  },
];

export function migrate(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const rows = db.prepare("SELECT version FROM schema_migrations").all() as Array<{
    version: number;
  }>;
  const applied = new Set(rows.map((row) => row.version));

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.version)) continue;

    db.exec("BEGIN");
    try {
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(
        migration.version,
        new Date().toISOString(),
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
  }
}
