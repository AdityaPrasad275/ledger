import { Hono } from "hono";
import { z } from "zod";
import type { AuthService } from "../../auth/service.js";
import { ValidationError } from "../../errors.js";
import { isCalendarDate } from "../../validation.js";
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

const common = {
  id: idSchema.optional(),
  amountPaise: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  date: dateSchema,
  note: z.string().trim().max(200).optional(),
};

const spendSchema = z.object({
  kind: z.literal("spend"),
  accountId: z.string().trim().min(1).max(64),
  categoryId: z.string().trim().min(1).max(64),
  counterparty: z.string().trim().max(120).optional(),
  ...common,
});

const receiveSchema = z.object({
  kind: z.literal("receive"),
  accountId: z.string().trim().min(1).max(64),
  categoryId: z.string().trim().min(1).max(64),
  counterparty: z.string().trim().max(120).optional(),
  ...common,
});

const moveSchema = z.object({
  kind: z.literal("move"),
  fromAccountId: z.string().trim().min(1).max(64),
  toAccountId: z.string().trim().min(1).max(64),
  ...common,
});

const refundSchema = z.object({
  kind: z.literal("refund"),
  accountId: z.string().trim().min(1).max(64),
  categoryId: z.string().trim().min(1).max(64),
  counterparty: z.string().trim().max(120).optional(),
  ...common,
});

const operationSchema = z.discriminatedUnion("kind", [
  spendSchema,
  receiveSchema,
  moveSchema,
  refundSchema,
]);

export function operationRoutes(ledger: LedgerService, auth: AuthService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(auth));

  app.post("/", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = operationSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Invalid operation.",
        parsed.error.issues,
      );
    }

    const result = ledger.forUser(c.get("userId")).createOperation(parsed.data);

    return c.json(
      {
        operation: result.operation,
        transfer: result.transfer,
        state: result.state,
      },
      result.created ? 201 : 200,
    );
  });

  return app;
}
