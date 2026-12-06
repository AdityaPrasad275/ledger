import { describe, expect, it } from "vitest";
import {
  createNode,
  createOperation,
  getState,
  makeApp,
  register,
} from "../../test/helpers.js";

async function twoUsers() {
  const app = makeApp();
  const asha = (await register(app, "asha")).cookie;
  const ben = (await register(app, "ben")).cookie;
  return { app, asha, ben };
}

describe("one ledger per user", () => {
  it("keeps accounts and categories invisible to the other user", async () => {
    const { app, asha, ben } = await twoUsers();

    await createNode(app, asha, { kind: "asset", name: "UPI" });
    await createNode(app, asha, { kind: "expense", name: "Food" });

    expect(await getState(app, ben)).toEqual({ accounts: [], categories: [] });
    expect((await getState(app, asha)).accounts).toHaveLength(1);
    expect((await getState(app, asha)).categories).toHaveLength(1);
  });

  it("lets both users have an account with the same name", async () => {
    const { app, asha, ben } = await twoUsers();

    const first = await createNode(app, asha, { kind: "asset", name: "UPI" });
    const second = await createNode(app, ben, { kind: "asset", name: "UPI" });

    expect(first.response.status).toBe(201);
    expect(second.response.status).toBe(201);
    expect(first.body.node.id).not.toBe(second.body.node.id);
    expect(second.body.node.path).toBe("upi");
  });

  it("refuses a transfer that uses the other user's account", async () => {
    const { app, asha, ben } = await twoUsers();

    const upi = await createNode(app, asha, { kind: "asset", name: "UPI" });
    const food = await createNode(app, asha, { kind: "expense", name: "Food" });

    const { response } = await createOperation(app, ben, {
      kind: "spend",
      accountId: upi.body.node.id,
      categoryId: food.body.node.id,
      amountPaise: 1_000,
      date: "2026-12-01",
    });

    expect(response.status).toBe(404);
    expect(await getState(app, ben)).toEqual({ accounts: [], categories: [] });
  });

  it("keeps each user's register to their own rows", async () => {
    const { app, asha, ben } = await twoUsers();

    const upi = await createNode(app, asha, { kind: "asset", name: "UPI" });
    const food = await createNode(app, asha, { kind: "expense", name: "Food" });
    await createOperation(app, asha, {
      kind: "spend",
      accountId: upi.body.node.id,
      categoryId: food.body.node.id,
      amountPaise: 1_000,
      date: "2026-12-01",
    });

    const ashaRegister = await app.request("/api/transfers", {
      headers: { cookie: asha },
    });
    const benRegister = await app.request("/api/transfers", {
      headers: { cookie: ben },
    });

    expect(((await ashaRegister.json()) as { transfers: unknown[] }).transfers).toHaveLength(1);
    expect(((await benRegister.json()) as { transfers: unknown[] }).transfers).toEqual([]);
  });

  it("gives a new account a working opening balance", async () => {
    const { app, asha } = await twoUsers();

    const created = await createNode(app, asha, {
      kind: "asset",
      name: "Cash",
      openingBalancePaise: 50_000,
      openingBalanceDate: "2026-12-01",
    });

    expect(created.response.status).toBe(201);
    expect(created.body.state.accounts).toEqual([
      expect.objectContaining({ path: "cash", balancePaise: 50_000 }),
    ]);
  });
});
