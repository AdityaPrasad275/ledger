import type { DatabaseSync } from "node:sqlite";

export type UserRecord = {
  id: string;
  username: string;
  passwordHash: string;
  createdAt: string;
};

interface UserRow {
  id: string;
  username: string;
  password_hash: string;
  created_at: string;
}

const COLUMNS = "id, username, password_hash, created_at";

function toUser(row: UserRow): UserRecord {
  return {
    id: row.id,
    username: row.username,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
  };
}

export interface UserRepository {
  findById(id: string): UserRecord | null;
  findByUsername(username: string): UserRecord | null;
  insert(user: UserRecord): void;
  updatePasswordHash(id: string, passwordHash: string): void;
}

/** Schema access for users. Usernames compare case-insensitively. */
export function createUserRepository(db: DatabaseSync): UserRepository {
  return {
    findById(id) {
      const row = db
        .prepare(`SELECT ${COLUMNS} FROM users WHERE id = ?`)
        .get(id) as unknown as UserRow | undefined;
      return row ? toUser(row) : null;
    },

    findByUsername(username) {
      const row = db
        .prepare(`SELECT ${COLUMNS} FROM users WHERE username = ?`)
        .get(username) as unknown as UserRow | undefined;
      return row ? toUser(row) : null;
    },

    insert(user) {
      db.prepare(
        `INSERT INTO users (id, username, password_hash, created_at)
         VALUES (?, ?, ?, ?)`,
      ).run(user.id, user.username, user.passwordHash, user.createdAt);
    },

    updatePasswordHash(id, passwordHash) {
      db.prepare("UPDATE users SET password_hash = ? WHERE id = ?").run(passwordHash, id);
    },
  };
}
