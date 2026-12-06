import { describe, expect, it } from "vitest";
import { createNode, makeApp, signedInApp } from "../../test/helpers.js";

describe("node routes", () => {
  it("requires a session", async () => {
    const response = await makeApp().request("/api/nodes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ kind: "asset", name: "upi" }),
    });
    expect(response.status).toBe(401);
  });

  it("creates an asset with an opening balance from genesis", async () => {
    const { app, cookie } = await signedInApp();
    const { response, body } = await createNode(app, cookie, {
      kind: "asset",
      name: "UPI",
      openingBalancePaise: 500_000,
      openingBalanceDate: "2026-12-01",
    });

    expect(response.status).toBe(201);
    expect(body.node.path).toBe("upi");
    expect(body.state.accounts).toEqual([
      expect.objectContaining({ path: "upi", balancePaise: 500_000 }),
    ]);

    const register = (await (
      await app.request("/api/transfers?accountId=" + body.node.id, {
        headers: { cookie },
      })
    ).json()) as { transfers: Array<{ from: { path: string }; to: { path: string } }> };

    expect(register.transfers).toHaveLength(1);
    expect(register.transfers[0]).toMatchObject({
      from: { path: "genesis" },
      to: { path: "upi" },
    });
  });

  it("creates a liability opening as a signed negative balance", async () => {
    const { app, cookie } = await signedInApp();
    const { body } = await createNode(app, cookie, {
      kind: "liability",
      name: "Card",
      openingBalancePaise: 300_000,
      openingBalanceDate: "2026-12-01",
    });

    expect(body.state.accounts).toEqual([
      expect.objectContaining({ path: "card", balancePaise: -300_000 }),
    ]);
  });

  it("derives a child category path from its parent", async () => {
    const { app, cookie } = await signedInApp();
    const food = await createNode(app, cookie, { kind: "expense", name: "Food" });
    const chai = await createNode(app, cookie, {
      kind: "expense",
      name: "Chai",
      parentId: food.body.node.id,
    });

    expect(chai.response.status).toBe(201);
    expect(chai.body.node.path).toBe("food/chai");
  });

  it("rejects a duplicate path", async () => {
    const { app, cookie } = await signedInApp();
    await createNode(app, cookie, { kind: "asset", name: "UPI" });
    const second = await createNode(app, cookie, { kind: "asset", name: "upi" });
    expect(second.response.status).toBe(409);
  });

  it("rejects an opening balance on a category", async () => {
    const { app, cookie } = await signedInApp();
    const { response } = await createNode(app, cookie, {
      kind: "expense",
      name: "Food",
      openingBalancePaise: 10_000,
    });
    expect(response.status).toBe(400);
  });

  it("rejects a missing parent", async () => {
    const { app, cookie } = await signedInApp();
    const { response } = await createNode(app, cookie, {
      kind: "expense",
      name: "Chai",
      parentId: "missing",
    });
    expect(response.status).toBe(404);
  });
});
