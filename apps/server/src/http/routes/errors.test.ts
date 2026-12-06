import { describe, expect, it } from "vitest";
import { createNode, makeApp, signedInApp } from "../../test/helpers.js";

describe("error handling", () => {
  it("maps validation failures to the standard error shape", async () => {
    const { app, cookie } = await signedInApp();
    const { response, body } = await createNode(app, cookie, {
      kind: "not-a-kind",
      name: "",
    });

    expect(response.status).toBe(400);
    const errorBody = body as unknown as {
      error: { code: string; message: string; details?: unknown[] };
    };
    expect(errorBody.error.code).toBe("VALIDATION");
    expect(typeof errorBody.error.message).toBe("string");
    expect(Array.isArray(errorBody.error.details)).toBe(true);
  });

  it("maps auth failures to the standard error shape", async () => {
    const response = await makeApp().request("/api/state");
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: { code: "UNAUTHORIZED", message: "Not signed in." },
    });
  });

  it("rejects a cross-origin mutation", async () => {
    const { app, cookie } = await signedInApp();
    const response = await app.request("/api/nodes", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie,
        origin: "https://evil.example",
      },
      body: JSON.stringify({ kind: "asset", name: "UPI" }),
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({
      error: { code: "FORBIDDEN", message: "Bad origin." },
    });
  });
});
