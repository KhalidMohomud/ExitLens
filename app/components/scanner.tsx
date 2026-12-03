"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { shortAddress } from "@/lib/format";
import type { ScanResult } from "@/lib/scan-types";
import { isSolanaAddress } from "@/lib/solana/address";
import { Results } from "./results";

type State =
  | { kind: "idle" }
  | { kind: "loading"; address: string }
  | { kind: "error"; message: string }
  | { kind: "done"; result: ScanResult };

const subscribeNever = () => () => {};

/** ?address=... from the URL; null during server render and hydration. */
function useAddressFromUrl(): string | null {
  return useSyncExternalStore(
    subscribeNever,
    () => new URLSearchParams(window.location.search).get("address"),
    () => null,
  );
}

/** `idle` is shown before the first scan (e.g. how it works). */
export function Scanner({ idle }: { idle?: ReactNode }) {
  const urlAddress = useAddressFromUrl();
  const [typed, setTyped] = useState<string | null>(null); // null until the user edits
  const input = typed ?? urlAddress ?? "";
  const [state, setState] = useState<State>({ kind: "idle" });
  const latestRequest = useRef(0);
  const autoScanned = useRef(false);

  const scan = useCallback(async (raw: string) => {
    const address = raw.trim();
    if (!isSolanaAddress(address)) {
      setState({ kind: "error", message: "That is not a valid Solana address." });
      return;
    }

    const requestId = ++latestRequest.current;
    setState({ kind: "loading", address });

    // Keep the address in the URL so a scan can be shared or reloaded.
    const url = new URL(window.location.href);
    url.searchParams.set("address", address);
    window.history.replaceState(null, "", url);

    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const body: unknown = await res.json().catch(() => null);
      if (requestId !== latestRequest.current) return; // a newer scan started

      if (!res.ok || !body || typeof body !== "object" || "error" in body) {
        const message =
          body && typeof body === "object" && "error" in body && typeof body.error === "string"
            ? body.error
            : "The scan failed. Try again in a minute.";
        setState({ kind: "error", message });
        return;
      }
      setState({ kind: "done", result: body as ScanResult });
    } catch {
      if (requestId === latestRequest.current) {
        setState({ kind: "error", message: "Network error. Check your connection and try again." });
      }
    }
  }, []);

  // A shared link (?address=...) scans once on arrival.
  useEffect(() => {
    if (!urlAddress || autoScanned.current) return;
    autoScanned.current = true;
    void scan(urlAddress);
  }, [urlAddress, scan]);

  const loading = state.kind === "loading";

  return (
    <div className="flex flex-col gap-8">
      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void scan(input);
        }}
      >
        <label htmlFor="address" className="sr-only">
          Solana wallet address
        </label>
        <input
          id="address"
          name="address"
          value={input}
          onChange={(e) => setTyped(e.target.value)}
          placeholder="Paste a Solana wallet address"
          autoComplete="off"
          spellCheck={false}
          className="h-14 w-full min-w-0 rounded-xl border border-line bg-card px-4 font-mono text-sm shadow-sm outline-none transition placeholder:font-sans placeholder:text-base placeholder:text-muted focus:border-ink focus:ring-4 focus:ring-ink/5 sm:flex-1"
        />
        <button
          type="submit"
          disabled={loading}
          className="h-14 rounded-xl bg-ink px-8 text-base font-medium text-card transition hover:bg-black disabled:cursor-wait disabled:opacity-60"
        >
          {loading ? "Scanning…" : "Scan wallet"}
        </button>
      </form>

      <div aria-live="polite">
        {state.kind === "idle" && !urlAddress && idle}
        {state.kind === "loading" && <Loading address={state.address} />}
        {state.kind === "error" && (
          <p className="rounded-xl border border-loss/30 bg-loss/5 px-4 py-3 text-loss">
            {state.message}
          </p>
        )}
        {state.kind === "done" && (
          <Results key={`${state.result.address}-${state.result.generatedAt}`} result={state.result} />
        )}
      </div>
    </div>
  );
}

const LOADING_STEPS = [
  "Reading token balances from Solana",
  "Pricing every token with CoinGecko",
  "Measuring the SOL, USDC and USDT in each token's pools",
];

/** Skeleton of the summary card, so the layout does not jump when results land. */
function Loading({ address }: { address: string }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-6 sm:p-8">
      <div className="flex items-center justify-between font-mono text-xs text-muted">
        <p>Wallet {shortAddress(address)}</p>
        <p>3 to 10 seconds</p>
      </div>
      <div className="mt-6 h-9 w-3/4 animate-pulse rounded-lg bg-line/70 sm:h-10" />
      <div className="mt-8 grid grid-cols-2 gap-6">
        <div className="h-10 animate-pulse rounded-lg bg-line/60" />
        <div className="h-10 animate-pulse rounded-lg bg-line/60" />
      </div>
      <div className="mt-6 h-3 animate-pulse rounded-full bg-line/60" />
      <ol className="mt-8 space-y-2 text-sm text-muted">
        {LOADING_STEPS.map((step, i) => (
          <li key={step} className="flex items-center gap-3">
            <span
              className="h-1.5 w-1.5 animate-pulse rounded-full bg-ink"
              style={{ animationDelay: `${i * 300}ms` }}
            />
            {step}
          </li>
        ))}
      </ol>
    </div>
  );
}
