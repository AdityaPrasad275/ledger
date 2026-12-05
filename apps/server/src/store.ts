import type { DatabaseSync } from "node:sqlite";
import {
  categoryTotal,
  displayBalance,
  paise,
  type Node,
  type NodeKind,
  type Transfer,
} from "@ledger/core";

export interface NodeRow {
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

export interface TransferRow {
  id: string;
  from_id: string;
  to_id: string;
  amount_paise: number;
  date: string;
  note: string | null;
  created_at: string;
  updated_at: string;
}

export const NODE_COLUMNS =
  "id, kind, name, path, parent_id, system, created_at, updated_at, archived_at";

export const TRANSFER_COLUMNS =
  "id, from_id, to_id, amount_paise, date, note, created_at, updated_at";

export function toNode(row: NodeRow): Node {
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

export function toTransfer(row: TransferRow): Transfer {
  return {
    id: row.id,
    fromId: row.from_id,
    toId: row.to_id,
    amountPaise: paise(row.amount_paise),
    date: row.date,
    note: row.note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function listNodes(db: DatabaseSync, includeArchived = false): Node[] {
  const where = includeArchived ? "" : " WHERE archived_at IS NULL";
  const rows = db
    .prepare(`SELECT ${NODE_COLUMNS} FROM nodes${where} ORDER BY path`)
    .all() as unknown as NodeRow[];
  return rows.map(toNode);
}

export function listTransfers(db: DatabaseSync): Transfer[] {
  const rows = db
    .prepare(`SELECT ${TRANSFER_COLUMNS} FROM transfers ORDER BY date, created_at, id`)
    .all() as unknown as TransferRow[];
  return rows.map(toTransfer);
}

export function getNode(db: DatabaseSync, id: string): Node | null {
  const row = db
    .prepare(`SELECT ${NODE_COLUMNS} FROM nodes WHERE id = ?`)
    .get(id) as NodeRow | undefined;
  return row ? toNode(row) : null;
}

export function getNodeByPath(db: DatabaseSync, path: string): Node | null {
  const row = db
    .prepare(`SELECT ${NODE_COLUMNS} FROM nodes WHERE path = ?`)
    .get(path) as NodeRow | undefined;
  return row ? toNode(row) : null;
}

export function getTransfer(db: DatabaseSync, id: string): Transfer | null {
  const row = db
    .prepare(`SELECT ${TRANSFER_COLUMNS} FROM transfers WHERE id = ?`)
    .get(id) as TransferRow | undefined;
  return row ? toTransfer(row) : null;
}

export type CategoryState = {
  id: string;
  name: string;
  kind: "expense" | "income";
  path: string;
  parentId: string | null;
  /** Positive when spent (expense) or earned (income). */
  totalPaise: number;
};

export type AccountState = {
  id: string;
  name: string;
  kind: "asset" | "liability";
  path: string;
  balancePaise: number;
};

export type LedgerState = {
  accounts: AccountState[];
  categories: CategoryState[];
};

/** The home screen in one read: account balances and category totals. */
export function buildState(nodes: readonly Node[], transfers: readonly Transfer[]): LedgerState {
  const visible = nodes.filter((node) => !node.system && node.archivedAt === null);

  const accounts = visible
    .filter((node): node is Node & { kind: "asset" | "liability" } =>
      node.kind === "asset" || node.kind === "liability",
    )
    .map((node) => ({
      id: node.id,
      name: node.name,
      kind: node.kind,
      path: node.path,
      balancePaise: displayBalance(node, transfers),
    }));

  const categories = visible
    .filter((node): node is Node & { kind: "expense" | "income" } =>
      node.kind === "expense" || node.kind === "income",
    )
    .map((node) => {
      const signed = categoryTotal(nodes, transfers, node.path);
      return {
        id: node.id,
        name: node.name,
        kind: node.kind,
        path: node.path,
        parentId: node.parentId,
        totalPaise: node.kind === "income" ? -signed : signed,
      };
    });

  return { accounts, categories };
}
