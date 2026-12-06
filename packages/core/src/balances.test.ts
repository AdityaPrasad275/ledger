import { describe, expect, it } from "vitest";
import { displayBalance, paise } from "./index.js";
import type { Node, NodeKind, Transfer } from "./index.js";

const at = "2026-12-05T00:00:00.000Z";

function node(id: string, kind: NodeKind): Node {
  return {
    id,
    kind,
    name: id,
    path: id,
    parentId: null,
    system: false,
    createdAt: at,
    updatedAt: at,
    archivedAt: null,
  };
}

function transfer(id: string, fromId: string, toId: string, amount: number): Transfer {
  return {
    id,
    fromId,
    toId,
    amountPaise: paise(amount),
    date: "2026-12-05",
    note: null,
    counterparty: null,
    createdAt: at,
    updatedAt: at,
  };
}

const upi = node("upi", "asset");
const food = node("food", "expense");
const card = node("card", "liability");
const salary = node("salary", "income");

describe("displayBalance", () => {
  it("adds inflows and subtracts outflows for an asset", () => {
    const transfers = [
      transfer("t1", "genesis", "upi", 500_000),
      transfer("t2", "upi", "food", 10_000),
    ];
    expect(displayBalance(upi, transfers)).toBe(490_000);
  });

  it("counts expenses as positive spend", () => {
    const transfers = [
      transfer("t1", "genesis", "upi", 500_000),
      transfer("t2", "upi", "food", 10_000),
    ];
    expect(displayBalance(food, transfers)).toBe(10_000);
  });

  it("shows a liability as a signed balance, negative when owed", () => {
    const transfers = [transfer("t1", "card", "food", 300_000)];
    expect(displayBalance(card, transfers)).toBe(-300_000);
  });

  it("shows income as positive earned", () => {
    const transfers = [transfer("t1", "salary", "upi", 5_000_000)];
    expect(displayBalance(salary, transfers)).toBe(5_000_000);
  });

  it("nets a refund against an expense", () => {
    const transfers = [
      transfer("t1", "upi", "food", 10_000),
      transfer("t2", "food", "upi", 3_000),
    ];
    expect(displayBalance(food, transfers)).toBe(7_000);
  });
});
