import { Hono } from "hono";
import type { DatabaseSync } from "node:sqlite";
import { displayBalance, paise, type Node, type NodeKind, type Transfer } from "@ledger/core";
import { requireAuth, type AppEnv } from "../auth/middleware.js";
import type { AppConfig } from "../config.js";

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
  created_at: string;
  updated_at: string;
}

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
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function stateRoutes(db: DatabaseSync, config: AppConfig): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(config));

  app.get("/", (c) => {
    const nodeRows = db
      .prepare(
        "SELECT id, kind, name, path, parent_id, system, created_at, updated_at, archived_at FROM nodes WHERE archived_at IS NULL ORDER BY path",
      )
      .all() as unknown as NodeRow[];

    const transferRows = db
      .prepare(
        "SELECT id, from_id, to_id, amount_paise, date, note, created_at, updated_at FROM transfers",
      )
      .all() as unknown as TransferRow[];

    const nodes = nodeRows.map(toNode);
    const transfers = transferRows.map(toTransfer);

    const accounts = nodes
      .filter((node) => !node.system && (node.kind === "asset" || node.kind === "liability"))
      .map((node) => ({
        id: node.id,
        name: node.name,
        kind: node.kind,
        path: node.path,
        balancePaise: displayBalance(node, transfers),
      }));

    const categories = nodes
      .filter((node) => !node.system && (node.kind === "expense" || node.kind === "income"))
      .map((node) => ({
        id: node.id,
        name: node.name,
        kind: node.kind,
        path: node.path,
        parentId: node.parentId,
      }));

    return c.json({ accounts, categories });
  });

  return app;
}
