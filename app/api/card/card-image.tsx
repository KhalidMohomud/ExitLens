// The share card, drawn for next/og (Satori): flexbox only, inline styles,
// every element with more than one child needs display: flex.
import type { ReactNode } from "react";
import type { ExitScore } from "@/lib/scan-types";
import type { CardHeadline, ShareCard } from "@/lib/share-card";

export const CARD_SIZE = { width: 1200, height: 630 };

// Same palette as app/globals.css.
const C = {
  paper: "#f4f1e8",
  card: "#fffdf7",
  ink: "#1c1b18",
  muted: "#6d695f",
  line: "#e0dacb",
  loss: "#b42318",
  easy: "#17703a",
  hard: "#a85a07",
};
const SCORE_COLOR: Record<ExitScore, string> = { EASY: C.easy, HARD: C.hard, TRAPPED: C.loss };
const TONE_COLOR = { good: C.easy, warn: C.hard, bad: C.loss };
const MONO = "Geist Mono";
const PAD_X = 56;

/** The part of the value lost getting out, as on the page. */
const HATCH = `repeating-linear-gradient(135deg, ${alpha(C.loss, 0.75)} 0px, ${alpha(C.loss, 0.75)} 6px, ${alpha(C.loss, 0.2)} 6px, ${alpha(C.loss, 0.2)} 12px)`;

export function CardImage({ card }: { card: ShareCard }) {
  return (
    <Frame>
      <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: `40px ${PAD_X}px 30px` }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Brand />
          <div style={{ display: "flex", fontFamily: MONO, fontSize: 18, color: C.muted }}>
            <span>Wallet</span>
            <span style={{ color: C.ink, marginLeft: 10 }}>{card.wallet}</span>
            <span style={{ marginLeft: 10, marginRight: 10 }}>·</span>
            <span>{card.when}</span>
          </div>
        </div>

        <Headline headline={card.headline} />

        <div style={{ display: "flex", marginTop: 30 }}>
          <div style={{ display: "flex", flexDirection: "column", width: "50%" }}>
            <Label>On paper</Label>
            <div
              style={{
                fontFamily: MONO,
                fontSize: 52,
                letterSpacing: -1.5,
                marginTop: 6,
                color: C.muted,
                ...(card.strikePaper && {
                  textDecoration: "line-through",
                  textDecorationColor: alpha(C.loss, 0.65),
                }),
              }}
            >
              {card.paper}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", width: "50%" }}>
            <Label>Real exit value</Label>
            <div style={{ fontFamily: MONO, fontWeight: 600, fontSize: 52, letterSpacing: -1.5, marginTop: 6 }}>
              {card.real}
            </div>
          </div>
        </div>

        {card.realShare === null ? (
          <div style={{ display: "flex", marginTop: 30, fontSize: 21, color: C.muted }}>
            No token in this wallet has a price on CoinGecko, so there is nothing to sell.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", marginTop: 26 }}>
            <div
              style={{
                display: "flex",
                height: 16,
                borderRadius: 8,
                overflow: "hidden",
                backgroundColor: C.line,
              }}
            >
              <div style={{ width: `${card.realShare * 100}%`, backgroundColor: C.ink }} />
              <div style={{ flex: 1, backgroundImage: HATCH }} />
            </div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                marginTop: 10,
                fontSize: 19,
                color: C.muted,
              }}
            >
              <span>{card.shareLabel}</span>
              {card.lostLabel && <span style={{ color: C.loss }}>{card.lostLabel}</span>}
            </div>
          </div>
        )}
      </div>

      <div style={{ display: "flex", borderTop: `2px dashed ${C.line}` }}>
        {card.buckets.map((b, i) => (
          <div
            key={b.score}
            style={{
              display: "flex",
              flex: 1,
              alignItems: "center",
              justifyContent: "space-between",
              padding: `20px ${i === 2 ? PAD_X : 32}px 20px ${i === 0 ? PAD_X : 32}px`,
              borderLeft: i === 0 ? "none" : `2px dashed ${C.line}`,
            }}
          >
            <Badge score={b.score} />
            <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end" }}>
              <span style={{ fontFamily: MONO, fontSize: 28, letterSpacing: -0.5, lineHeight: 1.1 }}>
                {b.paper}
              </span>
              <span style={{ fontSize: 15, color: C.muted, marginTop: 2 }}>
                {b.count === 0 ? "no tokens" : b.count === 1 ? "1 token" : `${b.count} tokens`}
              </span>
            </div>
          </div>
        ))}
      </div>

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: `18px ${PAD_X}px`,
          borderTop: `2px dashed ${C.line}`,
          backgroundColor: card.trap ? alpha(C.loss, 0.04) : "transparent",
          fontSize: 19,
          color: C.muted,
        }}
      >
        {card.trap ? (
          <div style={{ display: "flex", alignItems: "center" }}>
            <span
              style={{
                fontSize: 15,
                fontWeight: 600,
                letterSpacing: 1.6,
                textTransform: "uppercase",
                color: C.loss,
              }}
            >
              Biggest trap
            </span>
            <span style={{ fontWeight: 600, color: C.ink, marginLeft: 16 }}>{card.trap.symbol}</span>
            <span style={{ fontFamily: MONO, marginLeft: 14 }}>{card.trap.paper}</span>
            <span style={{ marginLeft: 10, marginRight: 10 }}>→</span>
            <span style={{ fontFamily: MONO, color: C.loss }}>{card.trap.exit}</span>
          </div>
        ) : (
          <span>Read-only scan of a public wallet</span>
        )}
        <Attribution prefix="Estimate, not a quote ·" />
      </div>
    </Frame>
  );
}

/** For links without a wallet, and when a scan fails. */
export function BrandImage() {
  return (
    <Frame>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          flex: 1,
          padding: `44px ${PAD_X}px 40px`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <Brand />
          <span
            style={{
              fontFamily: MONO,
              fontSize: 16,
              letterSpacing: 1.6,
              textTransform: "uppercase",
              color: C.muted,
              border: `1.5px solid ${C.line}`,
              borderRadius: 999,
              padding: "6px 16px",
            }}
          >
            Solana · read-only
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          {/* Two explicit lines: Satori wraps each span on its own. */}
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              fontSize: 76,
              fontWeight: 600,
              letterSpacing: -2.8,
              lineHeight: 1.08,
            }}
          >
            <span>Your wallet on paper vs</span>
            <div style={{ display: "flex" }}>
              <span>what you can&nbsp;</span>
              <span style={{ borderBottom: `4px solid ${C.loss}` }}>really sell</span>
              <span>.</span>
            </div>
          </div>
          <div style={{ display: "flex", marginTop: 26, fontSize: 26, color: C.muted, maxWidth: 900 }}>
            Paste any Solana address and see what selling everything right now would actually
            return.
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", height: 16, borderRadius: 8, overflow: "hidden" }}>
            <div style={{ width: "67%", backgroundColor: C.ink }} />
            <div style={{ flex: 1, backgroundImage: HATCH, backgroundColor: C.line }} />
          </div>
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16, fontSize: 19, color: C.muted }}>
            <Attribution prefix="" />
          </div>
        </div>
      </div>
    </Frame>
  );
}

// ---- parts --------------------------------------------------------------------

function Frame({ children }: { children: ReactNode }) {
  return (
    <div
      style={{
        display: "flex",
        width: "100%",
        height: "100%",
        padding: 28,
        backgroundColor: C.paper,
        fontFamily: "Geist",
        color: C.ink,
      }}
    >
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          overflow: "hidden",
          backgroundColor: C.card,
          border: `1.5px solid ${C.line}`,
          borderRadius: 28,
          boxShadow: "0 18px 40px -24px rgba(28, 27, 24, 0.35)",
        }}
      >
        {children}
      </div>
    </div>
  );
}

function Brand() {
  return (
    <div style={{ display: "flex", alignItems: "center" }}>
      <svg width={40} height={40} viewBox="0 0 32 32">
        <circle cx="16" cy="16" r="14" fill={C.ink} />
        <path d="M16 16 L16 2 A14 14 0 0 1 29.3 11.7 Z" fill={C.loss} />
        <circle cx="16" cy="16" r="4" fill={C.paper} />
      </svg>
      <span style={{ marginLeft: 14, fontSize: 30, fontWeight: 600, letterSpacing: -0.8 }}>ExitLens</span>
    </div>
  );
}

function Headline({ headline: h }: { headline: CardHeadline }) {
  return (
    <div
      style={{
        display: "flex",
        marginTop: 34,
        fontSize: 70,
        fontWeight: 600,
        letterSpacing: -2.6,
        lineHeight: 1.05,
      }}
    >
      {h.kind === "plain" ? (
        <span>{h.text}</span>
      ) : (
        <>
          <span>{h.lead}&nbsp;</span>
          <span style={{ color: TONE_COLOR[h.tone] }}>{h.figure}</span>
          <span>&nbsp;{h.tail}</span>
        </>
      )}
    </div>
  );
}

function Label({ children }: { children: string }) {
  return (
    <span style={{ fontSize: 16, letterSpacing: 1.6, textTransform: "uppercase", color: C.muted }}>
      {children}
    </span>
  );
}

function Badge({ score }: { score: ExitScore }) {
  const color = SCORE_COLOR[score];
  return (
    <div
      style={{
        display: "flex",
        flexShrink: 0,
        alignItems: "center",
        padding: "5px 14px",
        borderRadius: 999,
        backgroundColor: alpha(color, 0.1),
        border: `1.5px solid ${alpha(color, 0.25)}`,
        color,
        fontSize: 15,
        fontWeight: 600,
        letterSpacing: 1,
      }}
    >
      <div style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, marginRight: 8 }} />
      {score}
    </div>
  );
}

/** "Data by CoinGecko" must be on the card (brief). */
function Attribution({ prefix }: { prefix: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", color: C.muted }}>
      {prefix && <span style={{ marginRight: 8 }}>{prefix}</span>}
      <span>Data by</span>
      <span style={{ marginLeft: 6, fontWeight: 600, color: C.ink }}>CoinGecko</span>
    </div>
  );
}

function alpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}
