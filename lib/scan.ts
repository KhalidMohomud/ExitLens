import "server-only";
import { mapLimit } from "@/lib/async";
import {
  getPools,
  getSimplePrices,
  getTokens,
  listTokenPools,
  type Pool,
} from "@/lib/coingecko/onchain";
import { estimateExit, type ExitScore } from "@/lib/exit/model";
import { exitPoolsFor, pairsWithExitAsset } from "@/lib/exit/pools";
import { getWalletBalances, type Holding } from "@/lib/solana/balances";
import { MAJOR_COIN_IDS, WSOL_MINT } from "@/lib/solana/mints";

/** Tokens priced per scan. Exchange wallets hold thousands of spam tokens. */
export const MAX_MINTS_PER_SCAN = 600;
/** The most valuable tokens get every pool looked at, not just the top one. */
const DEEP_POOL_TOKENS = 25;
const DEEP_POOL_MIN_PAPER_USD = 1;
const POOL_LIST_CONCURRENCY = 4;

export type TokenRow = {
  mint: string;
  symbol: string | null;
  name: string | null;
  imageUrl: string | null;
  program: Holding["program"];
  balance: number;
  priceUsd: number;
  paperUsd: number;
  exitUsd: number;
  /** 0..1 */
  slippagePct: number;
  score: ExitScore;
  /** Plain-language reason for the score. */
  reason: string;
  /** SOL/USDC/USDT the estimate could sell into, all pools together. */
  exitLiquidityUsd: number;
  /** Deepest usable pool: its reserve_in_usd (both sides) and DEX. */
  poolReserveUsd: number | null;
  dex: string | null;
  poolsUsed: number;
  /** Tokens in frozen accounts: counted at paper value, exit at $0. */
  frozenBalance: number;
};

/** Held but not valued: shown as "unknown, not counted", never as $0. */
export type SkippedToken = {
  mint: string;
  symbol: string | null;
  balance: number;
  reason: string;
};

export type ScanResult = {
  address: string;
  paperValueUsd: number;
  realExitValueUsd: number;
  /** 0..1: share of paper value lost getting out. */
  lossPct: number;
  /** Sorted by paper value, largest first. */
  tokens: TokenRow[];
  skipped: SkippedToken[];
  /** Holdings over MAX_MINTS_PER_SCAN, not looked up at all. */
  notScannedCount: number;
  nftsIgnored: number;
  generatedAt: string;
};

const isMajor = (mint: string) => Object.hasOwn(MAJOR_COIN_IDS, mint);

/** Read-only scan: balances (Solana RPC) → prices and pools (CoinGecko) → exit model. */
export async function scanWallet(address: string): Promise<ScanResult> {
  const wallet = await getWalletBalances(address);

  // Majors first, then everything else up to the cap.
  const majors = wallet.holdings.filter((h) => isMajor(h.mint));
  const others = wallet.holdings.filter((h) => !isMajor(h.mint));
  const scanned = [...majors, ...others.slice(0, MAX_MINTS_PER_SCAN - majors.length)];

  // 1. Prices, metadata and each token's top pool (30 mints per call).
  //    Majors are priced from /simple/price; onchain price is the fallback.
  const [{ tokens, failed }, majorPrices] = await Promise.all([
    getTokens(scanned.map((h) => h.mint)),
    getSimplePrices(majors.map((h) => MAJOR_COIN_IDS[h.mint])).catch(
      () => new Map<string, number>(),
    ),
  ]);
  const failedLookups = new Set(failed);
  const priceOf = (mint: string): number | null =>
    (isMajor(mint) ? majorPrices.get(MAJOR_COIN_IDS[mint]) : undefined) ??
    tokens.get(mint)?.priceUsd ??
    null;

  const poolsByMint = new Map<string, Pool[]>();
  for (const h of scanned) {
    const top = tokens.get(h.mint)?.topPool;
    poolsByMint.set(h.mint, top ? [top] : []);
  }

  // 2. For the most valuable tokens, list all their pools, then fetch
  //    composition for the ones paired with SOL / USDC / USDT (30 per call).
  //    If any of this fails, the token keeps its top pool: a lower estimate,
  //    never a made-up one.
  const deepMints = scanned
    .filter((h) => !isMajor(h.mint) && h.frozenBalance < h.balance)
    .map((h) => ({ mint: h.mint, paper: h.balance * (priceOf(h.mint) ?? 0) }))
    .filter((t) => t.paper >= DEEP_POOL_MIN_PAPER_USD)
    .sort((a, b) => b.paper - a.paper)
    .slice(0, DEEP_POOL_TOKENS)
    .map((t) => t.mint);

  const listed = new Map<string, Pool[]>();
  await mapLimit(deepMints, POOL_LIST_CONCURRENCY, async (mint) => {
    try {
      listed.set(mint, await listTokenPools(mint));
    } catch {
      // keep the top pool only
    }
  });

  const wanted = new Set<string>();
  for (const [mint, pools] of listed) {
    for (const pool of pools) if (pairsWithExitAsset(mint, pool)) wanted.add(pool.address);
  }
  const { pools: withComposition } = await getPools([...wanted]);
  for (const [mint, pools] of listed) {
    const extra = pools.flatMap((p) => withComposition.get(p.address) ?? []);
    poolsByMint.set(mint, [...(poolsByMint.get(mint) ?? []), ...extra]);
  }

  // 3. Run the exit model on every holding.
  const tokensOut: TokenRow[] = [];
  const skipped: SkippedToken[] = [];

  for (const h of scanned) {
    const market = tokens.get(h.mint);
    const symbol = h.mint === WSOL_MINT ? "SOL" : (market?.symbol ?? null);
    const priceUsd = priceOf(h.mint);

    if (priceUsd === null && failedLookups.has(h.mint)) {
      skipped.push({ mint: h.mint, symbol, balance: h.balance, reason: "price lookup failed" });
      continue;
    }

    const exitPools = exitPoolsFor(h.mint, poolsByMint.get(h.mint) ?? []);
    const estimate = estimateExit({
      amount: h.balance,
      priceUsd,
      exitLiquidityUsd: exitPools.map((p) => p.exitLiquidityUsd),
      isMajor: isMajor(h.mint),
      frozenAmount: h.frozenBalance,
    });

    if (estimate.status === "unknown") {
      skipped.push({ mint: h.mint, symbol, balance: h.balance, reason: estimate.reason });
      continue;
    }

    const deepest = exitPools[0];
    tokensOut.push({
      mint: h.mint,
      symbol,
      name: h.mint === WSOL_MINT ? "Solana" : (market?.name ?? null),
      imageUrl: market?.imageUrl ?? null,
      program: h.program,
      balance: h.balance,
      priceUsd: priceUsd as number,
      paperUsd: estimate.paperUsd,
      exitUsd: estimate.exitUsd,
      slippagePct: estimate.slippagePct,
      score: estimate.score,
      reason: estimate.reason,
      exitLiquidityUsd: estimate.exitLiquidityUsd,
      poolReserveUsd: deepest?.reserveUsd ?? null,
      dex: deepest?.dex ?? null,
      poolsUsed: exitPools.length,
      frozenBalance: h.frozenBalance,
    });
  }

  tokensOut.sort((a, b) => b.paperUsd - a.paperUsd);
  const paperValueUsd = sum(tokensOut.map((t) => t.paperUsd));
  const realExitValueUsd = sum(tokensOut.map((t) => t.exitUsd));

  return {
    address,
    paperValueUsd,
    realExitValueUsd,
    lossPct: paperValueUsd > 0 ? (paperValueUsd - realExitValueUsd) / paperValueUsd : 0,
    tokens: tokensOut,
    skipped,
    notScannedCount: wallet.holdings.length - scanned.length,
    nftsIgnored: wallet.nftsIgnored,
    generatedAt: new Date().toISOString(),
  };
}

function sum(values: number[]): number {
  return values.reduce((total, v) => total + v, 0);
}
