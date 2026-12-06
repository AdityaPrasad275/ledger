import { describe, expect, it } from "vitest";
import {
  createNode,
  createTransfer,
  getState,
  signedInApp,
} from "../../test/helpers.js";

describe("transfer routes", () => {
  async function ledger() {
    const { app, cookie } = await signedInApp();
    const upi = await createNode(app, cookie, {
      kind: "asset",
      name: "UPI",
      openingBalancePaise: 500_000,
      openingBalanceDate: "2026-12-01",
    });
    const food = await createNode(app, cookie, { kind: "expense", name: "Food" });
    const chai = await createNode(app, cookie, {
      kind: "expense",
      name: "Chai",
      parentId: food.body.node.id,
    });
    return {
      app,
      cookie,
      upi: upi.body.node.id,
      food: food.body.node.id,
      chai: chai.body.node.id,
    };
  }

  it("records a spend and moves the account and category totals", async () => {
    const { app, cookie, upi, chai } = await ledger();
    const { response, body } = await createTransfer(app, cookie, {
      fromId: upi,
      toId: chai,
      amountPaise: 1_000,
      date: "2026-12-05",
      note: "chai",
    });

    expect(response.status).toBe(201);
    expect(body.transfer.amountPaise).toBe(1_000);

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(499_000);
    expect(state.categories.find((category) => category.path === "food")?.totalPaise).toBe(
      1_000,
    );
    expect(
      state.categories.find((category) => category.path === "food/chai")?.totalPaise,
    ).toBe(1_000);
  });

  it("is idempotent on a retried transfer id", async () => {
    const { app, cookie, upi, food } = await ledger();
    const payload = {
      id: "retry-1",
      fromId: upi,
      toId: food,
      amountPaise: 2_000,
      date: "2026-12-05",
    };

    const first = await createTransfer(app, cookie, payload);
    const second = await createTransfer(app, cookie, payload);
    expect(first.response.status).toBe(201);
    expect(second.response.status).toBe(200);

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === upi)?.balancePaise).toBe(498_000);
  });

  it("rejects category to category", async () => {
    const { app, cookie, food } = await ledger();
    const salary = await createNode(app, cookie, { kind: "income", name: "Salary" });
    const { response } = await createTransfer(app, cookie, {
      fromId: food,
      toId: salary.body.node.id,
      amountPaise: 1_000,
      date: "2026-12-05",
    });
    expect(response.status).toBe(400);
  });

  it("rejects the same node and non-positive amounts", async () => {
    const { app, cookie, upi } = await ledger();

    for (const body of [
      { fromId: upi, toId: upi, amountPaise: 1_000, date: "2026-12-05" },
      { fromId: upi, toId: upi, amountPaise: 0, date: "2026-12-05" },
    ]) {
      const { response } = await createTransfer(app, cookie, body);
      expect(response.status).toBe(400);
    }
  });

  it("rejects an impossible date", async () => {
    const { app, cookie, upi, food } = await ledger();
    const { response } = await createTransfer(app, cookie, {
      fromId: upi,
      toId: food,
      amountPaise: 1_000,
      date: "2026-02-30",
    });
    expect(response.status).toBe(400);
  });

  it("lists the register newest first and filters it", async () => {
    const { app, cookie, upi, food } = await ledger();

    await createTransfer(app, cookie, {
      id: "t-old",
      fromId: upi,
      toId: food,
      amountPaise: 1_000,
      date: "2026-12-01",
    });
    await createTransfer(app, cookie, {
      id: "t-new",
      fromId: upi,
      toId: food,
      amountPaise: 2_000,
      date: "2026-12-05",
    });

    const all = (await (
      await app.request("/api/transfers", { headers: { cookie } })
    ).json()) as {
      transfers: Array<{ id: string; from: { path: string }; to: { path: string } }>;
    };

    expect(all.transfers.map((transfer) => transfer.id)).toEqual([
      "t-new",
      "t-old",
      "opening-" + upi,
    ]);
    expect(all.transfers[0]).toMatchObject({ from: { path: "upi" }, to: { path: "food" } });

    const narrowed = (await (
      await app.request("/api/transfers?from=2026-12-02&to=2026-12-05", {
        headers: { cookie },
      })
    ).json()) as { transfers: Array<{ id: string }> };
    expect(narrowed.transfers.map((transfer) => transfer.id)).toEqual(["t-new"]);

    const byCategory = (await (
      await app.request("/api/transfers?categoryPath=food", { headers: { cookie } })
    ).json()) as { transfers: Array<{ id: string }> };
    expect(byCategory.transfers.map((transfer) => transfer.id)).toEqual(["t-new", "t-old"]);
  });
});
