import { Hono } from "hono";
import { z } from "zod";
import type { AuthService } from "../../auth/service.js";
import { isCalendarDate } from "../../validation.js";
import { ValidationError } from "../../errors.js";
import { requireAuth } from "../middleware/require-auth.js";
import type { AppEnv } from "../types.js";
import type { LedgerService } from "../../ledger/service.js";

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
  counterparty: z.string().trim().max(120).optional(),
});

const registerQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  accountId: z.string().trim().min(1).max(64).optional(),
  categoryPath: z.string().trim().min(1).max(200).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
});

export function transferRoutes(ledger: LedgerService, auth: AuthService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(auth));

  app.get("/", (c) => {
    const parsed = registerQuerySchema.safeParse(c.req.query());

    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Invalid filter.",
        parsed.error.issues,
      );
    }

    return c.json({ transfers: ledger.forUser(c.get("userId")).listRegister(parsed.data) });
  });

  app.post("/", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = createTransferSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Invalid transfer.",
        parsed.error.issues,
      );
    }

    const result = ledger.forUser(c.get("userId")).createTransfer(parsed.data);

    return c.json(
      { transfer: result.transfer, state: result.state },
      result.created ? 201 : 200,
    );
  });

  return app;
}
