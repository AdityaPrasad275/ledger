import { describe, expect, it } from "vitest";
import {
  operationKindForTransfer,
  planOperation,
  type NodeKind,
  type Operation,
  type OperationNode,
} from "./index.js";

const at = "2026-12-05T00:00:00.000Z";

function node(id: string, kind: NodeKind, archivedAt: string | null = null): OperationNode {
  return { id, kind, archivedAt };
}

const nodes = new Map<string, OperationNode>(
  [
    node("upi", "asset"),
    node("cash", "asset"),
    node("card", "liability"),
    node("beauty", "expense"),
    node("salary", "income"),
    node("genesis", "equity"),
    node("closed", "asset", at),
  ].map((entry) => [entry.id, entry]),
);

function plan(operation: Operation) {
  return planOperation(operation, nodes);
}

function failure(operation: Operation) {
  const result = plan(operation);
  if (result.ok) throw new Error("expected the operation to fail");
  return result;
}

describe("planOperation", () => {
  it("maps a spend to account → expense category", () => {
    expect(
      plan({
        kind: "spend",
        accountId: "upi",
        categoryId: "beauty",
        counterparty: "  Blinkit  ",
        amountPaise: 54_000,
        date: "2026-12-06",
        note: "  lip gloss  ",
      }),
    ).toEqual({
      ok: true,
      transfer: {
        fromId: "upi",
        toId: "beauty",
        amountPaise: 54_000,
        date: "2026-12-06",
        counterparty: "Blinkit",
        note: "lip gloss",
      },
    });
  });

  it("maps a receive to income category → account", () => {
    expect(
      plan({
        kind: "receive",
        accountId: "upi",
        categoryId: "salary",
        counterparty: "Employer",
        amountPaise: 8_500_000,
        date: "2026-12-01",
      }),
    ).toEqual({
      ok: true,
      transfer: {
        fromId: "salary",
        toId: "upi",
        amountPaise: 8_500_000,
        date: "2026-12-01",
        counterparty: "Employer",
        note: null,
      },
    });
  });

  it("maps a move to account → account", () => {
    expect(
      plan({
        kind: "move",
        fromAccountId: "upi",
        toAccountId: "card",
        amountPaise: 20_000,
        date: "2026-12-10",
        note: "card bill",
      }),
    ).toEqual({
      ok: true,
      transfer: {
        fromId: "upi",
        toId: "card",
        amountPaise: 20_000,
        date: "2026-12-10",
        counterparty: null,
        note: "card bill",
      },
    });
  });

  it("maps a refund to expense category → account", () => {
    expect(
      plan({
        kind: "refund",
        accountId: "upi",
        categoryId: "beauty",
        counterparty: "Blinkit",
        amountPaise: 54_000,
        date: "2026-12-07",
        note: "returned lip gloss",
      }),
    ).toEqual({
      ok: true,
      transfer: {
        fromId: "beauty",
        toId: "upi",
        amountPaise: 54_000,
        date: "2026-12-07",
        counterparty: "Blinkit",
        note: "returned lip gloss",
      },
    });
  });

  it("rejects the wrong category kind", () => {
    expect(
      failure({
        kind: "spend",
        accountId: "upi",
        categoryId: "salary",
        amountPaise: 1_000,
        date: "2026-12-06",
      }).code,
    ).toBe("WRONG_CATEGORY_KIND");

    expect(
      failure({
        kind: "receive",
        accountId: "upi",
        categoryId: "beauty",
        amountPaise: 1_000,
        date: "2026-12-06",
      }).code,
    ).toBe("WRONG_CATEGORY_KIND");

    expect(
      failure({
        kind: "refund",
        accountId: "upi",
        categoryId: "salary",
        amountPaise: 1_000,
        date: "2026-12-06",
      }).code,
    ).toBe("WRONG_CATEGORY_KIND");
  });

  it("rejects a category where an account belongs", () => {
    expect(
      failure({
        kind: "spend",
        accountId: "beauty",
        categoryId: "beauty",
        amountPaise: 1_000,
        date: "2026-12-06",
      }).code,
    ).toBe("WRONG_ACCOUNT_KIND");

    expect(
      failure({
        kind: "move",
        fromAccountId: "upi",
        toAccountId: "beauty",
        amountPaise: 1_000,
        date: "2026-12-06",
      }).code,
    ).toBe("WRONG_ACCOUNT_KIND");
  });

  it("rejects missing accounts and categories", () => {
    expect(
      failure({
        kind: "spend",
        accountId: "missing",
        categoryId: "beauty",
        amountPaise: 1_000,
        date: "2026-12-06",
      }).code,
    ).toBe("MISSING_ACCOUNT");

    expect(
      failure({
        kind: "spend",
        accountId: "upi",
        categoryId: "missing",
        amountPaise: 1_000,
        date: "2026-12-06",
      }).code,
    ).toBe("MISSING_CATEGORY");
  });

  it("rejects the same account on both sides of a move", () => {
    expect(
      failure({
        kind: "move",
        fromAccountId: "upi",
        toAccountId: "upi",
        amountPaise: 1_000,
        date: "2026-12-06",
      }).code,
    ).toBe("SAME_ACCOUNT");
  });

  it("rejects archived nodes", () => {
    expect(
      failure({
        kind: "move",
        fromAccountId: "closed",
        toAccountId: "upi",
        amountPaise: 1_000,
        date: "2026-12-06",
      }).code,
    ).toBe("ARCHIVED_NODE");
  });

  it("rejects non-positive and fractional amounts", () => {
    for (const amountPaise of [0, -1, 1.5]) {
      expect(
        failure({
          kind: "spend",
          accountId: "upi",
          categoryId: "beauty",
          amountPaise,
          date: "2026-12-06",
        }).code,
      ).toBe("INVALID_AMOUNT");
    }
  });
});

describe("operationKindForTransfer", () => {
  it("derives the four operation kinds", () => {
    expect(operationKindForTransfer(node("upi", "asset"), node("beauty", "expense"))).toBe("spend");
    expect(operationKindForTransfer(node("salary", "income"), node("upi", "asset"))).toBe("receive");
    expect(operationKindForTransfer(node("upi", "asset"), node("card", "liability"))).toBe("move");
    expect(operationKindForTransfer(node("beauty", "expense"), node("upi", "asset"))).toBe("refund");
  });

  it("returns null for opening balances and income reversals", () => {
    expect(operationKindForTransfer(node("genesis", "equity"), node("upi", "asset"))).toBeNull();
    expect(operationKindForTransfer(node("upi", "asset"), node("salary", "income"))).toBeNull();
  });
});
