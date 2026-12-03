import "server-only";

import { TtlCache } from "@/lib/cache";
import { cgStats } from "@/lib/coingecko/client";
import { DailyBudget, RateLimiter, type Decision } from "@/lib/rate-limit";
import { scanWallet, type ScanResult } from "@/lib/scan";

const SCAN_TTL_MS = 60_000;
const scanCache = new TtlCache<ScanResult>(SCAN_TTL_MS, 500);
/** One scan per address at a time: a double click does not cost twice. */
const inFlight = new Map<string, Promise<ScanResult>>();

// Only a new scan spends CoinGecko calls (a few, up to ~50 for a huge wallet).
// Cached results and joining a scan already running are free.
/** Per client: 6 at once, then 4 a minute. */
const perClient = new RateLimiter(6, 15_000);
/** All clients together, per server instance: 30 at once, then 30 a minute. */
const allClients = new RateLimiter(30, 2_000);
/** CoinGecko calls per UTC day; ~15k/day stays inside a 500k/month plan. */
const daily = new DailyBudget(dailyCallBudget(), () => cgStats.requests);

const REFUSALS = {
  client: { status: 429, message: (s: number) => `Too many new scans from your network. Try again in ${s}s.` },
  busy: { status: 503, message: (s: number) => `ExitLens is busy right now. Try again in ${s}s.` },
  budget: {
    status: 503,
    message: () => "ExitLens has used today's CoinGecko data budget. New scans open again at 00:00 UTC.",
  },
} as const;

/** A new scan was refused by a limit. Carries the HTTP status and a plain message. */
export class ScanRefused extends Error {
  readonly status: number;

  constructor(
    readonly reason: keyof typeof REFUSALS,
    readonly retryAfterSec: number,
  ) {
    super(REFUSALS[reason].message(retryAfterSec));
    this.name = "ScanRefused";
    this.status = REFUSALS[reason].status;
  }

  toResponse(): Response {
    return Response.json(
      { error: this.message },
      { status: this.status, headers: { "retry-after": String(this.retryAfterSec) } },
    );
  }
}

/**
 * Scan a wallet, reusing a result from the last 60s. Shared by /api/scan and
 * the share card, so rendering the card right after a scan costs no API calls.
 * `address` must already be validated; `client` is the caller's IP.
 * Throws ScanRefused when a new scan would go over a limit.
 */
export async function getScan(
  address: string,
  client: string,
): Promise<{ result: ScanResult; cached: boolean }> {
  const hit = scanCache.get(address);
  if (hit) return { result: hit, cached: true };

  let pending = inFlight.get(address);
  if (!pending) {
    admit(client);
    pending = scanWallet(address).finally(() => inFlight.delete(address));
    inFlight.set(address, pending);
  }
  const result = await pending;
  scanCache.set(address, result);
  return { result, cached: false };
}

/** Cheapest check first; a client over its own limit does not use up the shared one. */
function admit(client: string): void {
  const checks: [keyof typeof REFUSALS, () => Decision][] = [
    ["budget", () => daily.check()],
    ["client", () => perClient.take(client)],
    ["busy", () => allClients.take("all")],
  ];
  for (const [reason, check] of checks) {
    const decision = check();
    if (!decision.ok) throw new ScanRefused(reason, decision.retryAfterSec);
  }
}

function dailyCallBudget(): number {
  const n = Number(process.env.COINGECKO_DAILY_CALL_BUDGET);
  return Number.isInteger(n) && n > 0 ? n : 15_000;
}
