"use client";

import { useState } from "react";
import { formatAmount, formatPct, formatPrice, formatUsd, shortAddress } from "@/lib/format";
import type { ScanResult, TokenRow } from "@/lib/scan-types";

const INITIAL_ROWS = 25;

export function Results({ result }: { result: ScanResult }) {
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? result.tokens : result.tokens.slice(0, INITIAL_ROWS);
  const hidden = result.tokens.length - rows.length;

  return (
    <section className="flex flex-col gap-6">
      <Headline result={result} />

      <div className="overflow-hidden rounded-2xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm sm:min-w-[640px]">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
                <th className="px-3 py-3 sm:px-4 font-medium">Token</th>
                <th className="hidden px-3 py-3 sm:px-4 text-right font-medium sm:table-cell">Balance</th>
                <th className="hidden px-3 py-3 sm:px-4 text-right font-medium md:table-cell">Price</th>
                <th className="hidden px-3 py-3 sm:px-4 text-right font-medium sm:table-cell">On paper</th>
                <th className="px-3 py-3 sm:px-4 text-right font-medium">Real exit</th>
                <th className="hidden px-3 py-3 sm:px-4 text-right font-medium sm:table-cell">Slippage</th>
                <th className="hidden px-3 py-3 font-medium sm:table-cell sm:px-4">Exit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <Row key={t.mint} token={t} />
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted">
                    No priced tokens in this wallet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {hidden > 0 && (
          <button
            type="button"
            onClick={() => setShowAll(true)}
            className="w-full border-t border-line px-3 py-3 sm:px-4 text-sm font-medium text-muted transition hover:bg-paper hover:text-ink"
          >
            Show all {result.tokens.length} tokens
          </button>
        )}
      </div>

      <NotCounted result={result} />
    </section>
  );
}

function Headline({ result }: { result: ScanResult }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-6 sm:p-8">
      <p className="font-mono text-xs text-muted">
        Wallet {shortAddress(result.address)} · {new Date(result.generatedAt).toLocaleString()}
      </p>
      <div className="mt-6 grid gap-6 sm:grid-cols-2">
        <div>
          <p className="text-sm uppercase tracking-wider text-muted">On paper</p>
          <p className="mt-1 font-mono text-3xl tabular-nums text-muted line-through decoration-2 sm:text-4xl">
            {formatUsd(result.paperValueUsd)}
          </p>
        </div>
        <div>
          <p className="text-sm uppercase tracking-wider text-muted">Real exit value</p>
          <p className="mt-1 font-mono text-4xl font-semibold tabular-nums sm:text-5xl">
            ~{formatUsd(result.realExitValueUsd)}
          </p>
        </div>
      </div>
      <p className="mt-6 text-sm text-muted">
        {result.tokens.length} {result.tokens.length === 1 ? "token" : "tokens"} valued
        {result.skipped.length > 0 && <> · {result.skipped.length} unknown, not counted</>}
        {result.notScannedCount > 0 && <> · {result.notScannedCount} not scanned</>}
      </p>
    </div>
  );
}

function Row({ token: t }: { token: TokenRow }) {
  return (
    <tr className="border-b border-line/70 last:border-0">
      <td className="px-3 py-3 sm:px-4">
        <div className="flex items-center gap-3">
          <TokenIcon token={t} />
          <div className="min-w-0">
            <p className="truncate font-medium">{t.symbol ?? shortAddress(t.mint)}</p>
            <p className="max-w-36 truncate text-xs text-muted sm:max-w-48">
              {t.frozenBalance > 0 ? "partly frozen · " : ""}
              {/* Mobile has no "On paper" column: show it here instead of the name. */}
              <span className="font-mono sm:hidden">{formatUsd(t.paperUsd)} on paper</span>
              <span className="hidden sm:inline">{t.name ?? shortAddress(t.mint)}</span>
            </p>
          </div>
        </div>
      </td>
      <td className="hidden px-3 py-3 sm:px-4 text-right font-mono tabular-nums sm:table-cell">
        {formatAmount(t.balance)}
      </td>
      <td className="hidden px-3 py-3 sm:px-4 text-right font-mono tabular-nums text-muted md:table-cell">
        {formatPrice(t.priceUsd)}
      </td>
      <td className="hidden px-3 py-3 text-right font-mono tabular-nums sm:table-cell sm:px-4">
        {formatUsd(t.paperUsd)}
      </td>
      <td className="px-3 py-3 text-right font-mono font-medium tabular-nums sm:px-4">
        {formatUsd(t.exitUsd)}
        {/* Mobile has no "Exit" column: show the score under the value. */}
        <span className="block font-sans text-xs font-normal text-muted sm:hidden" title={t.reason}>
          {t.score}
        </span>
      </td>
      <td className="hidden px-3 py-3 text-right font-mono tabular-nums sm:table-cell sm:px-4">
        {formatPct(t.slippagePct)}
      </td>
      <td className="hidden px-3 py-3 sm:table-cell sm:px-4" title={t.reason}>
        {t.score}
      </td>
    </tr>
  );
}

function TokenIcon({ token }: { token: TokenRow }) {
  const [failed, setFailed] = useState(false);
  const usable = token.imageUrl && token.imageUrl.startsWith("https://") && !token.imageUrl.includes("missing");
  if (!usable || failed) {
    return (
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-line font-mono text-[10px] font-semibold uppercase text-muted">
        {(token.symbol ?? "?").slice(0, 3)}
      </span>
    );
  }
  return (
    // Small CoinGecko CDN icons; next/image optimisation is not worth it here.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={token.imageUrl!}
      alt=""
      width={32}
      height={32}
      loading="lazy"
      onError={() => setFailed(true)}
      className="h-8 w-8 shrink-0 rounded-full bg-line object-cover"
    />
  );
}

function NotCounted({ result }: { result: ScanResult }) {
  const { skipped, notScannedCount, nftsIgnored } = result;
  if (skipped.length === 0 && notScannedCount === 0 && nftsIgnored === 0) return null;

  return (
    <details className="rounded-2xl border border-line bg-card px-5 py-4 text-sm">
      <summary className="cursor-pointer font-medium">
        Not counted in the totals
        <span className="font-normal text-muted">
          {" "}
          ({[
            skipped.length > 0 && `${skipped.length} unknown`,
            notScannedCount > 0 && `${notScannedCount} not scanned`,
            nftsIgnored > 0 && `${nftsIgnored} NFTs`,
          ]
            .filter(Boolean)
            .join(", ")}
          )
        </span>
      </summary>
      <div className="mt-3 space-y-3 text-muted">
        {notScannedCount > 0 && (
          <p>
            {notScannedCount} more tokens were not looked up: each scan prices up to 600 tokens.
          </p>
        )}
        {nftsIgnored > 0 && <p>{nftsIgnored} NFTs ignored: they are not priced as tokens.</p>}
        {skipped.length > 0 && (
          <ul className="grid gap-x-6 gap-y-1 font-mono text-xs sm:grid-cols-2">
            {skipped.slice(0, 200).map((s) => (
              <li key={s.mint} className="flex justify-between gap-3">
                <span className="truncate">{s.symbol ?? shortAddress(s.mint)}</span>
                <span className="shrink-0">unknown, not counted ({s.reason})</span>
              </li>
            ))}
            {skipped.length > 200 && <li>…and {skipped.length - 200} more</li>}
          </ul>
        )}
      </div>
    </details>
  );
}
