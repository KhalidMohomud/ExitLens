import { connection } from "next/server";
import { getCoinGeckoConfig } from "@/lib/coingecko/config";
import { cgFetch, CoinGeckoError } from "@/lib/coingecko/client";
import { getRpcConfig, rpc } from "@/lib/solana/rpc";

const WSOL_MINT = "So11111111111111111111111111111111111111112";

type OnchainTokenPrice = {
  data: { attributes: { token_prices: Record<string, string | null> } };
};

type KeyUsage = {
  plan?: string;
  rate_limit_request_per_minute?: number;
  monthly_call_credit?: number;
  current_remaining_monthly_calls?: number;
};

/**
 * GET /api/health
 * Checks that the CoinGecko key is set and works for onchain data.
 * Reports only booleans, status codes and public numbers: never the key.
 */
export async function GET() {
  await connection(); // always run at request time, never prerendered

  const { tier, apiKey } = getCoinGeckoConfig();
  const solanaRpc = await checkRpc();

  if (!apiKey) {
    return Response.json(
      {
        ok: false,
        coingecko: {
          tier,
          configured: false,
          ok: false,
          error: "COINGECKO_API_KEY is not set (put it in .env.local)",
        },
        rpc: solanaRpc,
      },
      { status: 503 },
    );
  }

  const started = Date.now();
  try {
    const price = await cgFetch<OnchainTokenPrice>(
      `/onchain/simple/networks/solana/token_price/${WSOL_MINT}`,
    );
    const solPriceUsd = Number(Object.values(price.data.attributes.token_prices)[0]);
    const usage = tier === "pro" ? await readUsage() : null;

    return Response.json(
      {
        ok: solanaRpc.ok,
        coingecko: {
          tier,
          configured: true,
          ok: true,
          latencyMs: Date.now() - started,
          solPriceUsd: Number.isFinite(solPriceUsd) ? solPriceUsd : null,
          usage,
        },
        rpc: solanaRpc,
      },
      { status: solanaRpc.ok ? 200 : 503 },
    );
  } catch (err) {
    const status = err instanceof CoinGeckoError ? err.status : 0;
    const hint =
      tier === "pro" && [400, 401, 403].includes(status)
        ? "If this is a Demo key, set COINGECKO_API_TIER=demo in .env.local"
        : undefined;
    return Response.json(
      {
        ok: false,
        coingecko: {
          tier,
          configured: true,
          ok: false,
          status,
          error: err instanceof Error ? err.message : "unknown error",
          hint,
        },
        rpc: solanaRpc,
      },
      { status: 503 },
    );
  }
}

/** Solana RPC reachability: Helius if HELIUS_API_KEY is set, else public RPC. */
async function checkRpc() {
  const { provider } = getRpcConfig();
  const configured = provider === "helius";
  try {
    const slot = await rpc<number>("getSlot", []);
    return { configured, provider, ok: true, slot };
  } catch (err) {
    return { configured, provider, ok: false, error: (err as Error).message };
  }
}

/** Plan and remaining credits from /key (Pro only). Best effort. */
async function readUsage(): Promise<KeyUsage | null> {
  try {
    const u = await cgFetch<KeyUsage>("/key");
    return {
      plan: u.plan,
      rate_limit_request_per_minute: u.rate_limit_request_per_minute,
      monthly_call_credit: u.monthly_call_credit,
      current_remaining_monthly_calls: u.current_remaining_monthly_calls,
    };
  } catch {
    return null;
  }
}
