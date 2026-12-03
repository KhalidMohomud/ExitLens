import "server-only";
import { WSOL_MINT } from "./mints";
import { rpc } from "./rpc";

const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const LAMPORTS_PER_SOL = 1_000_000_000;

export type Holding = {
  mint: string;
  /** Human amount, decimals applied. */
  balance: number;
  decimals: number;
  program: "native" | "spl-token" | "token-2022";
  /**
   * Part of `balance` sitting in frozen token accounts: it cannot be moved, so
   * cannot be sold. A wallet can hold several accounts for one mint, and only
   * some of them may be frozen.
   */
  frozenBalance: number;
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
      existing.frozenBalance += h.frozenBalance;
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
      frozenBalance: 0,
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
      // uiAmountString honours Token-2022 scaled/interest-bearing amounts.
      const balance = Number(amount.uiAmountString ?? Number(amount.amount) / 10 ** amount.decimals);
      add({
        mint: info.mint,
        balance,
        decimals: amount.decimals,
        program,
        frozenBalance: info.state === "frozen" ? balance : 0,
      });
    }
  };
  readAccounts(splAccounts.value, "spl-token");
  readAccounts(t22Accounts.value, "token-2022");

  return { address, holdings: [...byMint.values()], nftsIgnored };
}
