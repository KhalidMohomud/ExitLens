const STEPS = [
  {
    title: "Reads every balance",
    body: "SOL, SPL and Token-2022 tokens, including tokenized stocks, straight from Solana. Read-only: nothing to connect or sign.",
  },
  {
    title: "Prices the long tail",
    body: "CoinGecko onchain data gives each token's price and the pools it trades in, down to the smallest meme coin.",
  },
  {
    title: "Measures the way out",
    body: "Only the SOL, USDC and USDT a pool can pay out counts. One pool claimed $2.1B of liquidity. It held $149K of SOL.",
  },
];

export function HowItWorks() {
  return (
    <section aria-labelledby="how" className="mt-4">
      <h2 id="how" className="font-mono text-xs uppercase tracking-[0.25em] text-muted">
        How it works
      </h2>
      <ol className="mt-4 grid gap-4 sm:grid-cols-3">
        {STEPS.map((step, i) => (
          <li key={step.title} className="rounded-2xl border border-line bg-card p-5">
            <p className="font-mono text-sm text-muted">0{i + 1}</p>
            <h3 className="mt-3 font-semibold">{step.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted">{step.body}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
