import { describe, expect, it } from "vitest";
import { ensureAdminUser } from "../auth/bootstrap.js";
import { openDatabase } from "../db/connection.js";
import { ConflictError, NotFoundError, ValidationError } from "../errors.js";
import { createLedgerRepository } from "./repository.js";
import { createLedgerService, type UserLedger } from "./service.js";

function makeLedger(): UserLedger {
  const db = openDatabase(":memory:");
  const userId = ensureAdminUser(db, {
    adminUsername: "tester",
    adminPassword: "test-password",
  });
  return createLedgerService({ db, repository: createLedgerRepository(db) }).forUser(userId);
}

function openUpi(ledger: UserLedger, amount = 500_000, date = "2026-12-01") {
  return ledger.createNode({
    kind: "asset",
    name: "UPI",
    openingBalancePaise: amount,
    openingBalanceDate: date,
  });
}

function openFoodAndChai(ledger: UserLedger) {
  const food = ledger.createNode({ kind: "expense", name: "Food" });
  const chai = ledger.createNode({
    kind: "expense",
    name: "Chai",
    parentId: food.node.id,
  });
  return { food: food.node, chai: chai.node };
}

describe("ledger service: nodes", () => {
  it("creates an asset with an opening balance through genesis", () => {
    const ledger = makeLedger();
    const result = openUpi(ledger);

    expect(result.created).toBe(true);
    expect(result.node.path).toBe("upi");
    expect(result.state.accounts).toEqual([
      expect.objectContaining({ path: "upi", balancePaise: 500_000 }),
    ]);

    const register = ledger.listRegister({ limit: 50 });
    expect(register).toHaveLength(1);
    expect(register[0]).toMatchObject({
      amountPaise: 500_000,
      from: { path: "genesis" },
      to: { path: "upi" },
    });
  });

  it("creates a liability opening as a signed negative balance", () => {
    const ledger = makeLedger();
    const result = ledger.createNode({
      kind: "liability",
      name: "Card",
      openingBalancePaise: 300_000,
      openingBalanceDate: "2026-12-01",
    });

    expect(result.state.accounts).toEqual([
      expect.objectContaining({ path: "card", balancePaise: -300_000 }),
    ]);

    const register = ledger.listRegister({ limit: 50 });
    expect(register[0]).toMatchObject({
      from: { path: "card" },
      to: { path: "genesis" },
    });
  });

  it("derives a child category path from its parent", () => {
    const ledger = makeLedger();
    const food = ledger.createNode({ kind: "expense", name: "Food" });
    const chai = ledger.createNode({
      kind: "expense",
      name: "Chai",
      parentId: food.node.id,
    });

    expect(chai.node.path).toBe("food/chai");
    expect(chai.state.categories.map((category) => category.path)).toEqual([
      "food",
      "food/chai",
    ]);
  });

  it("returns an existing node for a retried id", () => {
    const ledger = makeLedger();
    const first = ledger.createNode({ id: "my-upi", kind: "asset", name: "UPI" });
    const second = ledger.createNode({ id: "my-upi", kind: "asset", name: "Other" });

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.node.path).toBe("upi");
    expect(second.state.accounts).toHaveLength(1);
  });

  it("rejects a duplicate path", () => {
    const ledger = makeLedger();
    ledger.createNode({ kind: "asset", name: "UPI" });

    expect(() => ledger.createNode({ kind: "asset", name: "upi" })).toThrow(ConflictError);
  });

  it("rejects a missing parent", () => {
    const ledger = makeLedger();

    expect(() =>
      ledger.createNode({ kind: "expense", name: "Chai", parentId: "missing" }),
    ).toThrow(NotFoundError);
  });

  it("rejects an opening balance on a category", () => {
    const ledger = makeLedger();

    expect(() =>
      ledger.createNode({
        kind: "expense",
        name: "Food",
        openingBalancePaise: 10_000,
      }),
    ).toThrow(ValidationError);
  });
});

describe("ledger service: transfers", () => {
  it("records a spend and moves the account and category totals", () => {
    const ledger = makeLedger();
    const upi = openUpi(ledger);
    const { food, chai } = openFoodAndChai(ledger);

    const result = ledger.createTransfer({
      fromId: upi.node.id,
      toId: chai.id,
      amountPaise: 1_000,
      date: "2026-12-05",
      note: "chai",
    });

    expect(result.created).toBe(true);
    expect(result.transfer.amountPaise).toBe(1_000);
    expect(result.state.accounts.find((account) => account.id === upi.node.id)?.balancePaise).toBe(
      499_000,
    );
    expect(
      result.state.categories.find((category) => category.id === food.id)?.totalPaise,
    ).toBe(1_000);
    expect(
      result.state.categories.find((category) => category.id === chai.id)?.totalPaise,
    ).toBe(1_000);
  });

  it("is idempotent on a retried transfer id", () => {
    const ledger = makeLedger();
    const upi = openUpi(ledger);
    const food = ledger.createNode({ kind: "expense", name: "Food" }).node;

    const payload = {
      id: "retry-1",
      fromId: upi.node.id,
      toId: food.id,
      amountPaise: 2_000,
      date: "2026-12-05",
    };

    const first = ledger.createTransfer(payload);
    const second = ledger.createTransfer(payload);

    expect(first.created).toBe(true);
    expect(second.created).toBe(false);
    expect(second.state.accounts.find((account) => account.id === upi.node.id)?.balancePaise).toBe(
      498_000,
    );
    expect(ledger.listRegister({ limit: 50 })).toHaveLength(2);
  });

  it("rejects category to category", () => {
    const ledger = makeLedger();
    const food = ledger.createNode({ kind: "expense", name: "Food" }).node;
    const salary = ledger.createNode({ kind: "income", name: "Salary" }).node;

    expect(() =>
      ledger.createTransfer({
        fromId: food.id,
        toId: salary.id,
        amountPaise: 1_000,
        date: "2026-12-05",
      }),
    ).toThrow(ValidationError);
  });

  it("rejects the same node on both sides", () => {
    const ledger = makeLedger();
    const upi = openUpi(ledger);

    expect(() =>
      ledger.createTransfer({
        fromId: upi.node.id,
        toId: upi.node.id,
        amountPaise: 1_000,
        date: "2026-12-05",
      }),
    ).toThrow(ValidationError);
  });

  it("rejects a missing endpoint", () => {
    const ledger = makeLedger();
    const upi = openUpi(ledger);

    expect(() =>
      ledger.createTransfer({
        fromId: upi.node.id,
        toId: "missing",
        amountPaise: 1_000,
        date: "2026-12-05",
      }),
    ).toThrow(NotFoundError);
  });
});

describe("ledger service: register", () => {
  it("lists newest first and filters by account, category subtree, and date", () => {
    const ledger = makeLedger();
    const upi = openUpi(ledger);
    const cash = ledger.createNode({
      kind: "asset",
      name: "Cash",
      openingBalancePaise: 100_000,
      openingBalanceDate: "2026-12-01",
    });
    const { chai } = openFoodAndChai(ledger);

    ledger.createTransfer({
      id: "food-early",
      fromId: upi.node.id,
      toId: chai.id,
      amountPaise: 1_000,
      date: "2026-12-01",
    });
    ledger.createTransfer({
      id: "to-cash",
      fromId: upi.node.id,
      toId: cash.node.id,
      amountPaise: 3_000,
      date: "2026-12-03",
    });
    ledger.createTransfer({
      id: "food-late",
      fromId: upi.node.id,
      toId: chai.id,
      amountPaise: 2_000,
      date: "2026-12-05",
    });

    // The opening rows share 2026-12-01 with food-early. When created_at ties,
    // the id is the tie-breaker, so assert the order of the real transfers
    // rather than assuming where the opening rows land.
    const all = ledger.listRegister({ limit: 50 }).map((entry) => entry.id);
    const transfers = all.filter((id) =>
      ["food-late", "to-cash", "food-early"].includes(id),
    );
    expect(transfers).toEqual(["food-late", "to-cash", "food-early"]);

    const byCategory = ledger.listRegister({ limit: 50, categoryPath: "food" });
    expect(byCategory.map((entry) => entry.id)).toEqual(["food-late", "food-early"]);

    const byAccount = ledger.listRegister({ limit: 50, accountId: upi.node.id });
    expect(byAccount.map((entry) => entry.id)).toContain("to-cash");

    const byDate = ledger.listRegister({
      limit: 50,
      from: "2026-12-02",
      to: "2026-12-05",
    });
    expect(byDate.map((entry) => entry.id)).toEqual(["food-late", "to-cash"]);

    expect(ledger.listRegister({ limit: 50, categoryPath: "travel" })).toEqual([]);
  });
});
