import { describe, expect, it } from "vitest";
import type { ScanResult, TokenRow } from "@/lib/scan-types";
import { cardFilename, headlineFor, keepPct, shareCard, shareText } from "./share-card";

const ADDRESS = "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9";

function token(p: Pick<TokenRow, "mint" | "paperUsd" | "exitUsd" | "score">): TokenRow {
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
    address: ADDRESS,
    paperValueUsd: paper,
    realExitValueUsd: real,
    lossPct: paper > 0 ? (paper - real) / paper : 0,
    tokens,
    skipped: [],
    notScannedCount: 0,
    nftsIgnored: 0,
    generatedAt: "2026-12-03T10:04:59Z",
  };
}

describe("shareCard", () => {
  const card = shareCard(
    scan([
      token({ mint: "usdc", paperUsd: 112_549, exitUsd: 112_549, score: "EASY" }),
      token({ mint: "spcx", paperUsd: 73_438, exitUsd: 0.03, score: "TRAPPED" }),
      token({ mint: "zec", paperUsd: 2_000, exitUsd: 1_900, score: "HARD" }),
    ]),
  );

  it("leads with the loss, coloured as bad", () => {
    expect(card.headline).toEqual({
      kind: "figure",
      lead: "You lose",
      figure: "~39%",
      tail: "getting out.",
      tone: "bad",
    });
    expect(card.strikePaper).toBe(true);
  });

  it("shows paper vs real, the bar and what is lost", () => {
    expect(card.paper).toBe("$187,987");
    expect(card.real).toBe("~$114,449");
    expect(card.realShare).toBeCloseTo(0.6088, 3);
    expect(card.shareLabel).toBe("61% you can get out");
    expect(card.lostLabel).toBe("$73,537.97 lost to thin pools");
  });

  it("buckets by exit score and names the biggest trap", () => {
    expect(card.buckets).toEqual([
      { score: "EASY", count: 1, paper: "$112.55K" },
      { score: "HARD", count: 1, paper: "$2K" },
      { score: "TRAPPED", count: 1, paper: "$73.44K" },
    ]);
    expect(card.trap).toEqual({ symbol: "SPCX", paper: "$73,438.00", exit: "~$0.03" });
  });

  it("dates the card in UTC and shortens the wallet", () => {
    expect(card.when).toBe("Dec 3, 2026 · 10:04 UTC");
    expect(card.wallet).toBe("5tzF…uAi9");
  });

  it("does not strike the paper value of an easy wallet", () => {
    const easy = shareCard(scan([token({ mint: "sol", paperUsd: 500, exitUsd: 498.5, score: "EASY" })]));
    expect(easy.headline).toMatchObject({ lead: "You keep", figure: "~99.7%", tone: "good" });
    expect(easy.strikePaper).toBe(false);
    expect(easy.trap).toBeNull();
    expect(easy.buckets[2]).toEqual({ score: "TRAPPED", count: 0, paper: "—" });
  });

  it("handles a wallet with nothing priced", () => {
    const empty = shareCard(scan([]));
    expect(empty.headline).toEqual({ kind: "plain", text: "Nothing here we could price." });
    expect(empty.real).toBe("$0.00");
    expect(empty.realShare).toBeNull();
    expect(empty.lostLabel).toBeNull();
  });
});

describe("headlineFor", () => {
  it("colours a middling loss as a warning", () => {
    expect(headlineFor(1_000, 0.051, "warn")).toMatchObject({ figure: "~5.1%", tone: "warn" });
  });
});

describe("keepPct", () => {
  it.each([
    [0, "100%"],
    [0.0004, "100%"],
    [0.0037, "99.6%"],
    [0.0199, "98.0%"],
    [Number.NaN, "0.0%"],
  ])("keepPct(%s) = %s", (loss, out) => expect(keepPct(loss)).toBe(out));
});

describe("shareText", () => {
  it("states the loss in the third person", () => {
    expect(shareText({ paperValueUsd: 220_016, realExitValueUsd: 146_576, lossPct: 0.3338 })).toBe(
      "A Solana wallet worth $220,016 on paper would get ~$146,576 selling everything right now: ~33% lost to thin pools. Checked with ExitLens",
    );
  });

  it("calls a near-free exit clean", () => {
    expect(shareText({ paperValueUsd: 500, realExitValueUsd: 499, lossPct: 0.002 })).toContain("Clean exit.");
  });

  it("does not quote $0 for an empty wallet", () => {
    expect(shareText({ paperValueUsd: 0, realExitValueUsd: 0, lossPct: 0 })).not.toContain("$");
  });
});

describe("cardFilename", () => {
  it("names the download after the wallet", () => {
    expect(cardFilename(ADDRESS)).toBe("exitlens-5tzF-uAi9.png");
  });
});
