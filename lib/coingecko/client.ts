import "server-only";
import { getCoinGeckoConfig } from "./config";

const TIMEOUT_MS = 10_000;

export class CoinGeckoError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly path: string,
  ) {
    super(message);
    this.name = "CoinGeckoError";
  }
}

/**
 * GET a CoinGecko API path (e.g. "/ping") with the server-side key.
 * Server only: the key never reaches the browser.
 */
export async function cgFetch<T>(path: string): Promise<T> {
  const { baseUrl, keyHeader, apiKey } = getCoinGeckoConfig();
  if (!apiKey) {
    throw new CoinGeckoError("COINGECKO_API_KEY is not set", 0, path);
  }

  const res = await fetch(`${baseUrl}${path}`, {
    headers: { accept: "application/json", [keyHeader]: apiKey },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

  if (!res.ok) {
    const detail = await readErrorMessage(res);
    throw new CoinGeckoError(
      `CoinGecko ${res.status}${detail ? `: ${detail}` : ""}`,
      res.status,
      path,
    );
  }
  return (await res.json()) as T;
}

/** CoinGecko errors come as {status:{error_message}} or {error}. */
async function readErrorMessage(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as {
      status?: { error_message?: string };
      error?: string | { message?: string };
    };
    const message =
      body.status?.error_message ??
      (typeof body.error === "string" ? body.error : body.error?.message);
    return message ? String(message).slice(0, 200) : "";
  } catch {
    return "";
  }
}
