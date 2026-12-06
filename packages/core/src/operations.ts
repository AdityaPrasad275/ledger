import { paise, type Paise } from "./money.js";
import type { Node } from "./types.js";

/**
 * The four ways a user writes to the ledger.
 *
 * An operation is the intent. A transfer is the stored fact. Every operation
 * maps to exactly one transfer:
 *
 *   spend   → account  → expense category
 *   receive → income category → account
 *   move    → account  → account
 *   refund  → expense category → account
 */
export type OperationKind = "spend" | "receive" | "move" | "refund";

export type SpendOperation = {
  kind: "spend";
  /** Asset or liability. Where the money came from. */
  accountId: string;
  /** Expense category. What it was for. */
  categoryId: string;
  /** Who got it, e.g. Blinkit. */
  counterparty?: string;
  amountPaise: number;
  date: string;
  note?: string;
};

export type ReceiveOperation = {
  kind: "receive";
  /** Asset or liability. Where the money landed. */
  accountId: string;
  /** Income category. What it was for. */
  categoryId: string;
  /** Who sent it, e.g. an employer. */
  counterparty?: string;
  amountPaise: number;
  date: string;
  note?: string;
};

export type MoveOperation = {
  kind: "move";
  /** Asset or liability. */
  fromAccountId: string;
  /** Asset or liability. Pays down a liability or funds an asset. */
  toAccountId: string;
  amountPaise: number;
  date: string;
  note?: string;
};

export type RefundOperation = {
  kind: "refund";
  /** Asset or liability. Where the money landed. */
  accountId: string;
  /** The original expense category. What the refund reverses. */
  categoryId: string;
  /** Who sent it back, e.g. Blinkit. */
  counterparty?: string;
  amountPaise: number;
  date: string;
  note?: string;
};

export type Operation =
  | SpendOperation
  | ReceiveOperation
  | MoveOperation
  | RefundOperation;

export type TransferDraft = {
  fromId: string;
  toId: string;
  amountPaise: Paise;
  date: string;
  counterparty: string | null;
  note: string | null;
};

export type OperationErrorCode =
  | "MISSING_ACCOUNT"
  | "MISSING_CATEGORY"
  | "WRONG_ACCOUNT_KIND"
  | "WRONG_CATEGORY_KIND"
  | "SAME_ACCOUNT"
  | "ARCHIVED_NODE"
  | "INVALID_AMOUNT";

export type OperationPlan =
  | { ok: true; transfer: TransferDraft }
  | { ok: false; code: OperationErrorCode; message: string };

export type OperationNode = Pick<Node, "id" | "kind" | "archivedAt">;
export type OperationNodes = ReadonlyMap<string, OperationNode>;

function isAccount(node: Pick<Node, "kind">): boolean {
  return node.kind === "asset" || node.kind === "liability";
}

function textOrNull(value: string | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function fail(code: OperationErrorCode, message: string): OperationPlan {
  return { ok: false, code, message };
}

/**
 * Validate an operation against the nodes it references and map it to the
 * balanced transfer that should be stored.
 */
export function planOperation(operation: Operation, nodes: OperationNodes): OperationPlan {
  if (!Number.isSafeInteger(operation.amountPaise) || operation.amountPaise <= 0) {
    return fail("INVALID_AMOUNT", "Amount must be a positive integer number of paise.");
  }

  const amount = paise(operation.amountPaise);
  const note = textOrNull(operation.note);

  if (operation.kind === "move") {
    const from = nodes.get(operation.fromAccountId);
    const to = nodes.get(operation.toAccountId);

    if (!from) return fail("MISSING_ACCOUNT", "Source account not found.");
    if (!to) return fail("MISSING_ACCOUNT", "Destination account not found.");
    if (from.archivedAt || to.archivedAt) {
      return fail("ARCHIVED_NODE", "That account is archived.");
    }
    if (!isAccount(from) || !isAccount(to)) {
      return fail("WRONG_ACCOUNT_KIND", "A move needs two accounts.");
    }
    if (from.id === to.id) {
      return fail("SAME_ACCOUNT", "The two accounts must be different.");
    }

    return {
      ok: true,
      transfer: {
        fromId: from.id,
        toId: to.id,
        amountPaise: amount,
        date: operation.date,
        counterparty: null,
        note,
      },
    };
  }

  const account = nodes.get(operation.accountId);
  const category = nodes.get(operation.categoryId);

  if (!account) return fail("MISSING_ACCOUNT", "Account not found.");
  if (!category) return fail("MISSING_CATEGORY", "Category not found.");
  if (account.archivedAt || category.archivedAt) {
    return fail("ARCHIVED_NODE", "That account or category is archived.");
  }
  if (!isAccount(account)) {
    return fail("WRONG_ACCOUNT_KIND", "That is not an account.");
  }

  const expectedCategoryKind = operation.kind === "receive" ? "income" : "expense";
  if (category.kind !== expectedCategoryKind) {
    return fail(
      "WRONG_CATEGORY_KIND",
      operation.kind === "receive"
        ? "A receive needs an income category."
        : operation.kind === "refund"
          ? "A refund needs the expense category it reverses."
          : "A spend needs an expense category.",
    );
  }

  const counterparty = textOrNull(operation.counterparty);

  if (operation.kind === "receive" || operation.kind === "refund") {
    return {
      ok: true,
      transfer: {
        fromId: category.id,
        toId: account.id,
        amountPaise: amount,
        date: operation.date,
        counterparty,
        note,
      },
    };
  }

  return {
    ok: true,
    transfer: {
      fromId: account.id,
      toId: category.id,
      amountPaise: amount,
      date: operation.date,
      counterparty,
      note,
    },
  };
}

/** Which of the four operations a stored transfer represents, if any. */
export function operationKindForTransfer(
  from: Pick<Node, "kind">,
  to: Pick<Node, "kind">,
): OperationKind | null {
  if (isAccount(from) && to.kind === "expense") return "spend";
  if (from.kind === "income" && isAccount(to)) return "receive";
  if (isAccount(from) && isAccount(to)) return "move";
  if (from.kind === "expense" && isAccount(to)) return "refund";
  return null;
}
