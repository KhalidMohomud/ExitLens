import { describe, expect, it } from "vitest";
import type { ScanResult, TokenRow } from "@/lib/scan-types";
import { roundLossPct, summarize, verdictFor } from "./summary";

function token(p: Partial<TokenRow> & Pick<TokenRow, "mint" | "paperUsd" | "exitUsd" | "score">): TokenRow {
  return {
    symbol: p.mint.toUpperCase(),
    name: null,
    imageUrl: null,
    program: "spl-token",
    balance: 1,
    priceUsd: p.paperUsd,
    slippagePct: p.paperUsd > 0 ? (p.paperUsd - p.exitUsd) / p.paperUsd : 0,
    reason: "",
    exitLiquidityUsd: 0,
    poolReserveUsd: null,
    dex: null,
    poolsUsed: 0,
    frozenBalance: 0,
    ...p,
  };
}

function scan(tokens: TokenRow[]): ScanResult {
  const paper = tokens.reduce((s, t) => s + t.paperUsd, 0);
  const real = tokens.reduce((s, t) => s + t.exitUsd, 0);
  return {
    address: "x",
    paperValueUsd: paper,
    realExitValueUsd: real,
    lossPct: paper > 0 ? (paper - real) / paper : 0,
    tokens,
    skipped: [],
    notScannedCount: 0,
    nftsIgnored: 0,
    generatedAt: "2026-12-03T00:00:00Z",
  };
}

describe("summarize", () => {
  const result = scan([
    token({ mint: "usdc", paperUsd: 112_549, exitUsd: 112_549, score: "EASY" }),
    token({ mint: "spcx", paperUsd: 73_438, exitUsd: 0.03, score: "TRAPPED" }),
    token({ mint: "zec", paperUsd: 2_000, exitUsd: 1_900, score: "HARD" }),
    token({ mint: "dust", paperUsd: 0.5, exitUsd: 0, score: "TRAPPED" }),
  ]);
  const s = summarize(result);

  it("buckets tokens by score with paper and exit totals", () => {
    expect(s.byScore.EASY).toEqual({ count: 1, paperUsd: 112_549, exitUsd: 112_549 });
    expect(s.byScore.HARD.count).toBe(1);
    expect(s.byScore.TRAPPED.count).toBe(2);
    expect(s.byScore.TRAPPED.paperUsd).toBeCloseTo(73_438.5, 6);
  });

  it("picks the token that loses the most dollars", () => {
    expect(s.biggestTrap?.mint).toBe("spcx");
  });

  it("gives the share of paper value that survives", () => {
    expect(s.realShare).toBeCloseTo(result.realExitValueUsd / result.paperValueUsd, 9);
  });

  it("has no biggest trap when everything exits easily", () => {
    const easy = summarize(scan([token({ mint: "a", paperUsd: 100, exitUsd: 99.7, score: "EASY" })]));
    expect(easy.biggestTrap).toBeNull();
  });

  it("handles an empty wallet", () => {
    const empty = summarize(scan([]));
    expect(empty.realShare).toBe(1);
    expect(empty.verdict.text).toBe("Nothing here we could price.");
  });
});

describe("verdictFor", () => {
  it.each([
    [0.0002, "good", "You could sell almost all of it at paper value."],
    [0.051, "warn", "You lose ~5.1% getting out."],
    [0.15, "warn", "You lose ~15% getting out."],
    [0.3337, "bad", "You lose ~33% getting out."],
    [0.9224, "bad", "You lose ~92% getting out."],
  ] as const)("loss %s → %s", (lossPct, tone, text) => {
    expect(verdictFor({ paperValueUsd: 100, lossPct })).toEqual({ tone, text });
  });

  it("rounds loss for the headline", () => {
    expect(roundLossPct(0.0049)).toBe("0.5%");
    expect(roundLossPct(1.2)).toBe("100%");
  });
});
