export const WSOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const USDT_MINT = "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB";

/** Majors priced from CoinGecko /simple/price (mint → CoinGecko coin id). */
export const MAJOR_COIN_IDS: Record<string, string> = {
  [WSOL_MINT]: "solana",
  [USDC_MINT]: "usd-coin",
  [USDT_MINT]: "tether",
};

/**
 * Assets you can actually exit into. Only liquidity on this side of a pool
 * counts: a pool paired against an unknown token can show a huge
 * reserve_in_usd that nobody could ever withdraw.
 */
export const EXIT_ASSETS = new Set([WSOL_MINT, USDC_MINT, USDT_MINT]);
