// What the share card says, worked out from a scan. Pure: the PNG route renders
// it, the tests pin it down.
import { formatUsd, formatUsdCompact, shortAddress } from "@/lib/format";
import type { ExitScore, ScanResult } from "@/lib/scan-types";
import { roundLossPct, summarize, verdictFor } from "@/lib/summary";

export type CardHeadline =
  /** "You lose ~33% getting out." with the figure coloured by tone. */
  | { kind: "figure"; lead: string; figure: string; tail: string; tone: "good" | "warn" | "bad" }
  | { kind: "plain"; text: string };

export type CardBucket = { score: ExitScore; count: number; paper: string };

export type ShareCard = {
  wallet: string;
  /** "Dec 3, 2026 · 10:04 UTC": prices move, so the card says when. */
  when: string;
  headline: CardHeadline;
  paper: string;
  real: string;
  /** Strike the paper value only when it is actually misleading. */
  strikePaper: boolean;
  /** 0..1 share of paper value that survives the exit; null when nothing is priced. */
  realShare: number | null;
  /** "67% you can get out" */
  shareLabel: string;
  /** "$72,849 lost to thin pools", or null when nothing is lost. */
  lostLabel: string | null;
  buckets: CardBucket[];
  /** The token that loses the most dollars getting out, if any loses much. */
  trap: { symbol: string; paper: string; exit: string } | null;
};

export function shareCard(result: ScanResult): ShareCard {
  const { realShare, byScore, biggestTrap, verdict } = summarize(result);
  const hasValue = result.paperValueUsd > 0;
  const lostUsd = Math.max(0, result.paperValueUsd - result.realExitValueUsd);

  return {
    wallet: shortAddress(result.address),
    when: formatWhen(result.generatedAt),
    headline: headlineFor(result.paperValueUsd, result.lossPct, verdict.tone),
    paper: formatUsd(result.paperValueUsd),
    real: `${hasValue ? "~" : ""}${formatUsd(result.realExitValueUsd)}`,
    strikePaper: verdict.tone !== "good",
    realShare: hasValue ? realShare : null,
    shareLabel: `${Math.round(realShare * 100)}% you can get out`,
    lostLabel: lostUsd >= 0.01 ? `${formatUsd(lostUsd)} lost to thin pools` : null,
    buckets: (["EASY", "HARD", "TRAPPED"] as const).map((score) => ({
      score,
      count: byScore[score].count,
      paper: byScore[score].count === 0 ? "—" : formatUsdCompact(byScore[score].paperUsd),
    })),
    trap: biggestTrap && {
      symbol: clip(biggestTrap.symbol ?? shortAddress(biggestTrap.mint), 14),
      paper: formatUsd(biggestTrap.paperUsd),
      exit: `~${formatUsd(biggestTrap.exitUsd)}`,
    },
  };
}

/**
 * The page says "You could sell almost all of it at paper value." The card has
 * one line for the headline, so a good wallet gets the mirror of the loss line.
 */
export function headlineFor(
  paperValueUsd: number,
  lossPct: number,
  tone: "good" | "warn" | "bad",
): CardHeadline {
  if (paperValueUsd <= 0) return { kind: "plain", text: "Nothing here we could price." };
  if (tone === "good") {
    return { kind: "figure", lead: "You keep", figure: `~${keepPct(lossPct)}`, tail: "getting out.", tone };
  }
  return { kind: "figure", lead: "You lose", figure: `~${roundLossPct(lossPct)}`, tail: "getting out.", tone };
}

/** Share kept, rounded down so the card never overstates it: 0.0037 lost → "99.6%". */
export function keepPct(lossPct: number): string {
  const keep = 1 - Math.min(1, Math.max(0, Number.isFinite(lossPct) ? lossPct : 1));
  if (keep >= 0.9995) return "100%";
  return `${(Math.floor(keep * 1000) / 10).toFixed(1)}%`;
}

function formatWhen(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const date = d.toLocaleDateString("en-US", { dateStyle: "medium", timeZone: "UTC" });
  const time = d.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "UTC",
  });
  return `${date} · ${time} UTC`;
}

/**
 * Text for "Post on X". Third person: the wallet scanned is often not the
 * poster's own.
 */
export function shareText(result: Pick<ScanResult, "paperValueUsd" | "realExitValueUsd" | "lossPct">): string {
  if (result.paperValueUsd <= 0) {
    return "What is a Solana wallet really worth? Paper value vs real exit value, checked with ExitLens";
  }
  const paper = formatUsd(result.paperValueUsd);
  const real = formatUsd(result.realExitValueUsd);
  if (verdictFor(result).tone === "good") {
    return `A Solana wallet worth ${paper} on paper would get ~${real} selling everything right now. Clean exit. Checked with ExitLens`;
  }
  return `A Solana wallet worth ${paper} on paper would get ~${real} selling everything right now: ~${roundLossPct(result.lossPct)} lost to thin pools. Checked with ExitLens`;
}

/** Token symbols are free text: keep a long one from pushing the card apart. */
function clip(s: string, max: number): string {
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

/** exitlens-5tzF-uAi9.png */
export function cardFilename(address: string): string {
  return `exitlens-${address.slice(0, 4)}-${address.slice(-4)}.png`;
}
