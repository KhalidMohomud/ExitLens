"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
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

export function Scanner() {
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
          className="h-14 w-full min-w-0 rounded-xl sm:flex-1 border border-line bg-card px-4 font-mono text-sm shadow-sm outline-none transition placeholder:font-sans placeholder:text-base placeholder:text-muted focus:border-ink"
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
        {state.kind === "loading" && <Loading />}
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

function Loading() {
  return (
    <div className="rounded-2xl border border-line bg-card p-6">
      <div className="flex items-center gap-3">
        <span className="h-3 w-3 animate-ping rounded-full bg-ink" />
        <p className="font-medium">Scanning wallet. This takes 3 to 10 seconds.</p>
      </div>
      <ol className="mt-4 space-y-1 pl-6 text-sm text-muted">
        <li>1. Reading token balances from Solana</li>
        <li>2. Pricing every token with CoinGecko</li>
        <li>3. Measuring how much SOL, USDC and USDT sits in each token&apos;s pools</li>
      </ol>
    </div>
  );
}
