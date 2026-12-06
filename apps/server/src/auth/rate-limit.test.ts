import { describe, expect, it } from "vitest";
import { createLoginRateLimiter } from "./rate-limit.js";

function makeLimiter() {
  let time = 0;
  const limiter = createLoginRateLimiter({
    maxAttempts: 2,
    windowMs: 1_000,
    now: () => time,
  });
  return {
    limiter,
    advance: (ms: number) => {
      time += ms;
    },
  };
}

describe("login rate limiter", () => {
  it("allows attempts below the limit", () => {
    const { limiter } = makeLimiter();
    limiter.recordFailure("ip");

    expect(limiter.isLimited("ip")).toBe(false);
  });

  it("limits an IP at the maximum until the window expires", () => {
    const { limiter, advance } = makeLimiter();
    limiter.recordFailure("ip");
    limiter.recordFailure("ip");

    expect(limiter.isLimited("ip")).toBe(true);

    advance(1_001);
    expect(limiter.isLimited("ip")).toBe(false);
  });

  it("starts a fresh window after one expires", () => {
    const { limiter, advance } = makeLimiter();
    limiter.recordFailure("ip");
    limiter.recordFailure("ip");
    advance(1_001);
    limiter.recordFailure("ip");

    expect(limiter.isLimited("ip")).toBe(false);
  });

  it("resets on a successful login", () => {
    const { limiter } = makeLimiter();
    limiter.recordFailure("ip");
    limiter.recordFailure("ip");
    limiter.reset("ip");

    expect(limiter.isLimited("ip")).toBe(false);
  });

  it("tracks each IP separately", () => {
    const { limiter } = makeLimiter();
    limiter.recordFailure("one");
    limiter.recordFailure("one");

    expect(limiter.isLimited("one")).toBe(true);
    expect(limiter.isLimited("two")).toBe(false);
  });
});
