// In-memory limits. Per server instance, like TtlCache: on Vercel each warm
// function keeps its own counts, so these are soft limits that stop one client
// or a burst from burning the CoinGecko quota, not exact global ones.

export type Decision = { ok: true } | { ok: false; retryAfterSec: number };

/**
 * Token bucket per key: `capacity` requests at once, then one more every
 * `refillEveryMs`. The least recently seen keys are dropped past `maxKeys`.
 */
export class RateLimiter {
  private buckets = new Map<string, { tokens: number; at: number }>();

  constructor(
    private readonly capacity: number,
    private readonly refillEveryMs: number,
    private readonly now: () => number = Date.now,
    private readonly maxKeys = 10_000,
  ) {}

  take(key: string): Decision {
    const t = this.now();
    const prev = this.buckets.get(key);
    const tokens = prev
      ? Math.min(this.capacity, prev.tokens + (t - prev.at) / this.refillEveryMs)
      : this.capacity;
    this.buckets.delete(key); // re-insert last: Map order is least recently seen first

    if (tokens < 1) {
      this.buckets.set(key, { tokens, at: t });
      return { ok: false, retryAfterSec: Math.ceil(((1 - tokens) * this.refillEveryMs) / 1000) };
    }
    this.buckets.set(key, { tokens: tokens - 1, at: t });
    if (this.buckets.size > this.maxKeys) {
      const oldest = this.buckets.keys().next().value;
      if (oldest !== undefined) this.buckets.delete(oldest);
    }
    return { ok: true };
  }
}

/**
 * A cap on some running count (e.g. CoinGecko calls) per UTC day. `used` reads
 * the running total; the budget is what it may grow by within one day.
 */
export class DailyBudget {
  private day = "";
  private usedAtDayStart = 0;

  constructor(
    private readonly limit: number,
    private readonly used: () => number,
    private readonly now: () => number = Date.now,
  ) {}

  check(): Decision {
    const t = this.now();
    const day = new Date(t).toISOString().slice(0, 10);
    if (day !== this.day) {
      this.day = day;
      this.usedAtDayStart = this.used();
    }
    if (this.used() - this.usedAtDayStart < this.limit) return { ok: true };
    return { ok: false, retryAfterSec: secondsToUtcMidnight(t) };
  }
}

function secondsToUtcMidnight(t: number): number {
  const d = new Date(t);
  const midnight = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  return Math.max(1, Math.ceil((midnight - t) / 1000));
}

/**
 * The caller's IP. On Vercel, x-real-ip and x-forwarded-for are set by the
 * platform (a client cannot spoof them). Elsewhere, behind no proxy, all
 * callers share one "unknown" bucket.
 */
export function clientIp(headers: Headers): string {
  return (
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}
