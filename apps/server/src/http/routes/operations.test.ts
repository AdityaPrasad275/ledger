import { describe, expect, it } from "vitest";
import {
  createNode,
  createOperation,
  getState,
  signedInApp,
  type TestApp,
} from "../../test/helpers.js";

async function register(app: TestApp, cookie: string) {
  const response = await app.request("/api/transfers", { headers: { cookie } });
  return (await response.json()) as {
    transfers: Array<{
      id: string;
      operation: string | null;
      counterparty: string | null;
      from: { path: string };
      to: { path: string };
    }>;
  };
}

describe("operation routes", () => {
  async function ledger() {
    const { app, cookie } = await signedInApp();
    const upi = await createNode(app, cookie, {
      kind: "asset",
      name: "UPI",
      openingBalancePaise: 100_000,
      openingBalanceDate: "2026-12-01",
    });
    const card = await createNode(app, cookie, { kind: "liability", name: "Card" });
    const beauty = await createNode(app, cookie, { kind: "expense", name: "Beauty" });
    const salary = await createNode(app, cookie, { kind: "income", name: "Salary" });

    return {
      app,
      cookie,
      upi: upi.body.node.id,
      card: card.body.node.id,
      beauty: beauty.body.node.id,
      salary: salary.body.node.id,
    };
  }

  it("records a spend and keeps the counterparty", async () => {
    const { app, cookie, upi, beauty } = await ledger();
    const { response, body } = await createOperation(app, cookie, {
      kind: "spend",
      accountId: upi,
      categoryId: beauty,
      counterparty: "Blinkit",
      amountPaise: 54_000,
      date: "2026-12-06",
      note: "lip gloss",
    });

    expect(response.status).toBe(201);
    expect(body.operation).toBe("spend");
    expect(body.transfer.counterparty).toBe("Blinkit");

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(46_000);
    expect(state.categories.find((category) => category.id === beauty)?.totalPaise).toBe(54_000);

    const rows = await register(app, cookie);
    expect(rows.transfers[0]).toMatchObject({
      operation: "spend",
      counterparty: "Blinkit",
      from: { path: "upi" },
      to: { path: "beauty" },
    });
  });

  it("records a receive into an account", async () => {
    const { app, cookie, upi, salary } = await ledger();
    const { response } = await createOperation(app, cookie, {
      kind: "receive",
      accountId: upi,
      categoryId: salary,
      counterparty: "Employer",
      amountPaise: 8_500_000,
      date: "2026-12-01",
    });

    expect(response.status).toBe(201);
    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(8_600_000);
    expect(state.categories.find((category) => category.id === salary)?.totalPaise).toBe(8_500_000);

    const rows = await register(app, cookie);
    expect(rows.transfers[0]).toMatchObject({ operation: "receive", counterparty: "Employer" });
  });

  it("records a move between accounts without touching categories", async () => {
    const { app, cookie, upi } = await ledger();
    const card = await createNode(app, cookie, {
      kind: "liability",
      name: "Card with a bill",
      openingBalancePaise: 20_000,
      openingBalanceDate: "2026-12-01",
    });
    const cardId = card.body.node.id;

    const { response } = await createOperation(app, cookie, {
      kind: "move",
      fromAccountId: upi,
      toAccountId: cardId,
      amountPaise: 20_000,
      date: "2026-12-10",
    });

    expect(response.status).toBe(201);
    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(80_000);
    expect(state.accounts.find((account) => account.id === cardId)?.balancePaise).toBe(0);
    expect(state.categories.every((category) => category.totalPaise === 0)).toBe(true);

    const rows = await register(app, cookie);
    expect(rows.transfers[0]).toMatchObject({ operation: "move", counterparty: null });
  });

  it("runs the card purchase → refund to UPI → card bill sequence", async () => {
    const { app, cookie, upi, card, beauty } = await ledger();

    await createOperation(app, cookie, {
      kind: "spend",
      accountId: card,
      categoryId: beauty,
      counterparty: "Blinkit",
      amountPaise: 54_000,
      date: "2026-12-06",
      note: "lip gloss",
    });

    let state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === card)?.balancePaise).toBe(-54_000);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(100_000);
    expect(state.categories.find((category) => category.id === beauty)?.totalPaise).toBe(54_000);

    await createOperation(app, cookie, {
      kind: "refund",
      accountId: upi,
      categoryId: beauty,
      counterparty: "Blinkit",
      amountPaise: 54_000,
      date: "2026-12-07",
    });

    state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === card)?.balancePaise).toBe(-54_000);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(154_000);
    expect(state.categories.find((category) => category.id === beauty)?.totalPaise).toBe(0);

    await createOperation(app, cookie, {
      kind: "move",
      fromAccountId: upi,
      toAccountId: card,
      amountPaise: 54_000,
      date: "2026-12-08",
      note: "card bill",
    });

    state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(100_000);
    expect(state.accounts.find((account) => account.id === card)?.balancePaise).toBe(0);
    expect(state.categories.find((category) => category.id === beauty)?.totalPaise).toBe(0);

    const rows = await register(app, cookie);
    expect(rows.transfers.map((row) => row.operation)).toEqual(["move", "refund", "spend", null]);
  });

  it("refunds straight back to the card when the money lands there", async () => {
    const { app, cookie, card, beauty } = await ledger();

    await createOperation(app, cookie, {
      kind: "spend",
      accountId: card,
      categoryId: beauty,
      amountPaise: 54_000,
      date: "2026-12-06",
    });
    await createOperation(app, cookie, {
      kind: "refund",
      accountId: card,
      categoryId: beauty,
      amountPaise: 54_000,
      date: "2026-12-07",
    });

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === card)?.balancePaise).toBe(0);
    expect(state.categories.find((category) => category.id === beauty)?.totalPaise).toBe(0);
  });

  it("rejects the wrong category kind", async () => {
    const { app, cookie, upi, salary } = await ledger();
    const { response } = await createOperation(app, cookie, {
      kind: "spend",
      accountId: upi,
      categoryId: salary,
      amountPaise: 1_000,
      date: "2026-12-06",
    });

    expect(response.status).toBe(400);
  });

  it("returns 404 for a missing node", async () => {
    const { app, cookie, beauty } = await ledger();
    const { response } = await createOperation(app, cookie, {
      kind: "spend",
      accountId: "missing",
      categoryId: beauty,
      amountPaise: 1_000,
      date: "2026-12-06",
    });

    expect(response.status).toBe(404);
  });

  it("is idempotent on a retried operation id", async () => {
    const { app, cookie, upi, beauty } = await ledger();
    const payload = {
      id: "spend-retry",
      kind: "spend",
      accountId: upi,
      categoryId: beauty,
      amountPaise: 1_000,
      date: "2026-12-06",
    };

    const first = await createOperation(app, cookie, payload);
    const second = await createOperation(app, cookie, payload);

    expect(first.response.status).toBe(201);
    expect(second.response.status).toBe(200);

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(99_000);
  });
});
