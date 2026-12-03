"use client";

import { useEffect, useState } from "react";
import type { ScanResult } from "@/lib/scan-types";
import { cardFilename, shareText } from "@/lib/share-card";

/**
 * The share card (a PNG drawn by /api/card) with download, post and copy.
 * Only mounted after a scan in the browser, so `window` is always there.
 */
export function SharePanel({ result }: { result: ScanResult }) {
  const [image, setImage] = useState<"loading" | "loaded" | "failed">("loading");
  const [copied, setCopied] = useState(false);
  const [saving, setSaving] = useState<
    { kind: "idle" } | { kind: "working" } | { kind: "error"; message: string }
  >({ kind: "idle" });

  const query = `address=${encodeURIComponent(result.address)}`;
  const cardUrl = `/api/card?${query}`;
  const pageUrl = `${window.location.origin}/?${query}`;
  const postUrl = `https://x.com/intent/tweet?${new URLSearchParams({
    text: shareText(result),
    url: pageUrl,
  })}`;

  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);

  /**
   * Fetch the PNG rather than link to it: an error (e.g. a rate limit) is shown
   * here instead of being saved as a broken .png. `force-cache` reuses the
   * preview already loaded, so the file matches what is on screen.
   */
  async function download() {
    setSaving({ kind: "working" });
    try {
      const res = await fetch(cardUrl, { cache: "force-cache" });
      if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) {
        const body: unknown = await res.json().catch(() => null);
        const message =
          body && typeof body === "object" && "error" in body && typeof body.error === "string"
            ? body.error
            : "Could not make the card. Try again in a minute.";
        setSaving({ kind: "error", message });
        return;
      }
      const url = URL.createObjectURL(await res.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = cardFilename(result.address);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1_000);
      setSaving({ kind: "idle" });
    } catch {
      setSaving({ kind: "error", message: "Network error. Check your connection and try again." });
    }
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(pageUrl);
      setCopied(true);
    } catch {
      window.prompt("Copy this link", pageUrl);
    }
  }

  return (
    <div className="flex flex-col gap-5 rounded-2xl border border-line bg-card p-4 sm:flex-row sm:items-center sm:gap-6 sm:p-5">
      <a
        href={cardUrl}
        target="_blank"
        rel="noopener"
        className="group relative block shrink-0 overflow-hidden rounded-xl border border-line bg-paper sm:w-72"
        aria-label="Open the share card full size"
      >
        {/* Drawn on our own server; next/image would only re-encode it. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={cardUrl}
          alt="Share card: paper value vs real exit value for this wallet"
          width={1200}
          height={630}
          onLoad={() => setImage("loaded")}
          onError={() => setImage("failed")}
          className={`aspect-1200/630 w-full transition duration-300 group-hover:scale-[1.02] ${
            image === "loaded" ? "opacity-100" : "opacity-0"
          }`}
        />
        {image === "loading" && <span className="absolute inset-0 animate-pulse bg-line/50" />}
        {image === "failed" && (
          <span className="absolute inset-0 flex items-center justify-center text-xs text-muted">
            Preview unavailable
          </span>
        )}
      </a>

      <div className="min-w-0 flex-1">
        <p className="font-semibold tracking-tight">Share this result</p>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          A dated card with the numbers above. A link to this scan shows it as the preview
          on X, Telegram and Discord.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <button
            type="button"
            onClick={download}
            disabled={saving.kind === "working"}
            className="col-span-2 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-ink px-4 text-sm font-medium text-card transition hover:bg-black disabled:cursor-wait disabled:opacity-70 sm:h-10"
          >
            <DownloadIcon />
            {saving.kind === "working" ? "Preparing…" : "Download PNG"}
          </button>
          <a
            href={postUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 text-sm font-medium transition hover:border-ink sm:h-10"
          >
            <XIcon />
            Post
          </a>
          <button
            type="button"
            onClick={copyLink}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg border border-line bg-card px-4 text-sm font-medium transition hover:border-ink sm:h-10"
          >
            {copied ? <CheckIcon /> : <LinkIcon />}
            <span aria-live="polite">{copied ? "Link copied" : "Copy link"}</span>
          </button>
        </div>
        {saving.kind === "error" && (
          <p role="alert" className="mt-3 text-sm text-loss">
            {saving.message}
          </p>
        )}
      </div>
    </div>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M8 2.5v8M4.5 7 8 10.5 11.5 7M3 13.5h10" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6.5 9.5 9.5 6.5M7 4.5l1-1a2.8 2.8 0 0 1 4 4l-1 1M9 11.5l-1 1a2.8 2.8 0 0 1-4-4l1-1" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden className="h-4 w-4 text-easy" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 8.5 6.5 12 13 4.5" />
    </svg>
  );
}

function XIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className="h-3.5 w-3.5" fill="currentColor">
      <path d="M18.24 2.25h3.31l-7.23 8.26 8.5 11.24h-6.65l-5.21-6.82-5.97 6.82H1.68l7.73-8.84L1.25 2.25h6.83l4.71 6.23 5.45-6.23Zm-1.16 17.52h1.83L7.08 4.13H5.12l11.96 15.64Z" />
    </svg>
  );
}
