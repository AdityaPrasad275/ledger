import { describe, expect, it } from "vitest";
import {
  createNode,
  createOperation,
  getState,
  signedInApp,
  type TestApp,
} from "../../test/helpers.js";

async function setBalance(
  app: TestApp,
  cookie: string,
  accountId: string,
  body: Record<string, unknown>,
) {
  const response = await app.request(`/api/accounts/${accountId}/balance`, {
    method: "POST",
    headers: { "content-type": "application/json", cookie },
    body: JSON.stringify(body),
  });

  return {
    response,
    body: (await response.json()) as {
      transfer: { id: string; amountPaise: number; note: string | null } | null;
      state: { accounts: Array<{ id: string; balancePaise: number }> };
    },
  };
}

describe("account balance route", () => {
  it("sets an account balance and records the difference", async () => {
    const { app, cookie } = await signedInApp();
    const upi = await createNode(app, cookie, { kind: "asset", name: "UPI" });
    const id = upi.body.node.id;

    const { response, body } = await setBalance(app, cookie, id, {
      balancePaise: 300_000,
      date: "2026-12-06",
    });

    expect(response.status).toBe(201);
    expect(body.transfer).toMatchObject({ amountPaise: 300_000, note: "Balance adjustment" });

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === id)?.balancePaise).toBe(300_000);
  });

  it("is a set, not an add: re-setting to the same number does nothing", async () => {
    const { app, cookie } = await signedInApp();
    const upi = await createNode(app, cookie, { kind: "asset", name: "UPI" });
    const id = upi.body.node.id;

    await setBalance(app, cookie, id, { balancePaise: 300_000, date: "2026-12-06" });
    const { response, body } = await setBalance(app, cookie, id, {
      balancePaise: 300_000,
      date: "2026-12-07",
    });

    expect(response.status).toBe(200);
    expect(body.transfer).toBeNull();

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === id)?.balancePaise).toBe(300_000);
  });

  it("sets a lower balance by posting the difference the other way", async () => {
    const { app, cookie } = await signedInApp();
    const upi = await createNode(app, cookie, { kind: "asset", name: "UPI" });
    const id = upi.body.node.id;

    await setBalance(app, cookie, id, { balancePaise: 300_000, date: "2026-12-01" });
    const { response, body } = await setBalance(app, cookie, id, {
      balancePaise: 100_000,
      date: "2026-12-06",
    });

    expect(response.status).toBe(201);
    expect(body.transfer).toMatchObject({ amountPaise: 200_000 });

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === id)?.balancePaise).toBe(100_000);
  });

  it("sets a negative balance for money owed", async () => {
    const { app, cookie } = await signedInApp();
    const card = await createNode(app, cookie, { kind: "liability", name: "Card" });
    const id = card.body.node.id;

    const { response } = await setBalance(app, cookie, id, {
      balancePaise: -300_000,
      date: "2026-12-06",
    });

    expect(response.status).toBe(201);

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === id)?.balancePaise).toBe(-300_000);
  });

  it("sets a balance after activity", async () => {
    const { app, cookie } = await signedInApp();
    const upi = await createNode(app, cookie, { kind: "asset", name: "UPI" });
    const food = await createNode(app, cookie, { kind: "expense", name: "Food" });
    const id = upi.body.node.id;

    await setBalance(app, cookie, id, { balancePaise: 300_000, date: "2026-12-01" });
    await createOperation(app, cookie, {
      kind: "spend",
      accountId: id,
      categoryId: food.body.node.id,
      amountPaise: 100_000,
      date: "2026-12-05",
    });

    const { response } = await setBalance(app, cookie, id, {
      balancePaise: 500_000,
      date: "2026-12-06",
    });

    expect(response.status).toBe(201);

    const state = await getState(app, cookie);
    expect(state.accounts.find((account) => account.id === id)?.balancePaise).toBe(500_000);
  });

  it("rejects a category and a missing account", async () => {
    const { app, cookie } = await signedInApp();
    const food = await createNode(app, cookie, { kind: "expense", name: "Food" });

    const category = await setBalance(app, cookie, food.body.node.id, {
      balancePaise: 1_000,
      date: "2026-12-06",
    });
    expect(category.response.status).toBe(400);

    const missing = await setBalance(app, cookie, "missing", {
      balancePaise: 1_000,
      date: "2026-12-06",
    });
    expect(missing.response.status).toBe(404);
  });
});
