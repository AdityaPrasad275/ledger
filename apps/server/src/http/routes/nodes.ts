import { Hono } from "hono";
import { z } from "zod";
import type { AuthService } from "../../auth/service.js";
import { ValidationError } from "../../errors.js";
import { requireAuth } from "../middleware/require-auth.js";
import type { AppEnv } from "../types.js";
import type { LedgerService } from "../../ledger/service.js";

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

export function nodeRoutes(ledger: LedgerService, auth: AuthService): Hono<AppEnv> {
  const app = new Hono<AppEnv>();
  app.use("*", requireAuth(auth));

  app.post("/", async (c) => {
    const body = await c.req.json().catch(() => null);
    const parsed = createNodeSchema.safeParse(body);

    if (!parsed.success) {
      throw new ValidationError(
        parsed.error.issues[0]?.message ?? "Invalid node.",
        parsed.error.issues,
      );
    }

    const result = ledger.forUser(c.get("userId")).createNode(parsed.data);

    return c.json(
      { node: result.node, state: result.state },
      result.created ? 201 : 200,
    );
  });

  return app;
}
