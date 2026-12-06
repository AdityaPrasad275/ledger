import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./migrations.js";
import { seed } from "./seed.js";

// Local default: <repo>/data/ledger.db, independent of the working directory.
// Production overrides this with DATABASE_PATH (Fly sets /data/ledger.db).
const DEFAULT_DATABASE_PATH = resolve(import.meta.dirname, "../../../../data/ledger.db");

export type Db = DatabaseSync;

export function openDatabase(
  path: string = process.env.DATABASE_PATH ?? DEFAULT_DATABASE_PATH,
): DatabaseSync {
  if (path !== ":memory:") {
    mkdirSync(dirname(path), { recursive: true });
  }

  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode = WAL");
  db.exec("PRAGMA foreign_keys = ON");
  db.exec("PRAGMA busy_timeout = 5000");

  migrate(db);
  seed(db);

  return db;
}

/** Run a unit of work atomically. Transaction boundaries belong to services. */
export function withTransaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec("BEGIN");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

/** A cheap database liveness check for the public health route. */
export function pingDatabase(db: DatabaseSync): boolean {
  const row = db.prepare("SELECT 1 AS ok").get() as { ok: number } | undefined;
  return row?.ok === 1;
}
