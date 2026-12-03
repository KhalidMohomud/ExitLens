import { describe, expect, it } from "vitest";
import {
  formatAmount,
  formatPct,
  formatPrice,
  formatUsd,
  formatUsdCompact,
  shortAddress,
} from "./format";

describe("format", () => {
  it.each([
    [0, "$0.00"],
    [0.004, "<$0.01"],
    [14.814, "$14.81"],
    [58_582.77, "$58,582.77"],
    [220_079.41, "$220,079"],
    [21_973_326, "$21.97M"],
    [Number.NaN, "—"],
  ])("formatUsd(%s) = %s", (n, out) => expect(formatUsd(n)).toBe(out));

  it.each([
    [512.3, "$512.30"],
    [73_439.78, "$73.44K"],
    [2_256_863, "$2.26M"],
    [0.001, "<$0.01"],
  ])("formatUsdCompact(%s) = %s", (n, out) => expect(formatUsdCompact(n)).toBe(out));

  it.each([
    [423.554, "$423.55"],
    [0.000002063, "$0.00000206"],
    [0.9993, "$0.999"],
    [0, "—"],
  ])("formatPrice(%s) = %s", (n, out) => expect(formatPrice(n)).toBe(out));

  it.each([
    [0, "0"],
    [1234.567, "1,234.57"],
    [70_417_606_204, "70.42B"],
    [0.000123456, "0.000123"],
  ])("formatAmount(%s) = %s", (n, out) => expect(formatAmount(n)).toBe(out));

  it.each([
    [0, "0%"],
    [0.0003, "<0.1%"],
    [0.003, "0.30%"],
    [0.3337, "33.4%"],
    [0.99999, ">99.9%"],
    [1, "100.0%"],
  ])("formatPct(%s) = %s", (n, out) => expect(formatPct(n)).toBe(out));

  it("shortens addresses", () => {
    expect(shortAddress("5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9")).toBe("5tzF…uAi9");
  });
});
