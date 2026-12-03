// Display formatting. Pure, safe in the browser.

const usd2 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const usd0 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const usdCompact = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});
const usdSig3 = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumSignificantDigits: 3,
});
const amount2 = new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 });
const amountSig3 = new Intl.NumberFormat("en-US", { maximumSignificantDigits: 3 });
const amountCompact = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 2,
});

/** $1,234.56 · $123,457 · $12.35M · <$0.01 */
export function formatUsd(n: number): string {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (abs === 0) return "$0.00";
  if (abs < 0.01) return "<$0.01";
  if (abs < 100_000) return usd2.format(n);
  if (abs < 10_000_000) return usd0.format(n);
  return usdCompact.format(n);
}

/** Short form for tight spaces: $73.44K · $2.26M · $512.30 */
export function formatUsdCompact(n: number): string {
  if (!Number.isFinite(n)) return "—";
  return Math.abs(n) >= 1_000 ? usdCompact.format(n) : formatUsd(n);
}

/** Token prices keep 3 significant digits when tiny: $0.00000206 */
export function formatPrice(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return "—";
  return n >= 1 ? usd2.format(n) : usdSig3.format(n);
}

/** 1,234.5 · 70.42B · 0.000123 */
export function formatAmount(n: number): string {
  if (!Number.isFinite(n)) return "—";
  if (n === 0) return "0";
  if (Math.abs(n) >= 1_000_000) return amountCompact.format(n);
  if (Math.abs(n) >= 1) return amount2.format(n);
  return amountSig3.format(n);
}

/** Fraction 0..1 → "0.30%", "33.4%", "<0.1%", ">99.9%" */
export function formatPct(fraction: number): string {
  if (!Number.isFinite(fraction)) return "—";
  const p = fraction * 100;
  if (p === 0) return "0%";
  if (p > 0 && p < 0.1) return "<0.1%";
  if (p > 99.9 && p < 100) return ">99.9%";
  return `${p.toFixed(p < 10 ? 2 : 1)}%`;
}

/** 5tzF…uAi9 */
export function shortAddress(address: string): string {
  return address.length > 12 ? `${address.slice(0, 4)}…${address.slice(-4)}` : address;
}
