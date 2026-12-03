import { cgStats } from "@/lib/coingecko/client";
import { clientIp } from "@/lib/rate-limit";
import { getScan, ScanRefused } from "@/lib/scan-cache";
import { isSolanaAddress } from "@/lib/solana/address";
import { RpcError } from "@/lib/solana/rpc";

/**
 * POST /api/scan  { "address": "<base58 Solana address>" }
 * Read-only: reads balances and public market data. No wallet connect, no
 * signing, no transactions. Results are cached for 60s per address; new scans
 * are rate limited (429/503 with Retry-After, see lib/scan-cache.ts).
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

  const callsBefore = cgStats.requests;
  try {
    const { result, cached } = await getScan(address.trim(), clientIp(request.headers));
    const headers: Record<string, string> = { "x-exitlens-cache": cached ? "hit" : "miss" };
    if (!cached && process.env.NODE_ENV !== "production") {
      // Dev only, approximate if scans overlap: CoinGecko calls this scan made.
      headers["x-exitlens-coingecko-calls"] = String(cgStats.requests - callsBefore);
    }
    return Response.json(result, { headers });
  } catch (err) {
    if (err instanceof ScanRefused) return err.toResponse();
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
