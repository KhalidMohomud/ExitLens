import { TtlCache } from "@/lib/cache";
import { cgStats } from "@/lib/coingecko/client";
import { scanWallet, type ScanResult } from "@/lib/scan";
import { isSolanaAddress } from "@/lib/solana/address";
import { RpcError } from "@/lib/solana/rpc";

const SCAN_TTL_MS = 60_000;
const scanCache = new TtlCache<ScanResult>(SCAN_TTL_MS, 500);
/** One scan per address at a time: a double click does not cost twice. */
const inFlight = new Map<string, Promise<ScanResult>>();

/**
 * POST /api/scan  { "address": "<base58 Solana address>" }
 * Read-only: reads balances and public market data. No wallet connect, no
 * signing, no transactions. Results are cached for 60s per address.
 */
export async function POST(request: Request) {
  let address: unknown;
  try {
    ({ address } = await request.json());
  } catch {
    return badRequest('Send JSON like {"address": "<Solana address>"}');
  }
  if (typeof address !== "string" || !isSolanaAddress(address.trim())) {
    return badRequest("That is not a valid Solana address");
  }
  const key = address.trim();

  const cached = scanCache.get(key);
  if (cached) return Response.json(cached, { headers: { "x-exitlens-cache": "hit" } });

  const callsBefore = cgStats.requests;
  let pending = inFlight.get(key);
  if (!pending) {
    pending = scanWallet(key).finally(() => inFlight.delete(key));
    inFlight.set(key, pending);
  }

  try {
    const result = await pending;
    scanCache.set(key, result);
    const headers: Record<string, string> = { "x-exitlens-cache": "miss" };
    if (process.env.NODE_ENV !== "production") {
      // Dev only, approximate if scans overlap: CoinGecko calls this scan made.
      headers["x-exitlens-coingecko-calls"] = String(cgStats.requests - callsBefore);
    }
    return Response.json(result, { headers });
  } catch (err) {
    console.error("scan failed:", err instanceof Error ? err.message : err);
    const error =
      err instanceof RpcError
        ? "Could not read this wallet from Solana right now. Try again in a minute."
        : "The scan failed. Try again in a minute.";
    return Response.json({ error }, { status: 502 });
  }
}

function badRequest(error: string) {
  return Response.json({ error }, { status: 400 });
}
