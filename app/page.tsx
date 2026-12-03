import { Scanner } from "./components/scanner";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-10 sm:px-8 sm:py-16">
      <header className="mb-10">
        <p className="font-mono text-xs uppercase tracking-[0.25em] text-muted">ExitLens</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
          Your wallet on paper vs what you can really sell.
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
          A wallet shows balance × price. But a token is only worth what its pools can pay
          out. Paste any Solana address and see what selling everything right now would
          actually return.
        </p>
      </header>

      <main className="min-w-0 flex-1">
        <Scanner />
      </main>

      <footer className="mt-16 flex flex-col gap-2 border-t border-line pt-6 text-sm text-muted sm:flex-row sm:items-center sm:justify-between">
        <p>
          Read-only: no wallet connect, no signing. Estimates from a constant-product model,
          not quotes.
        </p>
        <p>
          Data by{" "}
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noopener noreferrer"
            className="font-medium text-ink underline decoration-line underline-offset-4 hover:decoration-ink"
          >
            CoinGecko
          </a>
        </p>
      </footer>
    </div>
  );
}
