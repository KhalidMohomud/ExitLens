import "server-only";
import { rpc } from "./rpc";

export const WSOL_MINT = "So11111111111111111111111111111111111111112";
const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const LAMPORTS_PER_SOL = 1_000_000_000;

export type Holding = {
  mint: string;
  /** Human amount, decimals applied. */
  balance: number;
  decimals: number;
  program: "native" | "spl-token" | "token-2022";
  /** At least one of the wallet's accounts for this mint is frozen: it cannot be sold. */
  frozen: boolean;
};

export type WalletBalances = {
  address: string;
  /** One entry per mint. Native SOL and wrapped SOL are merged under WSOL_MINT. */
  holdings: Holding[];
  /** Accounts that look like NFTs (decimals 0, amount 1). Not priced. */
  nftsIgnored: number;
};

type ParsedTokenAccount = {
  account: {
    data: {
      parsed?: {
        info?: {
          mint?: string;
          state?: string;
          tokenAmount?: { amount: string; decimals: number; uiAmountString?: string };
        };
      };
    };
  };
};

/** Read-only: SOL, SPL Token and Token-2022 balances of a wallet. */
export async function getWalletBalances(address: string): Promise<WalletBalances> {
  const config = { encoding: "jsonParsed", commitment: "confirmed" };
  const [lamports, splAccounts, t22Accounts] = await Promise.all([
    rpc<{ value: number }>("getBalance", [address, { commitment: "confirmed" }]),
    rpc<{ value: ParsedTokenAccount[] }>("getTokenAccountsByOwner", [
      address,
      { programId: TOKEN_PROGRAM },
      config,
    ]),
    rpc<{ value: ParsedTokenAccount[] }>("getTokenAccountsByOwner", [
      address,
      { programId: TOKEN_2022_PROGRAM },
      config,
    ]),
  ]);

  const byMint = new Map<string, Holding>();
  const add = (h: Holding) => {
    const existing = byMint.get(h.mint);
    if (existing) {
      existing.balance += h.balance;
      existing.frozen ||= h.frozen;
    } else {
      byMint.set(h.mint, { ...h });
    }
  };

  if (lamports.value > 0) {
    add({
      mint: WSOL_MINT,
      balance: lamports.value / LAMPORTS_PER_SOL,
      decimals: 9,
      program: "native",
      frozen: false,
    });
  }

  let nftsIgnored = 0;
  const readAccounts = (accounts: ParsedTokenAccount[], program: Holding["program"]) => {
    for (const { account } of accounts) {
      const info = account.data.parsed?.info;
      const amount = info?.tokenAmount;
      if (!info?.mint || !amount || BigInt(amount.amount) === BigInt(0)) continue;
      if (amount.decimals === 0 && amount.amount === "1") {
        nftsIgnored++;
        continue;
      }
      add({
        mint: info.mint,
        // uiAmountString honours Token-2022 scaled/interest-bearing amounts.
        balance: Number(amount.uiAmountString ?? Number(amount.amount) / 10 ** amount.decimals),
        decimals: amount.decimals,
        program,
        frozen: info.state === "frozen",
      });
    }
  };
  readAccounts(splAccounts.value, "spl-token");
  readAccounts(t22Accounts.value, "token-2022");

  return { address, holdings: [...byMint.values()], nftsIgnored };
}
