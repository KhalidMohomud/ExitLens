import "server-only";

/**
 * CoinGecko API settings, kept in one place.
 *
 * The hackathon Analyst key uses the Pro API. If the key turns out to be a Demo
 * key, set COINGECKO_API_TIER=demo in .env.local: that one line switches both
 * the base URL and the header name.
 */
export type CoinGeckoTier = "pro" | "demo";

const TIERS: Record<CoinGeckoTier, { baseUrl: string; keyHeader: string }> = {
  pro: {
    baseUrl: "https://pro-api.coingecko.com/api/v3",
    keyHeader: "x-cg-pro-api-key",
  },
  demo: {
    baseUrl: "https://api.coingecko.com/api/v3",
    keyHeader: "x-cg-demo-api-key",
  },
};

export function getCoinGeckoConfig() {
  const tier: CoinGeckoTier =
    process.env.COINGECKO_API_TIER?.trim().toLowerCase() === "demo" ? "demo" : "pro";
  const apiKey = process.env.COINGECKO_API_KEY?.trim() || null;
  return { tier, apiKey, ...TIERS[tier] };
}
