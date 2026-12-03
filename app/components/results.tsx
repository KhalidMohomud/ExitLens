"use client";

import { useState } from "react";
import {
  formatAmount,
  formatPct,
  formatPrice,
  formatUsd,
  formatUsdCompact,
  shortAddress,
} from "@/lib/format";
import type { ExitScore, ScanResult, TokenRow } from "@/lib/scan-types";
import { roundLossPct, summarize, type ScanSummary } from "@/lib/summary";
import { ScoreBadge } from "./score-badge";
import { SharePanel } from "./share-panel";

const INITIAL_ROWS = 25;

const SLIPPAGE_COLOR: Record<ExitScore, string> = {
  EASY: "text-muted",
  HARD: "text-hard",
  TRAPPED: "text-trapped",
};

export function Results({ result }: { result: ScanResult }) {
  const [showAll, setShowAll] = useState(false);
  const summary = summarize(result);
  const rows = showAll ? result.tokens : result.tokens.slice(0, INITIAL_ROWS);
  const hidden = result.tokens.length - rows.length;

  return (
    <section className="flex flex-col gap-6">
      <Summary result={result} summary={summary} />
      <SharePanel result={result} />

      <div className="overflow-hidden rounded-2xl border border-line bg-card">
        <div className="overflow-x-auto">
          <table className="w-full text-sm sm:min-w-160">
            <thead>
              <tr className="border-b border-line text-left text-xs uppercase tracking-wider text-muted">
                <th className="px-3 py-3 font-medium sm:px-4">Token</th>
                <th className="hidden px-3 py-3 text-right font-medium sm:table-cell sm:px-4">Balance</th>
                <th className="hidden px-3 py-3 text-right font-medium md:table-cell md:px-4">Price</th>
                <th className="hidden px-3 py-3 text-right font-medium sm:table-cell sm:px-4">On paper</th>
                <th className="px-3 py-3 text-right font-medium sm:px-4">Real exit</th>
                <th className="hidden px-3 py-3 text-right font-medium sm:table-cell sm:px-4">Slippage</th>
                <th className="hidden px-3 py-3 font-medium sm:table-cell sm:px-4">Exit</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <Row key={t.mint} token={t} />
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-muted">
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
            className="w-full border-t border-line px-4 py-3 text-sm font-medium text-muted transition hover:bg-paper hover:text-ink"
          >
            Show all {result.tokens.length} tokens
          </button>
        )}
      </div>

      <NotCounted result={result} />
    </section>
  );
}

// ---- summary card ---------------------------------------------------------------

function Summary({ result, summary }: { result: ScanResult; summary: ScanSummary }) {
  const { verdict, realShare, byScore, biggestTrap } = summary;
  const lostUsd = Math.max(0, result.paperValueUsd - result.realExitValueUsd);
  const hasValue = result.paperValueUsd > 0;

  return (
    <div className="rounded-2xl border border-line bg-card shadow-[0_1px_0_var(--line),0_12px_32px_-20px_rgb(28_27_24/0.25)]">
      <div className="p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-xs text-muted">
          <p>
            Wallet{" "}
            <a
              href={`https://solscan.io/account/${result.address}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
            >
              {shortAddress(result.address)}
            </a>
          </p>
          <p>
            {new Date(result.generatedAt).toLocaleString("en-US", {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </p>
        </div>

        <h2 className="mt-6 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
          {verdict.tone === "good" ? (
            verdict.text
          ) : (
            <>
              You lose{" "}
              <span className={verdict.tone === "bad" ? "text-loss" : "text-hard"}>
                ~{roundLossPct(result.lossPct)}
              </span>{" "}
              getting out.
            </>
          )}
        </h2>

        <div className="mt-8 grid grid-cols-2 gap-6">
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">On paper</p>
            <p
              className={`mt-1 font-mono text-2xl tabular-nums text-muted sm:text-4xl ${
                // Strike the paper value only when it is actually misleading.
                verdict.tone === "good" ? "" : "line-through decoration-loss/60 decoration-2"
              }`}
            >
              {formatUsd(result.paperValueUsd)}
            </p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wider text-muted">Real exit value</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums sm:text-4xl">
              ~{formatUsd(result.realExitValueUsd)}
            </p>
          </div>
        </div>

        {hasValue && (
          <div className="mt-6">
            <div
              className="flex h-3 overflow-hidden rounded-full bg-line"
              role="img"
              aria-label={`${Math.round(realShare * 100)}% of the paper value can be sold`}
            >
              <div className="bg-ink" style={{ width: `${realShare * 100}%` }} />
              <div className="hatch-loss flex-1" />
            </div>
            <div className="mt-2 flex justify-between gap-4 text-xs text-muted">
              <span>{Math.round(realShare * 100)}% you can get out</span>
              {lostUsd >= 0.01 && (
                <span className="text-right text-loss">{formatUsd(lostUsd)} lost to thin pools</span>
              )}
            </div>
          </div>
        )}
      </div>

      {hasValue && (
        <div className="grid grid-cols-3 border-t border-dashed border-line">
          {(["EASY", "HARD", "TRAPPED"] as const).map((score, i) => (
            <Bucket key={score} score={score} bucket={byScore[score]} first={i === 0} />
          ))}
        </div>
      )}

      {biggestTrap && <BiggestTrap token={biggestTrap} />}

      <p className="border-t border-dashed border-line px-6 py-3 text-xs text-muted sm:px-8">
        {result.tokens.length} {result.tokens.length === 1 ? "token" : "tokens"} valued
        {result.skipped.length > 0 && <> · {result.skipped.length} unknown, not counted</>}
        {result.notScannedCount > 0 && <> · {result.notScannedCount} not scanned</>}
        {" · "}estimate, not a quote
      </p>
    </div>
  );
}

function Bucket({
  score,
  bucket,
  first,
}: {
  score: ExitScore;
  bucket: ScanSummary["byScore"][ExitScore];
  first: boolean;
}) {
  return (
    <div className={`px-4 py-5 sm:px-8 ${first ? "" : "border-l border-dashed border-line"}`}>
      <ScoreBadge score={score} />
      <p className="mt-3 font-mono text-lg tabular-nums sm:text-xl">
        {bucket.count === 0 ? "—" : formatUsdCompact(bucket.paperUsd)}
      </p>
      <p className="mt-1 text-xs text-muted">
        {bucket.count === 0 ? (
          "no tokens"
        ) : (
          <>
            {bucket.count} {bucket.count === 1 ? "token" : "tokens"}
            {score !== "EASY" && (
              <span className="hidden sm:inline"> · exits ~{formatUsdCompact(bucket.exitUsd)}</span>
            )}
          </>
        )}
      </p>
    </div>
  );
}

function BiggestTrap({ token: t }: { token: TokenRow }) {
  return (
    <div className="flex items-start gap-4 border-t border-dashed border-line bg-trapped/4 px-6 py-5 sm:px-8">
      <TokenIcon token={t} />
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wider text-loss">Biggest trap</p>
        <p className="mt-1 font-medium">
          {t.symbol ?? shortAddress(t.mint)}
          {t.name && <span className="font-normal text-muted"> · {t.name}</span>}
        </p>
        <p className="mt-1 text-sm text-muted">
          <span className="font-mono text-ink">{formatUsd(t.paperUsd)}</span> on paper,{" "}
          <span className="font-mono text-loss">~{formatUsd(t.exitUsd)}</span> if you sold it now.{" "}
          {capitalize(t.reason)}.
        </p>
      </div>
    </div>
  );
}

// ---- table ------------------------------------------------------------------------

function Row({ token: t }: { token: TokenRow }) {
  const trapped = t.score === "TRAPPED";
  return (
    <tr className="border-b border-line/70 transition-colors last:border-0 hover:bg-paper/60">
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
      <td className="hidden px-3 py-3 text-right font-mono tabular-nums sm:table-cell sm:px-4">
        {formatAmount(t.balance)}
      </td>
      <td className="hidden px-3 py-3 text-right font-mono tabular-nums text-muted md:table-cell md:px-4">
        {formatPrice(t.priceUsd)}
      </td>
      <td className="hidden px-3 py-3 text-right font-mono tabular-nums sm:table-cell sm:px-4">
        {formatUsd(t.paperUsd)}
      </td>
      <td
        className={`px-3 py-3 text-right font-mono font-medium tabular-nums sm:px-4 ${trapped ? "text-loss" : ""}`}
      >
        {formatUsd(t.exitUsd)}
        {/* Mobile has no "Exit" column: show the badge under the value. */}
        <span className="mt-1 block font-sans sm:hidden">
          <ScoreBadge score={t.score} reason={t.reason} />
        </span>
      </td>
      <td
        className={`hidden px-3 py-3 text-right font-mono tabular-nums sm:table-cell sm:px-4 ${SLIPPAGE_COLOR[t.score]}`}
      >
        {formatPct(t.slippagePct)}
      </td>
      <td className="hidden px-3 py-3 sm:table-cell sm:px-4">
        <ScoreBadge score={t.score} reason={t.reason} />
      </td>
    </tr>
  );
}

function TokenIcon({ token }: { token: TokenRow }) {
  const [failed, setFailed] = useState(false);
  const usable =
    token.imageUrl && token.imageUrl.startsWith("https://") && !token.imageUrl.includes("missing");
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

// ---- not counted ------------------------------------------------------------------

function NotCounted({ result }: { result: ScanResult }) {
  const { skipped, notScannedCount, nftsIgnored } = result;
  if (skipped.length === 0 && notScannedCount === 0 && nftsIgnored === 0) return null;

  const parts = [
    skipped.length > 0 && `${skipped.length} unknown`,
    notScannedCount > 0 && `${notScannedCount} not scanned`,
    nftsIgnored > 0 && `${nftsIgnored} NFTs`,
  ].filter(Boolean);

  return (
    <details className="group rounded-2xl border border-line bg-card px-5 py-4 text-sm">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium">
        <span>
          Not counted in the totals <span className="font-normal text-muted">({parts.join(", ")})</span>
        </span>
        <span aria-hidden className="text-muted transition group-open:rotate-45">+</span>
      </summary>
      <div className="mt-3 space-y-3 text-muted">
        <p>
          These are held but left out of both totals, so they never show up as $0 by mistake.
        </p>
        {notScannedCount > 0 && (
          <p>{notScannedCount} more tokens were not looked up: each scan prices up to 600.</p>
        )}
        {nftsIgnored > 0 && <p>{nftsIgnored} NFTs ignored: they are not priced as tokens.</p>}
        {skipped.length > 0 && (
          <ul className="grid gap-x-6 gap-y-1 font-mono text-xs sm:grid-cols-2">
            {skipped.slice(0, 200).map((s) => (
              <li key={s.mint} className="flex justify-between gap-3">
                <span className="truncate">{s.symbol ?? shortAddress(s.mint)}</span>
                <span className="shrink-0">{s.reason}</span>
              </li>
            ))}
            {skipped.length > 200 && <li>…and {skipped.length - 200} more</li>}
          </ul>
        )}
      </div>
    </details>
  );
}

function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}
