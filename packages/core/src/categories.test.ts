import { describe, expect, it } from "vitest";
import { categoryTotal, paise, validateTransfer } from "./index.js";
import type { Node, NodeKind, Transfer } from "./index.js";

const at = "2026-12-05T00:00:00.000Z";

function node(id: string, kind: NodeKind, path = id): Node {
  return {
    id,
    kind,
    name: id,
    path,
    parentId: null,
    system: false,
    createdAt: at,
    updatedAt: at,
    archivedAt: null,
  };
}

function transfer(
  id: string,
  fromId: string,
  toId: string,
  amount: number,
  date = "2026-12-05",
): Transfer {
  return {
    id,
    fromId,
    toId,
    amountPaise: paise(amount),
    date,
    note: null,
    counterparty: null,
    createdAt: at,
    updatedAt: at,
  };
}

const upi = node("upi", "asset");
const card = node("card", "liability");
const food = node("food", "expense");
const chai = node("chai", "expense", "food/chai");
const chips = node("chips", "expense", "food/chips");
const salary = node("salary", "income");
const rahul = node("rahul", "asset", "owed/rahul");
const nodes = [upi, card, food, chai, chips, salary, rahul];

describe("categoryTotal", () => {
  it("totals a simple expense", () => {
    const transfers = [transfer("t1", "upi", "food", 10_000)];
    expect(categoryTotal(nodes, transfers, "food")).toBe(10_000);
  });

  it("nets a refund against the category", () => {
    const transfers = [
      transfer("t1", "upi", "food", 10_000),
      transfer("t2", "food", "upi", 3_000),
    ];
    expect(categoryTotal(nodes, transfers, "food")).toBe(7_000);
  });

  it("rolls a parent up over its subtree without double counting", () => {
    const transfers = [
      transfer("t1", "upi", "chai", 4_000),
      transfer("t2", "upi", "chips", 6_000),
      transfer("t3", "upi", "food", 2_000),
    ];
    expect(categoryTotal(nodes, transfers, "food")).toBe(12_000);
    expect(categoryTotal(nodes, transfers, "food/chai")).toBe(4_000);
  });

  it("handles a split card dinner as separate transfers", () => {
    const transfers = [
      transfer("t1", "card", "food", 100_000),
      transfer("t2", "card", "rahul", 100_000),
      transfer("t3", "card", "upi", 100_000),
    ];
    expect(categoryTotal(nodes, transfers, "food")).toBe(100_000);
  });

  it("records income as a signed outflow from its category", () => {
    const transfers = [transfer("t1", "salary", "upi", 500_000)];
    expect(categoryTotal(nodes, transfers, "salary")).toBe(-500_000);
  });

  it("filters by inclusive date range", () => {
    const transfers = [
      transfer("t1", "upi", "food", 1_000, "2026-11-30"),
      transfer("t2", "upi", "food", 2_000, "2026-12-01"),
      transfer("t3", "upi", "food", 3_000, "2026-12-31"),
      transfer("t4", "upi", "food", 4_000, "2027-01-01"),
    ];
    expect(categoryTotal(nodes, transfers, "food", "2026-12-01", "2026-12-31")).toBe(5_000);
  });

  it("is zero for an unknown or unused path", () => {
    expect(categoryTotal(nodes, [], "food")).toBe(0);
    expect(categoryTotal(nodes, [transfer("t1", "upi", "food", 100)], "travel")).toBe(0);
  });
});

describe("validateTransfer", () => {
  it("allows real to real, real to expense, and income to real", () => {
    expect(validateTransfer(upi, card, 100)).toEqual({ ok: true });
    expect(validateTransfer(upi, food, 100)).toEqual({ ok: true });
    expect(validateTransfer(salary, upi, 100)).toEqual({ ok: true });
  });

  it("allows a refund from an expense back to a real account", () => {
    expect(validateTransfer(food, upi, 100)).toEqual({ ok: true });
  });

  it("rejects category to category", () => {
    const result = validateTransfer(food, salary, 100);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("CATEGORY_TO_CATEGORY");
  });

  it("rejects the same node on both sides", () => {
    const result = validateTransfer(upi, upi, 100);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("SAME_NODE");
  });

  it("rejects zero, negative, fractional, and unsafe amounts", () => {
    for (const amount of [0, -1, 1.5, Number.MAX_SAFE_INTEGER + 1, Number.NaN]) {
      const result = validateTransfer(upi, food, amount);
      expect(result.ok).toBe(false);
      if (!result.ok) expect(result.code).toBe("INVALID_AMOUNT");
    }
  });

  it("rejects an archived endpoint", () => {
    const archived = { ...upi, archivedAt: at };
    const result = validateTransfer(archived, food, 100);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe("ARCHIVED_NODE");
  });
});
