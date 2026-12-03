import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import type { ReactElement } from "react";
import { getScan } from "@/lib/scan-cache";
import { cardFilename, shareCard } from "@/lib/share-card";
import { isSolanaAddress } from "@/lib/solana/address";
import { BrandImage, CARD_SIZE, CardImage } from "./card-image";

type Font = { name: string; data: Buffer; weight: 400 | 600; style: "normal" };

let fonts: Promise<Font[]> | undefined;

/** Geist, as on the page (OFL, assets/fonts). Read once per server instance. */
function loadFonts(): Promise<Font[]> {
  fonts ??= Promise.all([
    readFile(join(process.cwd(), "assets/fonts/Geist-Regular.ttf")),
    readFile(join(process.cwd(), "assets/fonts/Geist-SemiBold.ttf")),
    readFile(join(process.cwd(), "assets/fonts/GeistMono-Regular.ttf")),
    readFile(join(process.cwd(), "assets/fonts/GeistMono-SemiBold.ttf")),
  ]).then(([sans, sansSemi, mono, monoSemi]) => [
    { name: "Geist", data: sans, weight: 400, style: "normal" },
    { name: "Geist", data: sansSemi, weight: 600, style: "normal" },
    { name: "Geist Mono", data: mono, weight: 400, style: "normal" },
    { name: "Geist Mono", data: monoSemi, weight: 600, style: "normal" },
  ]);
  fonts.catch(() => (fonts = undefined)); // retry on the next request
  return fonts;
}

/**
 * GET /api/card?address=<wallet>[&download=1]
 * The share card as a 1200×630 PNG: also the social preview for /?address=.
 * Reuses the 60s scan cache, so a card right after a scan costs no API calls.
 * Without an address it returns the plain ExitLens card.
 */
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const address = params.get("address")?.trim() ?? "";
  const download = params.get("download") === "1";

  if (!address) return render(<BrandImage />, "public, max-age=3600, s-maxage=86400");
  if (!isSolanaAddress(address)) {
    return Response.json({ error: "That is not a valid Solana address" }, { status: 400 });
  }

  let card;
  try {
    card = shareCard((await getScan(address)).result);
  } catch (err) {
    console.error("card scan failed:", err instanceof Error ? err.message : err);
    // A download asked for this wallet's numbers: say it failed. A link
    // preview still gets a card, just not a stale or invented one.
    if (download) {
      return Response.json({ error: "The scan failed. Try again in a minute." }, { status: 502 });
    }
    return render(<BrandImage />, "no-store");
  }

  return render(
    <CardImage card={card} />,
    // Crawlers and repeat downloads within a few minutes reuse the image.
    "public, max-age=60, s-maxage=300",
    download ? `attachment; filename="${cardFilename(address)}"` : undefined,
  );
}

async function render(element: ReactElement, cacheControl: string, disposition?: string) {
  const headers: Record<string, string> = { "cache-control": cacheControl };
  if (disposition) headers["content-disposition"] = disposition;
  return new ImageResponse(element, { ...CARD_SIZE, fonts: await loadFonts(), headers });
}
