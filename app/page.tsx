import Link from "next/link";
import { HowItWorks } from "./components/how-it-works";
import { LogoMark } from "./components/logo";
import { Scanner } from "./components/scanner";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-5 py-8 sm:px-8 sm:py-12">
      <nav className="flex items-center justify-between">
        <Link href="/" className="flex items-center gap-2.5">
          <LogoMark className="h-7 w-7" />
          <span className="text-lg font-semibold tracking-tight">ExitLens</span>
        </Link>
        <span className="rounded-full border border-line px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-muted">
          Solana · read-only
        </span>
      </nav>

      <header className="mb-10 mt-14 sm:mt-20">
        <h1 className="max-w-3xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
          Your wallet on paper vs what you can{" "}
          <span className="underline decoration-loss decoration-[3px] underline-offset-[6px]">
            really sell
          </span>
          .
        </h1>
        <p className="mt-5 max-w-2xl text-lg leading-relaxed text-muted">
          A wallet shows balance × price. But a token is only worth what its pools can pay
          out. Paste any Solana address and see what selling everything right now would
          actually return.
        </p>
      </header>

      <main className="min-w-0 flex-1">
        <Scanner idle={<HowItWorks />} />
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
