/**
 * ExitLens exit model: what selling a token right now would roughly return.
 *
 * PURE: no network, no env, no clock. Same input, same output.
 *
 * ── The model ────────────────────────────────────────────────────────────────
 * Each pool that pairs the token against SOL, USDC or USDT holds some USD value
 * of that exit asset (CoinGecko's pool composition gives it directly). That is
 * the money a seller can actually take out of the pool. Call the sum across
 * pools Y. Treat the pools as one constant-product pool (x · y = k) priced at
 * the spot price p:
 *
 *     y = Y               USD you can withdraw (the exit-asset side)
 *     x = Y / p           matching token side, so the pool's price is p
 *     dx = amount sold    paper = dx · p
 *
 *     gross = y · dx / (x + dx)  =  Y · paper / (Y + paper)
 *     net   = gross · (1 − fee)
 *     slippage = (paper − net) / paper
 *
 * Why the sum of pools: for constant-product pools at the same price, splitting
 * the sale in proportion to each pool's depth is the best split, and it returns
 * exactly what one pool holding the sum would. A router (e.g. Jupiter) does
 * something close to this.
 *
 * Why only the exit-asset side: reserve_in_usd counts both sides, and the
 * token side is valued at the token's own (possibly manipulated) price. Real
 * example: a "MONERO / SOL" pool reported $2.1B of reserve but held only
 * ~$149K of SOL. Only the SOL is money you can get out.
 *
 * ── Limits (say these plainly in the UI and README) ─────────────────────────
 * - Concentrated-liquidity pools (Orca Whirlpools, Raydium CLMM, Meteora DLMM)
 *   do not follow x · y = k. Small sales usually get a better price than this
 *   model says, very large sales can get a worse one.
 * - One flat 0.3% fee. Real fees range from 0.01% to several percent.
 * - Pools paired against anything other than SOL, USDC or USDT are ignored, so
 *   tokens that trade mainly against other tokens look less liquid than they are.
 * - It is an estimate from a snapshot, not a quote.
 */

export type ExitScore = "EASY" | "HARD" | "TRAPPED";

/** Flat swap fee applied to every sale. */
export const SWAP_FEE = 0.003;
/**
 * Below this much exit-asset liquidity (all pools together) a token is TRAPPED.
 * Matches "reserve_in_usd < $1,000", which counted both sides of the pool.
 */
export const MIN_EXIT_LIQUIDITY_USD = 500;
/** Slippage strictly below this is EASY. */
export const EASY_MAX_SLIPPAGE = 0.02;
/** Slippage above this is TRAPPED; from EASY_MAX up to and including this, HARD. */
export const HARD_MAX_SLIPPAGE = 0.15;

export type ExitInput = {
  /** Tokens to sell, decimals applied. */
  amount: number;
  /** Spot price in USD, or null if unknown. */
  priceUsd: number | null;
  /** For each usable pool: USD value of its SOL / USDC / USDT side. */
  exitLiquidityUsd: number[];
  /** SOL, USDC, USDT: always EASY at spot price, the model is skipped. */
  isMajor?: boolean;
  /**
   * Part of `amount` held in frozen token accounts. It cannot be transferred,
   * so it is counted at paper value but exits at $0.
   */
  frozenAmount?: number;
};

export type ExitEstimate =
  | {
      status: "estimated";
      paperUsd: number;
      exitUsd: number;
      /** 0..1: share of paper value lost to price impact and fee. */
      slippagePct: number;
      score: ExitScore;
      /** Plain-language reason for the score. */
      reason: string;
      /** Y: total exit-asset liquidity the estimate used. */
      exitLiquidityUsd: number;
    }
  | {
      /** Not counted in totals: we cannot value it. */
      status: "unknown";
      reason: string;
    };

export function estimateExit(input: ExitInput): ExitEstimate {
  const { amount, priceUsd } = input;

  if (!Number.isFinite(amount) || amount < 0) {
    return { status: "unknown", reason: "invalid balance" };
  }
  if (priceUsd === null || !Number.isFinite(priceUsd) || priceUsd <= 0) {
    return { status: "unknown", reason: "no price data" };
  }

  const paperUsd = amount * priceUsd;
  const liquidity = input.exitLiquidityUsd
    .filter((usd) => Number.isFinite(usd) && usd > 0)
    .reduce((sum, usd) => sum + usd, 0);

  const frozen = Math.min(Math.max(input.frozenAmount ?? 0, 0), amount) || 0;
  const sellablePaperUsd = (amount - frozen) * priceUsd;
  const partlyFrozen = frozen > 0;

  if (amount > 0 && frozen === amount) {
    return estimated(paperUsd, 0, "TRAPPED", "token account is frozen", liquidity);
  }
  if (input.isMajor) {
    const slippage = paperUsd === 0 ? 0 : (paperUsd - sellablePaperUsd) / paperUsd;
    return estimated(
      paperUsd,
      sellablePaperUsd,
      scoreForSlippage(slippage),
      partlyFrozen ? "part of this balance is frozen" : "major asset, priced at spot",
      liquidity,
    );
  }

  const exitUsd = sellInto(liquidity, sellablePaperUsd);
  const slippage = paperUsd === 0 ? 0 : (paperUsd - exitUsd) / paperUsd;

  if (liquidity === 0) {
    return estimated(paperUsd, exitUsd, "TRAPPED", "no SOL, USDC or USDT pool", liquidity);
  }
  if (liquidity < MIN_EXIT_LIQUIDITY_USD) {
    return estimated(paperUsd, exitUsd, "TRAPPED", "pools are too small to sell into", liquidity);
  }
  const score = scoreForSlippage(slippage);
  const reason = partlyFrozen
    ? "part of this balance is frozen"
    : score === "EASY"
      ? "deep enough to sell at close to spot"
      : score === "HARD"
        ? "selling moves the price against you"
        : "selling would crash the price";
  return estimated(paperUsd, exitUsd, score, reason, liquidity);
}

/** EASY below 2%, HARD from 2% to 15% inclusive, TRAPPED above 15%. */
export function scoreForSlippage(slippage: number): ExitScore {
  if (slippage < EASY_MAX_SLIPPAGE) return "EASY";
  if (slippage <= HARD_MAX_SLIPPAGE) return "HARD";
  return "TRAPPED";
}

/**
 * USD received for selling `paperUsd` worth of a token into constant-product
 * liquidity whose exit side holds `liquidityUsd`, after the fee.
 * Never more than the liquidity itself.
 */
export function sellInto(liquidityUsd: number, paperUsd: number): number {
  if (liquidityUsd <= 0 || paperUsd <= 0) return 0;
  const gross = (liquidityUsd * paperUsd) / (liquidityUsd + paperUsd);
  return gross * (1 - SWAP_FEE);
}

function estimated(
  paperUsd: number,
  exitUsd: number,
  score: ExitScore,
  reason: string,
  exitLiquidityUsd: number,
): ExitEstimate {
  const slippagePct = paperUsd === 0 ? 0 : (paperUsd - exitUsd) / paperUsd;
  return { status: "estimated", paperUsd, exitUsd, slippagePct, score, reason, exitLiquidityUsd };
}
