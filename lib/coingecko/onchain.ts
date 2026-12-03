import "server-only";
import { TtlCache } from "@/lib/cache";
import { cgFetch } from "./client";

/**
 * Typed access to the CoinGecko onchain (GeckoTerminal) API for Solana.
 *
 * - getTokens:      /onchain/networks/solana/tokens/multi  (30 mints per call)
 * - listTokenPools: /onchain/networks/solana/tokens/{mint}/pools
 * - getPools:       /onchain/networks/solana/pools/multi   (30 pools per call)
 * - getSimplePrices:/simple/price (majors only)
 *
 * Every result is cached for 60s, keyed by mint or pool address.
 */

const NETWORK = "solana";
const BATCH_SIZE = 30;
const CONCURRENCY = 4;
const TTL_MS = 60_000;

export type Pool = {
  address: string;
  name: string;
  dex: string;
  baseMint: string;
  quoteMint: string;
  baseTokenPriceUsd: number | null;
  quoteTokenPriceUsd: number | null;
  /** Total value of both sides, as CoinGecko reports it. */
  reserveUsd: number | null;
  /** USD value of each side. Only present when fetched with composition. */
  baseLiquidityUsd: number | null;
  quoteLiquidityUsd: number | null;
  volume24hUsd: number | null;
};

export type TokenMarket = {
  mint: string;
  name: string | null;
  symbol: string | null;
  decimals: number | null;
  imageUrl: string | null;
  coingeckoId: string | null;
  priceUsd: number | null;
  totalReserveUsd: number | null;
  volume24hUsd: number | null;
  /** CoinGecko's top pool for this token, with composition. */
  topPool: Pool | null;
};

// ---- raw JSON:API shapes (only the fields we read) -------------------------

type Ref = { data: { id: string } | null } | undefined;

type RawPool = {
  id: string;
  type: string;
  attributes: {
    address: string;
    name: string;
    reserve_in_usd?: string | null;
    base_token_price_usd?: string | null;
    quote_token_price_usd?: string | null;
    base_token_liquidity_usd?: string | null;
    quote_token_liquidity_usd?: string | null;
    volume_usd?: { h24?: string | null };
  };
  relationships: { base_token?: Ref; quote_token?: Ref; dex?: Ref };
};

type RawToken = {
  attributes: {
    address: string;
    name?: string | null;
    symbol?: string | null;
    decimals?: number | null;
    image_url?: string | null;
    coingecko_coin_id?: string | null;
    price_usd?: string | null;
    total_reserve_in_usd?: string | null;
    volume_usd?: { h24?: string | null };
  };
  relationships?: { top_pools?: { data?: { id: string }[] } };
};

// ---- caches -----------------------------------------------------------------

const tokenCache = new TtlCache<TokenMarket | null>(TTL_MS); // null = CoinGecko has no data
const poolListCache = new TtlCache<Pool[]>(TTL_MS);
const poolCache = new TtlCache<Pool>(TTL_MS);
const simplePriceCache = new TtlCache<number | null>(TTL_MS);

// ---- public API ---------------------------------------------------------------

/**
 * Market data for many mints, 30 per request. Mints CoinGecko does not know
 * are simply absent from `tokens`. Mints whose request failed are listed in
 * `failed`, so the caller can show them as unknown instead of $0.
 */
export async function getTokens(
  mints: string[],
): Promise<{ tokens: Map<string, TokenMarket>; failed: string[] }> {
  const tokens = new Map<string, TokenMarket>();
  const failed: string[] = [];
  const missing: string[] = [];

  for (const mint of new Set(mints)) {
    const cached = tokenCache.get(mint);
    if (cached === undefined) missing.push(mint);
    else if (cached) tokens.set(mint, cached);
  }

  await mapLimit(chunk(missing, BATCH_SIZE), CONCURRENCY, async (batch) => {
    let body: { data: RawToken[]; included?: RawPool[] };
    try {
      body = await cgFetch(
        `/onchain/networks/${NETWORK}/tokens/multi/${batch.join(",")}` +
          `?include=top_pools&include_composition=true`,
      );
    } catch {
      failed.push(...batch);
      return;
    }

    const pools = new Map<string, Pool>();
    for (const raw of body.included ?? []) {
      if (raw.type !== "pool") continue;
      const pool = parsePool(raw);
      pools.set(raw.id, pool);
      poolCache.set(pool.address, pool);
    }

    const found = new Set<string>();
    for (const raw of body.data ?? []) {
      const token = parseToken(raw, pools);
      found.add(token.mint);
      tokenCache.set(token.mint, token);
      tokens.set(token.mint, token);
    }
    for (const mint of batch) {
      if (!found.has(mint)) tokenCache.set(mint, null);
    }
  });

  return { tokens, failed };
}

/**
 * Up to 20 pools for one token (CoinGecko's default sort). Without composition:
 * use getPools on the ones you keep to learn each side's liquidity.
 */
export async function listTokenPools(mint: string): Promise<Pool[]> {
  const cached = poolListCache.get(mint);
  if (cached) return cached;

  const body = await cgFetch<{ data: RawPool[] }>(
    `/onchain/networks/${NETWORK}/tokens/${mint}/pools`,
  );
  const pools = (body.data ?? []).map(parsePool);
  poolListCache.set(mint, pools);
  return pools;
}

/** Pools by address with composition (each side's USD liquidity), 30 per request. */
export async function getPools(
  addresses: string[],
): Promise<{ pools: Map<string, Pool>; failed: string[] }> {
  const pools = new Map<string, Pool>();
  const failed: string[] = [];
  const missing: string[] = [];

  for (const address of new Set(addresses)) {
    const cached = poolCache.get(address);
    if (cached) pools.set(address, cached);
    else missing.push(address);
  }

  await mapLimit(chunk(missing, BATCH_SIZE), CONCURRENCY, async (batch) => {
    try {
      const body = await cgFetch<{ data: RawPool[] }>(
        `/onchain/networks/${NETWORK}/pools/multi/${batch.join(",")}?include_composition=true`,
      );
      for (const raw of body.data ?? []) {
        const pool = parsePool(raw);
        poolCache.set(pool.address, pool);
        pools.set(pool.address, pool);
      }
    } catch {
      failed.push(...batch);
    }
  });

  return { pools, failed };
}

/** USD prices from /simple/price, keyed by CoinGecko coin id. For majors only. */
export async function getSimplePrices(coinIds: string[]): Promise<Map<string, number>> {
  const prices = new Map<string, number>();
  const missing: string[] = [];
  for (const id of new Set(coinIds)) {
    const cached = simplePriceCache.get(id);
    if (cached === undefined) missing.push(id);
    else if (cached !== null) prices.set(id, cached);
  }
  if (missing.length > 0) {
    const body = await cgFetch<Record<string, { usd?: number }>>(
      `/simple/price?ids=${missing.map(encodeURIComponent).join(",")}&vs_currencies=usd`,
    );
    for (const id of missing) {
      const usd = body[id]?.usd;
      const price = typeof usd === "number" && Number.isFinite(usd) ? usd : null;
      simplePriceCache.set(id, price);
      if (price !== null) prices.set(id, price);
    }
  }
  return prices;
}

// ---- parsing ------------------------------------------------------------------

function parsePool(raw: RawPool): Pool {
  const a = raw.attributes;
  return {
    address: a.address,
    name: a.name,
    dex: raw.relationships.dex?.data?.id ?? "unknown",
    baseMint: mintFromId(raw.relationships.base_token?.data?.id),
    quoteMint: mintFromId(raw.relationships.quote_token?.data?.id),
    baseTokenPriceUsd: num(a.base_token_price_usd),
    quoteTokenPriceUsd: num(a.quote_token_price_usd),
    reserveUsd: num(a.reserve_in_usd),
    baseLiquidityUsd: num(a.base_token_liquidity_usd),
    quoteLiquidityUsd: num(a.quote_token_liquidity_usd),
    volume24hUsd: num(a.volume_usd?.h24),
  };
}

function parseToken(raw: RawToken, pools: Map<string, Pool>): TokenMarket {
  const a = raw.attributes;
  const topPoolId = raw.relationships?.top_pools?.data?.[0]?.id;
  return {
    mint: a.address,
    name: a.name ?? null,
    symbol: a.symbol ?? null,
    decimals: a.decimals ?? null,
    imageUrl: a.image_url ?? null,
    coingeckoId: a.coingecko_coin_id ?? null,
    priceUsd: num(a.price_usd),
    totalReserveUsd: num(a.total_reserve_in_usd),
    volume24hUsd: num(a.volume_usd?.h24),
    topPool: (topPoolId && pools.get(topPoolId)) || null,
  };
}

/** "solana_<mint>" → "<mint>" */
function mintFromId(id: string | undefined): string {
  if (!id) return "";
  return id.startsWith(`${NETWORK}_`) ? id.slice(NETWORK.length + 1) : id;
}

function num(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

// ---- helpers ------------------------------------------------------------------

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

async function mapLimit<T>(
  items: T[],
  limit: number,
  fn: (item: T) => Promise<void>,
): Promise<void> {
  let next = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) await fn(items[next++]);
  });
  await Promise.all(workers);
}
