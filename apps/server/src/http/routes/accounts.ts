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

const setBalanceSchema = z.object({
  id: idSchema.optional(),
  balancePaise: z
    .number()
    .int()
    .min(-Number.MAX_SAFE_INTEGER)
    .max(Number.MAX_SAFE_INTEGER),
  date: dateSchema,
});

export function accountRoutes(ledger: LedgerService, auth: AuthService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(auth));

  app.post("/:id/balance", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = setBalanceSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Invalid balance.",
        parsed.error.issues,
      );
    }

    const result = ledger.forUser(c.get("userId")).setAccountBalance({
      ...parsed.data,
      accountId: c.req.param("id"),
    });

    return c.json(
      { transfer: result.transfer, state: result.state },
      result.created ? 201 : 200,
    );
  });

  return app;
}
