import type { Node } from "./types.js";

/** Real accounts hold money; categories are the outside of the books. */
export function isRealAccount(node: Pick<Node, "kind">): boolean {
  return node.kind === "asset" || node.kind === "liability" || node.kind === "equity";
}

export function isCategory(node: Pick<Node, "kind">): boolean {
  return node.kind === "expense" || node.kind === "income";
}

export type TransferErrorCode =
  | "SAME_NODE"
  | "INVALID_AMOUNT"
  | "CATEGORY_TO_CATEGORY"
  | "ARCHIVED_NODE";

export type TransferValidation =
  | { ok: true }
  | { ok: false; code: TransferErrorCode; message: string };

/**
 * A transfer must move a positive amount between two different, live nodes.
 * At least one endpoint must be a real account: money comes from or goes to
 * the outside world, never from one category directly to another.
 */
export function validateTransfer(
  from: Pick<Node, "id" | "kind" | "archivedAt">,
  to: Pick<Node, "id" | "kind" | "archivedAt">,
  amountPaise: number,
): TransferValidation {
  if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) {
    return {
      ok: false,
      code: "INVALID_AMOUNT",
      message: "Amount must be a positive integer number of paise.",
    };
  }

  if (from.id === to.id) {
    return { ok: false, code: "SAME_NODE", message: "A transfer cannot go to itself." };
  }

  if (from.archivedAt || to.archivedAt) {
    return { ok: false, code: "ARCHIVED_NODE", message: "That account or category is archived." };
  }

  if (!isRealAccount(from) && !isRealAccount(to)) {
    return {
      ok: false,
      code: "CATEGORY_TO_CATEGORY",
      message: "A transfer needs at least one real account on one side.",
    };
  }

  return { ok: true };
}
