import type { Pool } from "@/lib/coingecko/onchain";
import { EXIT_ASSETS } from "@/lib/solana/mints";

export type ExitPool = {
  address: string;
  dex: string;
  /** Mint of the SOL / USDC / USDT side. */
  exitMint: string;
  /** USD value of that side: what a seller can actually withdraw. */
  exitLiquidityUsd: number;
};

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

    let exitMint: string;
    let exitLiquidityUsd: number | null;
    if (pool.baseMint === mint) {
      exitMint = pool.quoteMint;
      exitLiquidityUsd = pool.quoteLiquidityUsd;
    } else if (pool.quoteMint === mint) {
      exitMint = pool.baseMint;
      exitLiquidityUsd = pool.baseLiquidityUsd;
    } else {
      continue;
    }

    if (exitMint === mint || !EXIT_ASSETS.has(exitMint)) continue;
    if (exitLiquidityUsd === null || !Number.isFinite(exitLiquidityUsd) || exitLiquidityUsd <= 0) {
      continue;
    }
    out.push({ address: pool.address, dex: pool.dex, exitMint, exitLiquidityUsd });
  }

  return out.sort((a, b) => b.exitLiquidityUsd - a.exitLiquidityUsd);
}
