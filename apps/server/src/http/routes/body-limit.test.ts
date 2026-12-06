import { describe, expect, it } from "vitest";
import { signedInApp } from "../../test/helpers.js";

describe("request body limit", () => {
  it("rejects an oversized API body with 413", async () => {
    const { app, cookie } = await signedInApp();

    const response = await app.request("/api/nodes", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ kind: "asset", name: "x".repeat(40_000) }),
    });

    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      error: {
        code: "PAYLOAD_TOO_LARGE",
        message: "Request body is too large.",
      },
    });
  });

  it("still accepts a normal API body", async () => {
    const { app, cookie } = await signedInApp();

    const response = await app.request("/api/nodes", {
      method: "POST",
      headers: { "content-type": "application/json", cookie },
      body: JSON.stringify({ kind: "asset", name: "UPI" }),
    });

    expect(response.status).toBe(201);
  });
});
