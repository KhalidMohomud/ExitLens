<p align="center">
  <img src="app/icon.svg" width="64" height="64" alt="ExitLens logo: a coin with the slice you lose getting out">
</p>

<h1 align="center">ExitLens</h1>

<p align="center">
  <b>Your Solana wallet on paper vs what you can really sell.</b><br>
  Paste any address. See the paper value, the real exit value, and what every token would fetch if you sold it right now.
</p>

<p align="center">
  <b>Live app: <a href="https://lens-phi-ten.vercel.app">lens-phi-ten.vercel.app</a></b> ·
  <b><a href="https://youtu.be/7JjN7-lda9U">Demo video (2 min)</a></b> ·
  Data by <a href="https://www.coingecko.com/en/api">CoinGecko</a>
</p>

<p align="center">
  <img src="docs/images/hero.png" alt="ExitLens on desktop and mobile: 'You lose ~33% getting out', $219,785 on paper vs ~$146,345 real exit value">
</p>

Built for the **CoinGecko API × Superteam "Long Tail" hackathon** (Consumer Apps track).

---

## The problem

Most wallet apps show the same number: **balance × price**. For SOL or USDC that number is true. For the long tail of Solana tokens (memecoins, airdrops, thin tokenized stocks) it is often fiction. Each sale pushes the price down, and many pools are too small to pay out what the wallet shows.

A real wallet we scanned holds **$73,438 of SPCX on paper. Selling it right now would return about $0.03.** The pools are simply too small. A wallet app still adds the full $73,438 to the total.

ExitLens answers one question: **if I sold everything right now, what would I actually get?**

## What it does

1. **Paste any Solana address.** It is read-only: no wallet connect, no signing, no transactions. Any address works, not only your own.
2. **ExitLens reads every token, prices it with CoinGecko, and measures the SOL, USDC and USDT sitting in its pools.**
3. **You get the honest picture:**
   - **Paper value vs real exit value**, and the headline "You lose ~X% getting out".
   - **An exit score per token**: EASY, HARD or TRAPPED.
   - **The biggest trap**: the token that loses the most dollars.
   - **A share card** (PNG) to download or post. Scan links preview as that card on X, Telegram and Discord.

| Paste an address | Read the result |
|---|---|
| <img src="docs/images/home.png" alt="ExitLens home page in a browser"> | <img src="docs/images/table.png" alt="Share panel and per-token table with EASY and TRAPPED scores"> |

<p align="center">
  <img src="docs/images/mobile.png" alt="ExitLens on three phones: paste an address, paper vs real value, share card and token list">
</p>

### The share card

Every scan can be downloaded as a dated 1200×630 card. The same image is the link preview for `/?address=…`.

<p align="center">
  <img src="docs/images/share-card.png" width="720" alt="Share card: You lose ~33% getting out. $219,785 on paper, ~$146,345 real exit value. Biggest trap SPCX, $73,438 on paper, ~$0.03 to sell.">
</p>

---

## How it works

<p align="center">
  <img src="docs/images/architecture.png" alt="How a scan works: browser sends the address to the ExitLens server, which reads balances from Solana RPC, prices tokens and reads pools from CoinGecko, runs the exit model, and returns the result">
</p>

A scan takes a few seconds and runs entirely on the server:

1. **Read every balance** from Solana RPC (Helius): native SOL, SPL tokens and Token-2022 tokens, including tokenized stocks. Frozen token accounts are flagged and NFTs are set aside.
2. **Price every token** with the CoinGecko onchain API: price, name, logo and its top pool, 30 tokens per call.
3. **Find the way out.** For the 25 most valuable tokens, list every pool. Keep the pools paired with SOL, USDC or USDT, and read how much of that asset each pool actually holds.
4. **Estimate the exit** with a small, pure, unit-tested model (below), then score each token.

The browser never talks to CoinGecko or Solana directly. API keys stay on the server.

---

## The exit model, in plain words

<p align="center">
  <img src="docs/images/exit-model.png" alt="The exit model: count only the SOL, USDC and USDT side of each pool, then sell into it with a constant-product formula. Examples: selling $100, $1,000 and $50,000 into a pool holding $10,000 of USDC.">
</p>

**1. Count only the money you can take out.** A pool holds two things: the token, and the asset you sell it for. The "liquidity" number most tools show adds both sides, and the token side is valued at the token's own price. ExitLens counts only the SOL, USDC or USDT side.

This matters. While building ExitLens we found a **MONERO / SOL pool reporting $2.1B of liquidity that held about $149K of SOL**. A tool that trusts the $2.1B would call that token easy to sell.

**2. Sell into it and see what comes back.** ExitLens adds up the exit-side money across all of a token's pools (call it **Y**). It then sells your paper value (**P**) into that money as if it were one constant-product pool (x · y = k) at the current price:

```
you get  ≈  Y × P ÷ (Y + P)  −  0.3% fee
slippage =  (P − you get) ÷ P
```

Adding pools together is not a shortcut. For constant-product pools at the same price, splitting a sale across them in proportion to their depth is the best split, and it returns exactly what one pool of the combined size would. A router like Jupiter does something close to this.

**3. Score it.**

| Score | When |
|---|---|
| 🟢 **EASY** | You lose under 2%. |
| 🟠 **HARD** | You lose 2% to 15%. |
| 🔴 **TRAPPED** | You lose over 15%, or the token's pools hold under $500 of SOL, USDC and USDT, or it has no such pool at all. |

SOL, USDC and USDT themselves are always EASY at spot price. A frozen token account cannot be moved, so it counts at paper value and exits at $0.

> **This is an estimate, not a quote.** It comes from a snapshot of public data. The app says so next to every result.

The model is in [`lib/exit/model.ts`](lib/exit/model.ts) and has no network calls, no clock and no environment. It is covered by unit tests in [`lib/exit/model.test.ts`](lib/exit/model.test.ts).

---

## How ExitLens uses the CoinGecko API

All calls are made by the server with the Pro API key (`x-cg-pro-api-key`). The key never reaches the browser.

| Endpoint | What ExitLens uses it for | Batching |
|---|---|---|
| `GET /onchain/networks/solana/tokens/multi/{addresses}?include=top_pools&include_composition=true` | Price, name, symbol and logo of every token, plus its top pool and that pool's composition | 30 tokens per call, 4 calls at a time |
| `GET /onchain/networks/solana/tokens/{address}/pools` | Every pool of the 25 most valuable tokens in the wallet | 4 tokens at a time |
| `GET /onchain/networks/solana/pools/multi/{addresses}?include_composition=true` | How much SOL, USDC or USDT each of those pools really holds | 30 pools per call |
| `GET /simple/price?ids=solana,usd-coin,tether&vs_currencies=usd` | Spot prices for SOL, USDC and USDT | 1 call |
| `GET /onchain/simple/networks/solana/token_price/{address}` and `GET /key` | Health check only: the key works, credits left | Cached 5 minutes |

**Pool composition is the key ingredient.** `include_composition=true` returns how many dollars of each side a pool holds. That is what lets ExitLens see through inflated "liquidity" numbers like the MONERO pool above.

**Cost per scan, measured on real wallets:**

| Wallet | Tokens held | CoinGecko calls | Time |
|---|---|---|---|
| Small | 16 | 2 | 1.4 s |
| Active trader | 351 | 23 | 3.7 s |
| Large portfolio | 218 | 31 | 4.4 s |
| Exchange-sized | 4,021 (600 scanned) | 44 | 6.5 s |

**Being a good API citizen:**

- **Batching**: 30 tokens or pools per request.
- **Caching**: token data for 60 seconds per token, whole scans for 60 seconds per wallet. A repeat scan or a share card right after a scan costs no calls.
- **Retries**: 429 and 5xx errors are retried up to 3 times with exponential backoff, honouring `Retry-After`.
- **Limits**: new scans are rate limited per visitor and overall, and capped by a daily CoinGecko call budget (default 15,000 calls a day, about 450K a month).

---

## Honest limits

ExitLens would rather show less than make something up.

- **Estimate, not a quote.** Prices and pools move. Each result and card shows when it was made.
- **Concentrated liquidity.** Orca Whirlpools, Raydium CLMM and Meteora DLMM pools do not follow x · y = k. Small sales usually do better than the model says; very large sales can do worse.
- **One flat 0.3% fee.** Real pool fees range from 0.01% to several percent.
- **Only SOL, USDC and USDT exits.** A token that trades mainly against another token looks less liquid than it is.
- **Deep pool search for the top 25 tokens.** Smaller holdings use their top pool only. That can understate their exit, never overstate it.
- **Up to 600 tokens per scan.** Wallets with thousands of spam tokens show how many were not scanned.
- **Unknown stays unknown.** A token with no price data is listed as "unknown, not counted". It never silently becomes $0 or disappears from the totals.
- **NFTs are ignored.** They are not priced as tokens.
- **No database.** Caches and rate limits live in memory on each server instance, so they are soft limits rather than exact global ones.

---

## Safety and privacy

- **Read-only, always.** No wallet connect, no signing, no transaction building. ExitLens only reads public chain data and public market data.
- **Keys stay on the server.** `COINGECKO_API_KEY` and `HELIUS_API_KEY` are read only by route handlers and are never sent to the browser or committed.
- **No accounts, no database, no tracking.** A scan is cached in memory for 60 seconds, then forgotten.

---

## Run it locally

You need **Node.js 20.9 or newer** (developed on Node 24), a **CoinGecko API key**, and optionally a free **Helius** key.

```bash
git clone <this repo>
cd exitlens
npm install
cp .env.example .env.local   # then fill in your keys
npm run dev                  # http://localhost:3000
```

| Variable | Required | What it is |
|---|---|---|
| `COINGECKO_API_KEY` | yes | Your CoinGecko API key |
| `COINGECKO_API_TIER` | no | `pro` (default) or `demo` for a Demo key |
| `HELIUS_API_KEY` | recommended | Solana RPC. Without it the public RPC is used, which rate limits quickly |
| `COINGECKO_DAILY_CALL_BUDGET` | no | Max CoinGecko calls per UTC day before new scans pause (default 15000) |
| `SITE_URL` | no | Public origin for link previews, e.g. a custom domain. On Vercel the production domain is used automatically |

Check that the keys work: open `http://localhost:3000/api/health`.

```bash
npm test        # 95 unit tests (Vitest): exit model, pools, formatting, summary, share card, rate limits
npm run lint
npm run build
```

### Deploy to Vercel

1. Import the repository in Vercel.
2. Add `COINGECKO_API_KEY`, `COINGECKO_API_TIER` and `HELIUS_API_KEY` as environment variables.
3. Deploy, then open `/api/health` on the live URL to confirm both keys work.

---

## API

**`POST /api/scan`**: scan a wallet.

```bash
curl -X POST https://lens-phi-ten.vercel.app/api/scan \
  -H 'content-type: application/json' \
  -d '{"address": "<Solana address>"}'
```

It returns the paper value, the real exit value, `lossPct`, one row per token (balance, price, paper value, exit value, slippage, score and reason), the tokens it could not value with the reason why, and how many tokens were not scanned. Errors: `400` for a bad address, `429` or `503` with `Retry-After` when a limit is hit, `502` if Solana or CoinGecko fails.

**`GET /api/card?address=<address>`**: the share card as a 1200×630 PNG. Add `&download=1` to download it. Without an address it returns the plain ExitLens card.

**`GET /api/health`**: whether the CoinGecko key and Solana RPC work. It never returns the keys.

---

## Project structure

```
app/
  page.tsx                 landing page, scanner, link previews for /?address=
  components/              scanner, results, share panel, score badge, logo
  api/scan/route.ts        POST /api/scan
  api/card/                GET /api/card: the share card (next/og)
  api/health/route.ts      GET /api/health
lib/
  exit/model.ts            the exit model (pure, unit tested)
  exit/pools.ts            which pools count as a way out
  scan.ts                  balances → CoinGecko → exit model
  scan-cache.ts            60s scan cache and scan limits
  coingecko/               typed client: batching, retries, caching
  solana/                  RPC client, balance reader, address check
  rate-limit.ts            token buckets and the daily budget
  summary.ts, share-card.ts, format.ts
docs/
  images/                  screenshots and diagrams used here
assets/fonts/              Geist (SIL Open Font License) for the share card
```

**Stack:** Next.js 16 (App Router, route handlers, `next/og`), React 19, TypeScript, Tailwind CSS 4, Vitest. No database, no auth.

---

## Credits

- **Market and pool data by [CoinGecko](https://www.coingecko.com/en/api).**
- Solana balances via [Helius](https://www.helius.dev) RPC.
- [Geist](https://github.com/vercel/geist-font) typeface, SIL Open Font License ([`assets/fonts/OFL.txt`](assets/fonts/OFL.txt)).
