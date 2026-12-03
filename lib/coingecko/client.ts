import "server-only";
import { getCoinGeckoConfig } from "./config";

const TIMEOUT_MS = 10_000;
const MAX_RETRIES = 3;
const BASE_BACKOFF_MS = 1_000;
const MAX_RETRY_AFTER_MS = 30_000;

/** Running totals for this server instance, for diagnostics. */
export const cgStats = { requests: 0, retries: 0 };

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
 * Retries 429 and 5xx with exponential backoff (honouring Retry-After),
 * and network errors. Server only: the key never reaches the browser.
 */
export async function cgFetch<T>(path: string): Promise<T> {
  const { baseUrl, keyHeader, apiKey } = getCoinGeckoConfig();
  if (!apiKey) {
    throw new CoinGeckoError("COINGECKO_API_KEY is not set", 0, path);
  }

  for (let attempt = 0; ; attempt++) {
    const canRetry = attempt < MAX_RETRIES;
    cgStats.requests++;

    let res: Response;
    try {
      res = await fetch(`${baseUrl}${path}`, {
        headers: { accept: "application/json", [keyHeader]: apiKey },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      if (canRetry) {
        await retryPause(backoffMs(attempt));
        continue;
      }
      const reason = err instanceof Error && err.name === "TimeoutError" ? "timed out" : "network error";
      throw new CoinGeckoError(`CoinGecko request ${reason}`, 0, path);
    }

    if ((res.status === 429 || res.status >= 500) && canRetry) {
      await res.body?.cancel();
      await retryPause(retryAfterMs(res) ?? backoffMs(attempt));
      continue;
    }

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
}

function backoffMs(attempt: number): number {
  return BASE_BACKOFF_MS * 2 ** attempt + Math.random() * 250;
}

function retryAfterMs(res: Response): number | null {
  const seconds = Number(res.headers.get("retry-after"));
  return Number.isFinite(seconds) && seconds > 0
    ? Math.min(seconds * 1000, MAX_RETRY_AFTER_MS)
    : null;
}

function retryPause(ms: number): Promise<void> {
  cgStats.retries++;
  return new Promise((resolve) => setTimeout(resolve, ms));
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
