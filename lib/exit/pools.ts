import type { Pool } from "@/lib/coingecko/onchain";
import { EXIT_ASSETS } from "@/lib/solana/mints";

export type ExitPool = {
  address: string;
  dex: string;
  /** Mint of the SOL / USDC / USDT side. */
  exitMint: string;
  /** USD value of that side: what a seller can actually withdraw. */
  exitLiquidityUsd: number;
  /** Both sides, as CoinGecko reports it. For display only. */
  reserveUsd: number | null;
};

/** The mint on the other side of `pool` from `mint`, or null if `mint` is not in it. */
function otherSide(mint: string, pool: Pool): string | null {
  if (pool.baseMint === mint) return pool.quoteMint;
  if (pool.quoteMint === mint) return pool.baseMint;
  return null;
}

/** True if `pool` trades `mint` against SOL, USDC or USDT. */
export function pairsWithExitAsset(mint: string, pool: Pool): boolean {
  const other = otherSide(mint, pool);
  return other !== null && other !== mint && EXIT_ASSETS.has(other);
}

/**
 * From a token's pools, keep the ones a holder can sell into: the token on one
 * side, SOL / USDC / USDT on the other. Return the USD value of that other side.
 *
 * Pools without composition data are skipped rather than guessed from
 * reserve_in_usd / 2, which can be inflated (see lib/exit/model.ts).
 * Pure: no network.
 */
export function exitPoolsFor(mint: string, pools: Pool[]): ExitPool[] {
  const seen = new Set<string>();
  const out: ExitPool[] = [];

  for (const pool of pools) {
    if (seen.has(pool.address)) continue;
    seen.add(pool.address);
    if (!pairsWithExitAsset(mint, pool)) continue;

    const tokenIsBase = pool.baseMint === mint;
    const exitLiquidityUsd = tokenIsBase ? pool.quoteLiquidityUsd : pool.baseLiquidityUsd;
    if (exitLiquidityUsd === null || !Number.isFinite(exitLiquidityUsd) || exitLiquidityUsd <= 0) {
      continue;
    }
    out.push({
      address: pool.address,
      dex: pool.dex,
      exitMint: tokenIsBase ? pool.quoteMint : pool.baseMint,
      exitLiquidityUsd,
      reserveUsd: pool.reserveUsd,
    });
  }

  return out.sort((a, b) => b.exitLiquidityUsd - a.exitLiquidityUsd);
}
