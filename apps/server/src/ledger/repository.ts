import type { DatabaseSync } from "node:sqlite";
import {
  paise,
  type Node,
  type NodeKind,
  type Transfer,
} from "@ledger/core";

interface NodeRow {
  id: string;
  kind: NodeKind;
  name: string;
  path: string;
  parent_id: string | null;
  system: number;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

interface TransferRow {
  id: string;
  from_id: string;
  to_id: string;
  amount_paise: number;
  date: string;
  note: string | null;
  counterparty: string | null;
  created_at: string;
  updated_at: string;
}

const NODE_COLUMNS =
  "id, kind, name, path, parent_id, system, created_at, updated_at, archived_at";

const TRANSFER_COLUMNS =
  "id, from_id, to_id, amount_paise, date, note, counterparty, created_at, updated_at";

function toNode(row: NodeRow): Node {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    path: row.path,
    parentId: row.parent_id,
    system: row.system === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
  };
}

function toTransfer(row: TransferRow): Transfer {
  return {
    id: row.id,
    fromId: row.from_id,
    toId: row.to_id,
    amountPaise: paise(row.amount_paise),
    date: row.date,
    note: row.note,
    counterparty: row.counterparty,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export type NewNode = {
  id: string;
  kind: NodeKind;
  name: string;
  path: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
};

export type NewTransfer = {
  id: string;
  fromId: string;
  toId: string;
  amountPaise: number;
  date: string;
  note: string | null;
  counterparty: string | null;
  createdAt: string;
  updatedAt: string;
};

export type RegisterFilter = {
  limit: number;
  accountId?: string;
  /** Restrict to transfers touching any of these node ids. */
  nodeIds?: string[];
  from?: string;
  to?: string;
};

/**
 * Every method is scoped to one user. A node or transfer that belongs to
 * someone else is indistinguishable from one that does not exist.
 */
export interface LedgerRepository {
  listNodes(userId: string, includeArchived?: boolean): Node[];
  listTransfers(userId: string): Transfer[];
  getNode(userId: string, id: string): Node | null;
  getNodeByPath(userId: string, path: string): Node | null;
  getTransfer(userId: string, id: string): Transfer | null;
  insertNode(userId: string, node: NewNode): void;
  insertTransfer(userId: string, transfer: NewTransfer): void;
  listRegister(userId: string, filter: RegisterFilter): Transfer[];
}

export function createLedgerRepository(db: DatabaseSync): LedgerRepository {
  return {
    listNodes(userId, includeArchived = false) {
      const where = includeArchived
        ? " WHERE user_id = ?"
        : " WHERE user_id = ? AND archived_at IS NULL";
      const rows = db
        .prepare(`SELECT ${NODE_COLUMNS} FROM nodes${where} ORDER BY path`)
        .all(userId) as unknown as NodeRow[];
      return rows.map(toNode);
    },

    listTransfers(userId) {
      const rows = db
        .prepare(
          `SELECT ${TRANSFER_COLUMNS} FROM transfers WHERE user_id = ?
           ORDER BY date, created_at, id`,
        )
        .all(userId) as unknown as TransferRow[];
      return rows.map(toTransfer);
    },

    getNode(userId, id) {
      const row = db
        .prepare(`SELECT ${NODE_COLUMNS} FROM nodes WHERE user_id = ? AND id = ?`)
        .get(userId, id) as unknown as NodeRow | undefined;
      return row ? toNode(row) : null;
    },

    getNodeByPath(userId, path) {
      const row = db
        .prepare(`SELECT ${NODE_COLUMNS} FROM nodes WHERE user_id = ? AND path = ?`)
        .get(userId, path) as unknown as NodeRow | undefined;
      return row ? toNode(row) : null;
    },

    getTransfer(userId, id) {
      const row = db
        .prepare(`SELECT ${TRANSFER_COLUMNS} FROM transfers WHERE user_id = ? AND id = ?`)
        .get(userId, id) as unknown as TransferRow | undefined;
      return row ? toTransfer(row) : null;
    },

    insertNode(userId, node) {
      db.prepare(
        `INSERT INTO nodes
           (id, user_id, kind, name, path, parent_id, system, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      ).run(
        node.id,
        userId,
        node.kind,
        node.name,
        node.path,
        node.parentId,
        node.createdAt,
        node.updatedAt,
      );
    },

    insertTransfer(userId, transfer) {
      db.prepare(
        `INSERT INTO transfers
           (id, user_id, from_id, to_id, amount_paise, date, note, counterparty, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        transfer.id,
        userId,
        transfer.fromId,
        transfer.toId,
        transfer.amountPaise,
        transfer.date,
        transfer.note,
        transfer.counterparty,
        transfer.createdAt,
        transfer.updatedAt,
      );
    },

    listRegister(userId, filter) {
      const clauses: string[] = ["user_id = ?"];
      const params: Array<string | number> = [userId];

      if (filter.accountId) {
        clauses.push("(from_id = ? OR to_id = ?)");
        params.push(filter.accountId, filter.accountId);
      }

      if (filter.nodeIds && filter.nodeIds.length > 0) {
        const placeholders = filter.nodeIds.map(() => "?").join(", ");
        clauses.push(`(from_id IN (${placeholders}) OR to_id IN (${placeholders}))`);
        params.push(...filter.nodeIds, ...filter.nodeIds);
      }

      if (filter.from) {
        clauses.push("date >= ?");
        params.push(filter.from);
      }
      if (filter.to) {
        clauses.push("date <= ?");
        params.push(filter.to);
      }

      const rows = db
        .prepare(
          `SELECT ${TRANSFER_COLUMNS} FROM transfers WHERE ${clauses.join(" AND ")}
           ORDER BY date DESC, created_at DESC, id DESC LIMIT ?`,
        )
        .all(...params, filter.limit) as unknown as TransferRow[];

      return rows.map(toTransfer);
    },
  };
}
