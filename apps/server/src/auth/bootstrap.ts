import type { DatabaseSync } from "node:sqlite";
import type { AppConfig } from "../config.js";
import { withTransaction } from "../db/connection.js";
import { seedSystemNodes } from "../db/seed.js";
import { hashPassword } from "./password.js";
import { createUserRepository } from "./users.js";

type AdminConfig = Pick<AppConfig, "adminUsername" | "adminPassword" | "adminPasswordHash">;

/**
 * Makes sure the owner account exists and owns everything that predates user
 * accounts. Runs at boot, before the server listens.
 *
 * The env-provided password stays authoritative: rotating the Fly secret
 * changes the owner's password on the next boot.
 */
export function ensureAdminUser(db: DatabaseSync, config: AdminConfig): string {
  const users = createUserRepository(db);
  const passwordHash =
    config.adminPasswordHash ?? hashPassword(config.adminPassword ?? "admin");

  const userId = withTransaction(db, () => {
    let user = users.findByUsername(config.adminUsername);
    if (!user) {
      user = {
        id: crypto.randomUUID(),
        username: config.adminUsername,
        passwordHash,
        createdAt: new Date().toISOString(),
      };
      users.insert(user);
    } else {
      users.updatePasswordHash(user.id, passwordHash);
    }

    // Rows written by the single-user version have no owner yet. Give them to
    // the owner account, then make sure its system nodes exist. Seeding runs
    // after adoption so the adopted genesis/unexplained pair is reused.
    db.prepare("UPDATE nodes SET user_id = ? WHERE user_id IS NULL").run(user.id);
    db.prepare(
      `UPDATE transfers
         SET user_id = COALESCE(
           (SELECT user_id FROM nodes WHERE nodes.id = transfers.from_id),
           ?
         )
       WHERE user_id IS NULL`,
    ).run(user.id);

    seedSystemNodes(db, user.id);

    return user.id;
  });

  return userId;
}
