import "server-only";

import { TtlCache } from "@/lib/cache";
import { scanWallet, type ScanResult } from "@/lib/scan";

const SCAN_TTL_MS = 60_000;
const scanCache = new TtlCache<ScanResult>(SCAN_TTL_MS, 500);
/** One scan per address at a time: a double click does not cost twice. */
const inFlight = new Map<string, Promise<ScanResult>>();

/**
 * Scan a wallet, reusing a result from the last 60s. Shared by /api/scan and
 * the share card, so rendering the card right after a scan costs no API calls.
 * `address` must already be validated.
 */
export async function getScan(address: string): Promise<{ result: ScanResult; cached: boolean }> {
  const hit = scanCache.get(address);
  if (hit) return { result: hit, cached: true };

  let pending = inFlight.get(address);
  if (!pending) {
    pending = scanWallet(address).finally(() => inFlight.delete(address));
    inFlight.set(address, pending);
  }
  const result = await pending;
  scanCache.set(address, result);
  return { result, cached: false };
}
