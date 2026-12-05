import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { migrate } from "./migrations.js";
import { seed } from "./seed.js";

const DEFAULT_DATABASE_PATH = "./data/ledger.db";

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
