import "server-only";

const PUBLIC_RPC_URL = "https://api.mainnet-beta.solana.com";
const TIMEOUT_MS = 15_000;
const RETRY_DELAYS_MS = [500, 1500]; // on 429 / 5xx

export type RpcProvider = "helius" | "public";

/** Helius when HELIUS_API_KEY is set, otherwise the public (rate-limited) RPC. */
export function getRpcConfig(): { provider: RpcProvider; url: string } {
  const key = process.env.HELIUS_API_KEY?.trim();
  return key
    ? {
        provider: "helius",
        url: `https://mainnet.helius-rpc.com/?api-key=${encodeURIComponent(key)}`,
      }
    : { provider: "public", url: PUBLIC_RPC_URL };
}

export class RpcError extends Error {
  constructor(
    message: string,
    readonly code?: number,
  ) {
    super(message);
    this.name = "RpcError";
  }
}

/**
 * One Solana JSON-RPC call. Errors never include the RPC URL, because the
 * Helius URL carries the API key.
 */
export async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  const { url } = getRpcConfig();
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params });

  for (let attempt = 0; ; attempt++) {
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch (err) {
      const reason = err instanceof Error && err.name === "TimeoutError" ? "timed out" : "network error";
      throw new RpcError(`RPC ${method} ${reason}`);
    }

    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < RETRY_DELAYS_MS.length) {
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
      continue;
    }
    if (!res.ok) throw new RpcError(`RPC ${method} HTTP ${res.status}`, res.status);

    const json = (await res.json()) as {
      result?: T;
      error?: { code: number; message: string };
    };
    if (json.error) {
      throw new RpcError(`RPC ${method}: ${json.error.message}`, json.error.code);
    }
    return json.result as T;
  }
}
