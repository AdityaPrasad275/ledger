import { describe, expect, it } from "vitest";
import { clientIp } from "./client-ip.js";

describe("clientIp", () => {
  it("uses the address Fly Proxy saw", () => {
    const headers = new Headers({ "fly-client-ip": "203.0.113.9" });
    expect(clientIp(headers)).toBe("203.0.113.9");
  });

  it("ignores the spoofable forwarded chain", () => {
    const headers = new Headers({
      "x-forwarded-for": "6.6.6.6, 203.0.113.9",
      "fly-client-ip": "203.0.113.9",
    });
    expect(clientIp(headers)).toBe("203.0.113.9");
  });

  it("does not fall back to X-Forwarded-For", () => {
    const headers = new Headers({ "x-forwarded-for": "6.6.6.6" });
    expect(clientIp(headers)).toBe("local");
  });

  it("trims the header and treats a blank value as local", () => {
    expect(clientIp(new Headers({ "fly-client-ip": " 198.51.100.2 " }))).toBe("198.51.100.2");
    expect(clientIp(new Headers({ "fly-client-ip": "   " }))).toBe("local");
    expect(clientIp(new Headers())).toBe("local");
  });
});
