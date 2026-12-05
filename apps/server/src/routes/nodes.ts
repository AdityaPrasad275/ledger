import { Hono } from "hono";
import { z } from "zod";
import type { DatabaseSync } from "node:sqlite";
import { requireAuth, type AppEnv } from "../auth/middleware.js";
import type { AppConfig } from "../config.js";
import { isCalendarDate } from "../dates.js";
import {
  buildState,
  getNode,
  getNodeByPath,
  listNodes,
  listTransfers,
} from "../store.js";

const idSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/, "Use letters, digits, hyphens, or underscores.");

const createNodeSchema = z.object({
  id: idSchema.optional(),
  kind: z.enum(["asset", "liability", "expense", "income"]),
  name: z.string().trim().min(1).max(80),
  parentId: z.string().trim().min(1).max(64).nullish(),
  openingBalancePaise: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
  openingBalanceDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
});

/** A URL-safe path segment derived from the display name. */
function slugify(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

export function nodeRoutes(db: DatabaseSync, config: AppConfig): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(config));

  app.post("/", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = createNodeSchema.safeParse(body);

    if (!parsed.success) {
      return c.json(
        {
          error: {
            code: "VALIDATION",
            message: parsed.error.issues[0]?.message ?? "Invalid node.",
            details: parsed.error.issues,
          },
        },
        400,
      );
    }

    const input = parsed.data;
    const id = input.id ?? crypto.randomUUID();

    // A retried create returns the row it already made.
    const existing = getNode(db, id);
    if (existing) {
      return c.json({ node: existing, state: buildState(listNodes(db), listTransfers(db)) }, 200);
    }

    const name = input.name.trim();
    const slug = slugify(name);
    if (!slug) {
      return c.json(
        { error: { code: "VALIDATION", message: "Name must contain a letter or digit." } },
        400,
      );
    }

    const parent = input.parentId ? getNode(db, input.parentId) : null;
    if (input.parentId && !parent) {
      return c.json({ error: { code: "NOT_FOUND", message: "Parent node not found." } }, 404);
    }
    if (parent && (parent.system || parent.archivedAt)) {
      return c.json(
        { error: { code: "VALIDATION", message: "That parent is not available." } },
        400,
      );
    }
    if (parent && !(parent.kind === "expense" || parent.kind === "income")) {
      return c.json(
        { error: { code: "VALIDATION", message: "Only categories can have children." } },
        400,
      );
    }
    if (parent && parent.kind !== input.kind) {
      return c.json(
        { error: { code: "VALIDATION", message: "A child must have the same kind as its parent." } },
        400,
      );
    }

    const path = parent ? `${parent.path}/${slug}` : slug;
    if (getNodeByPath(db, path)) {
      return c.json(
        { error: { code: "CONFLICT", message: `A node already exists at "${path}".` } },
        409,
      );
    }

    const openingBalance = input.openingBalancePaise ?? 0;
    if (input.openingBalancePaise !== undefined && input.kind !== "asset" && input.kind !== "liability") {
      return c.json(
        {
          error: {
            code: "VALIDATION",
            message: "Only accounts (asset or liability) can have an opening balance.",
          },
        },
        400,
      );
    }

    const openingDate = input.openingBalanceDate ?? new Date().toISOString().slice(0, 10);
    if (!isCalendarDate(openingDate)) {
      return c.json(
        { error: { code: "VALIDATION", message: "Opening balance date is not a real date." } },
        400,
      );
    }

    const now = new Date().toISOString();

    db.exec("BEGIN");
    try {
      db.prepare(
        `INSERT INTO nodes (id, kind, name, path, parent_id, system, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
      ).run(id, input.kind, name, path, parent?.id ?? null, now, now);

      if (openingBalance > 0) {
        const [fromId, toId] =
          input.kind === "asset" ? ["genesis", id] : [id, "genesis"];

        db.prepare(
          `INSERT INTO transfers (id, from_id, to_id, amount_paise, date, note, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          `opening-${id}`,
          fromId,
          toId,
          openingBalance,
          openingDate,
          "Opening balance",
          now,
          now,
        );
      }

      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }

    const node = getNode(db, id)!;

    return c.json(
      { node, state: buildState(listNodes(db), listTransfers(db)) },
      201,
    );
  });

  return app;
}
