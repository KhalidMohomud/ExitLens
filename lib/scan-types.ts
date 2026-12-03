// Shape of POST /api/scan responses. Shared by the server and the browser.
import type { ExitScore } from "@/lib/exit/model";

export type { ExitScore };

export type TokenRow = {
  mint: string;
  symbol: string | null;
  name: string | null;
  imageUrl: string | null;
  program: "native" | "spl-token" | "token-2022";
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
  /** Holdings over the per-scan limit, not looked up at all. */
  notScannedCount: number;
  nftsIgnored: number;
  generatedAt: string;
};
