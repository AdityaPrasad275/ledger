import { Hono } from "hono";
import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
import { isInSubtree, validateTransfer, type NodeKind } from "@ledger/core";
import { requireAuth, type AppEnv } from "../auth/middleware.js";
import type { AppConfig } from "../config.js";
import { isCalendarDate } from "../dates.js";
import {
  buildState,
  getNode,
  getTransfer,
  listNodes,
  listTransfers,
  toTransfer,
  type TransferRow,
} from "../store.js";

const idSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, "Use letters, digits, hyphens, or underscores.");

const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD.")
  .refine(isCalendarDate, "That date does not exist.");

const createTransferSchema = z.object({
  id: idSchema.optional(),
  fromId: z.string().trim().min(1).max(64),
  toId: z.string().trim().min(1).max(64),
  amountPaise: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  date: dateSchema,
  note: z.string().trim().max(200).optional(),
});

const registerQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  accountId: z.string().trim().min(1).max(64).optional(),
  categoryPath: z.string().trim().min(1).max(200).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

interface RegisterRow extends TransferRow {
  from_name: string;
  from_path: string;
  from_kind: NodeKind;
  to_name: string;
  to_path: string;
  to_kind: NodeKind;
}

const REGISTER_SELECT = `
  SELECT t.id, t.from_id, t.to_id, t.amount_paise, t.date, t.note, t.created_at, t.updated_at,
         f.name AS from_name, f.path AS from_path, f.kind AS from_kind,
         d.name AS to_name, d.path AS to_path, d.kind AS to_kind
  FROM transfers t
  JOIN nodes f ON f.id = t.from_id
  JOIN nodes d ON d.id = t.to_id
`;

function toRegisterTransfer(row: RegisterRow) {
  return {
    ...toTransfer(row),
    from: { id: row.from_id, name: row.from_name, path: row.from_path, kind: row.from_kind },
    to: { id: row.to_id, name: row.to_name, path: row.to_path, kind: row.to_kind },
  };
}

export function transferRoutes(db: DatabaseSync, config: AppConfig): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(config));

  app.get("/", (c) => {
    const parsed = registerQuerySchema.safeParse(c.req.query());

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION",
            message: parsed.error.issues[0]?.message ?? "Invalid filter.",
            details: parsed.error.issues,
          },
        },
        400,
      );
    }

    const { limit, accountId, categoryPath, from, to } = parsed.data;
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (accountId) {
      clauses.push("(t.from_id = ? OR t.to_id = ?)");
      params.push(accountId, accountId);
    }

    if (categoryPath) {
      const ids = listNodes(db, true)
        .filter((node) => isInSubtree(node.path, categoryPath))
        .map((node) => node.id);

      if (ids.length === 0) {
        return c.json({ transfers: [] });
      }

      const placeholders = ids.map(() => "?").join(", ");
      clauses.push(`(t.from_id IN (${placeholders}) OR t.to_id IN (${placeholders}))`);
      params.push(...ids, ...ids);
    }

    if (from) {
      clauses.push("t.date >= ?");
      params.push(from);
    }
    if (to) {
      clauses.push("t.date <= ?");
      params.push(to);
    }

    const where = clauses.length > 0 ? ` WHERE ${clauses.join(" AND ")}` : "";
    const rows = db
      .prepare(
        `${REGISTER_SELECT}${where} ORDER BY t.date DESC, t.created_at DESC, t.id DESC LIMIT ?`,
      )
      .all(...params, limit) as unknown as RegisterRow[];

    return c.json({ transfers: rows.map(toRegisterTransfer) });
  });

  app.post("/", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = createTransferSchema.safeParse(body);

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION",
            message: parsed.error.issues[0]?.message ?? "Invalid transfer.",
            details: parsed.error.issues,
          },
        },
        400,
      );
    }

    const input = parsed.data;
    if (input.id) {
      const existing = getTransfer(db, input.id);
      if (existing) {
        return c.json({ transfer: existing, state: buildState(listNodes(db), listTransfers(db)) }, 200);
      }
    }

    const from = getNode(db, input.fromId);
    const to = getNode(db, input.toId);

    if (!from) {
      return c.json({ error: { code: "NOT_FOUND", message: "Source node not found." } }, 404);
    }
    if (!to) {
      return c.json({ error: { code: "NOT_FOUND", message: "Destination node not found." } }, 404);
    }

    const validation = validateTransfer(from, to, input.amountPaise);
    if (!validation.ok) {
      return c.json(
        { error: { code: "VALIDATION", message: validation.message, details: validation.code } },
        400,
      );
    }

    const id = input.id ?? crypto.randomUUID();
    const note = input.note?.trim() ? input.note.trim() : null;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO transfers (id, from_id, to_id, amount_paise, date, note, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, from.id, to.id, input.amountPaise, input.date, note, now, now);

    const transfer = getTransfer(db, id)!;

    return c.json(
      { transfer, state: buildState(listNodes(db), listTransfers(db)) },
      201,
    );
  });

  return app;
}
