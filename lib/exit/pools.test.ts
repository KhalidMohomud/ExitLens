import { describe, expect, it } from "vitest";
import type { Pool } from "@/lib/coingecko/onchain";
import { USDC_MINT, USDT_MINT, WSOL_MINT } from "@/lib/solana/mints";
import { estimateExit } from "./model";
import { exitPoolsFor } from "./pools";

const TOKEN = "TokenMint1111111111111111111111111111111111";
const OTHER = "OtherMemecoin111111111111111111111111111111";

function pool(p: Partial<Pool> & Pick<Pool, "address" | "baseMint" | "quoteMint">): Pool {
  return {
    name: "test",
    dex: "raydium",
    baseTokenPriceUsd: null,
    quoteTokenPriceUsd: null,
    reserveUsd: null,
    baseLiquidityUsd: null,
    quoteLiquidityUsd: null,
    volume24hUsd: null,
    ...p,
  };
}

describe("exitPoolsFor", () => {
  it("uses the exit-asset side, not reserve_in_usd (real MONERO / SOL numbers)", () => {
    const monero = pool({
      address: "p1",
      baseMint: TOKEN,
      quoteMint: WSOL_MINT,
      reserveUsd: 2_141_348_250,
      baseLiquidityUsd: 2_141_198_841,
      quoteLiquidityUsd: 149_409,
    });
    const [exit] = exitPoolsFor(TOKEN, [monero]);
    expect(exit).toMatchObject({ exitMint: WSOL_MINT, exitLiquidityUsd: 149_409 });

    // Selling $10k: the brief's reserve/2 (~$1.07B) would call it EASY.
    const e = estimateExit({ amount: 10_000, priceUsd: 1, exitLiquidityUsd: [exit.exitLiquidityUsd] });
    expect(e.status === "estimated" && e.score).toBe("HARD");
    expect(e.status === "estimated" && e.exitUsd).toBeCloseTo(9344.56, 1);
  });

  it("handles the token on the quote side", () => {
    const p = pool({ address: "p1", baseMint: USDC_MINT, quoteMint: TOKEN, baseLiquidityUsd: 40_000, quoteLiquidityUsd: 90_000 });
    expect(exitPoolsFor(TOKEN, [p])).toEqual([
      { address: "p1", dex: "raydium", exitMint: USDC_MINT, exitLiquidityUsd: 40_000, reserveUsd: null },
    ]);
  });

  it("drops pools paired with a non-exit token, pools without the token, and pools without composition", () => {
    const pools = [
      pool({ address: "memepair", baseMint: TOKEN, quoteMint: OTHER, quoteLiquidityUsd: 1_000_000 }),
      pool({ address: "unrelated", baseMint: OTHER, quoteMint: WSOL_MINT, quoteLiquidityUsd: 1_000_000 }),
      pool({ address: "nocomp", baseMint: TOKEN, quoteMint: WSOL_MINT, reserveUsd: 500_000 }),
      pool({ address: "zero", baseMint: TOKEN, quoteMint: USDT_MINT, quoteLiquidityUsd: 0 }),
    ];
    expect(exitPoolsFor(TOKEN, pools)).toEqual([]);
  });

  it("counts a pool once and sorts by exit liquidity, largest first", () => {
    const a = pool({ address: "a", baseMint: TOKEN, quoteMint: WSOL_MINT, quoteLiquidityUsd: 10_000 });
    const b = pool({ address: "b", baseMint: TOKEN, quoteMint: USDC_MINT, quoteLiquidityUsd: 30_000 });
    const out = exitPoolsFor(TOKEN, [a, b, a]);
    expect(out.map((p) => p.address)).toEqual(["b", "a"]);
  });
});
