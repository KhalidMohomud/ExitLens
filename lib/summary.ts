// Summary of a scan for the headline. Pure, safe in the browser.
import type { ExitScore, ScanResult, TokenRow } from "@/lib/scan-types";

export type ScoreBucket = { count: number; paperUsd: number; exitUsd: number };

export type Verdict = {
  tone: "good" | "warn" | "bad";
  /** e.g. "You lose ~33% getting out." */
  text: string;
};

export type ScanSummary = {
  byScore: Record<ExitScore, ScoreBucket>;
  /** 0..1 share of paper value that survives the exit. */
  realShare: number;
  verdict: Verdict;
  /** The token that loses the most dollars getting out, if any loses much. */
  biggestTrap: TokenRow | null;
};

/** Losses below this many dollars are not worth calling out. */
const MIN_TRAP_LOSS_USD = 1;

export function summarize(result: ScanResult): ScanSummary {
  const byScore: Record<ExitScore, ScoreBucket> = {
    EASY: { count: 0, paperUsd: 0, exitUsd: 0 },
    HARD: { count: 0, paperUsd: 0, exitUsd: 0 },
    TRAPPED: { count: 0, paperUsd: 0, exitUsd: 0 },
  };
  let biggestTrap: TokenRow | null = null;

  for (const t of result.tokens) {
    const bucket = byScore[t.score];
    bucket.count++;
    bucket.paperUsd += t.paperUsd;
    bucket.exitUsd += t.exitUsd;

    const loss = t.paperUsd - t.exitUsd;
    if (t.score !== "EASY" && loss >= MIN_TRAP_LOSS_USD) {
      if (!biggestTrap || loss > biggestTrap.paperUsd - biggestTrap.exitUsd) biggestTrap = t;
    }
  }

  const realShare =
    result.paperValueUsd > 0 ? clamp01(result.realExitValueUsd / result.paperValueUsd) : 1;

  return { byScore, realShare, verdict: verdictFor(result), biggestTrap };
}

export function verdictFor(result: Pick<ScanResult, "paperValueUsd" | "lossPct">): Verdict {
  if (result.paperValueUsd <= 0) {
    return { tone: "good", text: "Nothing here we could price." };
  }
  if (result.lossPct < 0.02) {
    return { tone: "good", text: "You could sell almost all of it at paper value." };
  }
  return {
    tone: result.lossPct > 0.15 ? "bad" : "warn",
    text: `You lose ~${roundLossPct(result.lossPct)} getting out.`,
  };
}

/** 0.3337 → "33%", 0.0512 → "5.1%" */
export function roundLossPct(fraction: number): string {
  const p = clamp01(fraction) * 100;
  return p >= 10 ? `${Math.round(p)}%` : `${p.toFixed(1)}%`;
}

function clamp01(n: number): number {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}
