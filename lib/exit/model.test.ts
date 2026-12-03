import { describe, expect, it } from "vitest";
import {
  estimateExit,
  MIN_EXIT_LIQUIDITY_USD,
  scoreForSlippage,
  sellInto,
  SWAP_FEE,
  type ExitEstimate,
} from "./model";

function est(e: ExitEstimate) {
  if (e.status !== "estimated") throw new Error(`expected an estimate, got: ${e.reason}`);
  return e;
}

describe("estimateExit: the constant-product math", () => {
  it("matches the brief's x*y=k formula when Y = reserve_in_usd / 2", () => {
    // Brief: usdSide = R/2, tokenSide = usdSide/price, gross = usdSide*dx/(tokenSide+dx)
    const reserve = 10_000;
    const price = 0.5;
    const dx = 6_000;
    const usdSide = reserve / 2;
    const tokenSide = usdSide / price;
    const briefNet = ((usdSide * dx) / (tokenSide + dx)) * (1 - SWAP_FEE);

    const e = est(estimateExit({ amount: dx, priceUsd: price, exitLiquidityUsd: [usdSide] }));
    expect(e.exitUsd).toBeCloseTo(briefNet, 9);
    expect(e.exitUsd).toBeCloseTo(1875 * 0.997, 9);
  });

  it("small sale into a deep pool is EASY and costs about the fee", () => {
    const e = est(estimateExit({ amount: 100, priceUsd: 1, exitLiquidityUsd: [1_000_000] }));
    expect(e.paperUsd).toBe(100);
    expect(e.exitUsd).toBeCloseTo(99.690031, 5);
    expect(e.slippagePct).toBeCloseTo(0.0031, 4);
    expect(e.score).toBe("EASY");
  });

  it("$5k into $100k of exit liquidity is HARD (~5% loss)", () => {
    const e = est(estimateExit({ amount: 5_000, priceUsd: 1, exitLiquidityUsd: [100_000] }));
    expect(e.exitUsd).toBeCloseTo(4747.619, 2);
    expect(e.slippagePct).toBeCloseTo(0.05048, 4);
    expect(e.score).toBe("HARD");
  });

  it("$3k into $5k of exit liquidity is TRAPPED (~38% loss)", () => {
    const e = est(estimateExit({ amount: 3_000, priceUsd: 1, exitLiquidityUsd: [5_000] }));
    expect(e.exitUsd).toBeCloseTo(1869.375, 6);
    expect(e.slippagePct).toBeCloseTo(0.376875, 6);
    expect(e.score).toBe("TRAPPED");
  });

  it("several pools behave like one pool holding their sum", () => {
    const split = est(estimateExit({ amount: 4_000, priceUsd: 2, exitLiquidityUsd: [30_000, 15_000, 5_000] }));
    const single = est(estimateExit({ amount: 4_000, priceUsd: 2, exitLiquidityUsd: [50_000] }));
    expect(split.exitUsd).toBeCloseTo(single.exitUsd, 9);
    expect(split.exitLiquidityUsd).toBe(50_000);
  });

  it("selling more never returns less in total, but always costs a larger share", () => {
    let lastExit = 0;
    let lastSlippage = 0;
    for (const amount of [1, 10, 100, 1_000, 10_000, 100_000, 1_000_000]) {
      const e = est(estimateExit({ amount, priceUsd: 1, exitLiquidityUsd: [20_000] }));
      expect(e.exitUsd).toBeGreaterThan(lastExit);
      expect(e.slippagePct).toBeGreaterThan(lastSlippage);
      lastExit = e.exitUsd;
      lastSlippage = e.slippagePct;
    }
  });
});

describe("estimateExit: edge cases", () => {
  it("zero balance: zero paper, zero exit, no NaN", () => {
    const e = est(estimateExit({ amount: 0, priceUsd: 2, exitLiquidityUsd: [10_000] }));
    expect(e.paperUsd).toBe(0);
    expect(e.exitUsd).toBe(0);
    expect(e.slippagePct).toBe(0);
    expect(e.score).toBe("EASY");
  });

  it.each([null, 0, -1, Number.NaN, Number.POSITIVE_INFINITY])(
    "missing or bad price (%s) is unknown, not $0",
    (priceUsd) => {
      const e = estimateExit({ amount: 100, priceUsd, exitLiquidityUsd: [10_000] });
      expect(e).toEqual({ status: "unknown", reason: "no price data" });
    },
  );

  it.each([-5, Number.NaN])("invalid balance (%s) is unknown", (amount) => {
    expect(estimateExit({ amount, priceUsd: 1, exitLiquidityUsd: [10_000] })).toEqual({
      status: "unknown",
      reason: "invalid balance",
    });
  });

  it("no SOL/USDC/USDT pool at all: TRAPPED, exit $0, still counted at paper value", () => {
    const e = est(estimateExit({ amount: 1_000, priceUsd: 0.01, exitLiquidityUsd: [] }));
    expect(e.paperUsd).toBe(10);
    expect(e.exitUsd).toBe(0);
    expect(e.slippagePct).toBe(1);
    expect(e.score).toBe("TRAPPED");
    expect(e.reason).toBe("no SOL, USDC or USDT pool");
  });

  it("tiny pool (under the minimum) is TRAPPED even for a small sale", () => {
    const e = est(estimateExit({ amount: 10, priceUsd: 1, exitLiquidityUsd: [200, 100] }));
    expect(e.exitLiquidityUsd).toBeLessThan(MIN_EXIT_LIQUIDITY_USD);
    expect(e.exitUsd).toBeGreaterThan(9); // the math alone would say ~3.5% loss
    expect(e.score).toBe("TRAPPED");
    expect(e.reason).toBe("pools are too small to sell into");
  });

  it("balance larger than the whole pool: never get more than the pool holds", () => {
    const e = est(estimateExit({ amount: 1_000_000, priceUsd: 1, exitLiquidityUsd: [1_000] }));
    expect(e.exitUsd).toBeLessThan(1_000);
    expect(e.exitUsd).toBeCloseTo(996.004, 3);
    expect(e.slippagePct).toBeGreaterThan(0.999);
    expect(e.score).toBe("TRAPPED");
  });

  it("ignores NaN, zero and negative liquidity entries", () => {
    const e = est(
      estimateExit({ amount: 100, priceUsd: 1, exitLiquidityUsd: [Number.NaN, -50, 0, 1_000_000] }),
    );
    expect(e.exitLiquidityUsd).toBe(1_000_000);
  });

  it("majors (SOL, USDC, USDT) are EASY at spot, model skipped", () => {
    const e = est(estimateExit({ amount: 3, priceUsd: 68, exitLiquidityUsd: [], isMajor: true }));
    expect(e.exitUsd).toBe(e.paperUsd);
    expect(e.slippagePct).toBe(0);
    expect(e.score).toBe("EASY");
  });

  it("a fully frozen balance is TRAPPED with $0 exit, even for a major", () => {
    const e = est(
      estimateExit({ amount: 50, priceUsd: 1, exitLiquidityUsd: [1_000_000], isMajor: true, frozenAmount: 50 }),
    );
    expect(e.paperUsd).toBe(50);
    expect(e.exitUsd).toBe(0);
    expect(e.score).toBe("TRAPPED");
    expect(e.reason).toBe("token account is frozen");
  });

  it("a partly frozen major loses only the frozen part", () => {
    // Real case: one small frozen USDC account must not zero a large balance.
    const e = est(
      estimateExit({ amount: 1_000_000, priceUsd: 1, exitLiquidityUsd: [], isMajor: true, frozenAmount: 5 }),
    );
    expect(e.exitUsd).toBe(999_995);
    expect(e.score).toBe("EASY");
    expect(e.reason).toBe("part of this balance is frozen");
  });

  it("a partly frozen token sells only the unfrozen part into the pool", () => {
    const e = est(
      estimateExit({ amount: 100, priceUsd: 1, exitLiquidityUsd: [1_000_000], frozenAmount: 40 }),
    );
    expect(e.paperUsd).toBe(100);
    expect(e.exitUsd).toBeCloseTo(sellInto(1_000_000, 60), 9);
    expect(e.score).toBe("TRAPPED"); // 40% of the paper value cannot move
    expect(e.reason).toBe("part of this balance is frozen");
  });

  it("clamps a bad frozen amount to the balance", () => {
    const over = est(estimateExit({ amount: 10, priceUsd: 1, exitLiquidityUsd: [], isMajor: true, frozenAmount: 99 }));
    expect(over.exitUsd).toBe(0);
    const nan = est(estimateExit({ amount: 10, priceUsd: 1, exitLiquidityUsd: [], isMajor: true, frozenAmount: Number.NaN }));
    expect(nan.exitUsd).toBe(10);
  });
});

describe("scoreForSlippage: thresholds", () => {
  it.each([
    [0, "EASY"],
    [0.0199, "EASY"],
    [0.02, "HARD"],
    [0.1, "HARD"],
    [0.15, "HARD"],
    [0.1501, "TRAPPED"],
    [1, "TRAPPED"],
  ] as const)("%s → %s", (slippage, score) => {
    expect(scoreForSlippage(slippage)).toBe(score);
  });
});

describe("sellInto", () => {
  it("never exceeds the liquidity, whatever the sale size", () => {
    for (const paper of [1, 1e3, 1e6, 1e9, 1e12]) {
      expect(sellInto(5_000, paper)).toBeLessThan(5_000);
    }
  });

  it("returns 0 for empty liquidity or nothing sold", () => {
    expect(sellInto(0, 100)).toBe(0);
    expect(sellInto(100, 0)).toBe(0);
  });
});
