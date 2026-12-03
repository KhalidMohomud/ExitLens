import { describe, expect, it } from "vitest";
import { clientIp, DailyBudget, RateLimiter } from "./rate-limit";

function clock(start = Date.UTC(2026, 11, 3, 10, 0, 0)) {
  let t = start;
  return { now: () => t, advance: (ms: number) => (t += ms) };
}

describe("RateLimiter", () => {
  it("allows a burst up to capacity, then refuses with a wait", () => {
    const c = clock();
    const limit = new RateLimiter(3, 10_000, c.now);
    expect([limit.take("a"), limit.take("a"), limit.take("a")]).toEqual([
      { ok: true },
      { ok: true },
      { ok: true },
    ]);
    expect(limit.take("a")).toEqual({ ok: false, retryAfterSec: 10 });
  });

  it("refills one token per interval, never above capacity", () => {
    const c = clock();
    const limit = new RateLimiter(2, 10_000, c.now);
    limit.take("a");
    limit.take("a");
    c.advance(4_000);
    expect(limit.take("a")).toEqual({ ok: false, retryAfterSec: 6 });
    c.advance(6_000);
    expect(limit.take("a")).toEqual({ ok: true });

    c.advance(60 * 60_000); // an hour idle still only gives `capacity`
    expect([limit.take("a").ok, limit.take("a").ok, limit.take("a").ok]).toEqual([true, true, false]);
  });

  it("keeps keys apart", () => {
    const limit = new RateLimiter(1, 10_000, clock().now);
    expect(limit.take("a").ok).toBe(true);
    expect(limit.take("a").ok).toBe(false);
    expect(limit.take("b").ok).toBe(true);
  });

  it("forgets the least recently seen key past maxKeys", () => {
    const limit = new RateLimiter(1, 10_000, clock().now, 2);
    limit.take("a");
    limit.take("b");
    limit.take("c"); // drops "a"
    expect(limit.take("a").ok).toBe(true);
    expect(limit.take("c").ok).toBe(false);
  });
});

describe("DailyBudget", () => {
  it("refuses once the count has grown by the limit today, until UTC midnight", () => {
    const c = clock(Date.UTC(2026, 11, 3, 23, 0, 0));
    let calls = 500; // calls made before the budget first looked
    const budget = new DailyBudget(100, () => calls, c.now);

    expect(budget.check()).toEqual({ ok: true });
    calls += 99;
    expect(budget.check()).toEqual({ ok: true });
    calls += 1;
    expect(budget.check()).toEqual({ ok: false, retryAfterSec: 3600 });

    c.advance(60 * 60_000); // 00:00 UTC: a new day
    expect(budget.check()).toEqual({ ok: true });
  });
});

describe("clientIp", () => {
  it("prefers x-real-ip, then the first x-forwarded-for hop", () => {
    expect(clientIp(new Headers({ "x-real-ip": "1.2.3.4", "x-forwarded-for": "5.6.7.8" }))).toBe("1.2.3.4");
    expect(clientIp(new Headers({ "x-forwarded-for": "5.6.7.8, 10.0.0.1" }))).toBe("5.6.7.8");
    expect(clientIp(new Headers())).toBe("unknown");
  });
});
