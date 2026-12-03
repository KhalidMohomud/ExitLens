// Solana address validation: base58 that decodes to exactly 32 bytes.
// No dependencies, safe to use on the server and in the browser.

const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const INDEX = new Map([...ALPHABET].map((c, i) => [c, i]));
const B58 = BigInt(58);
const BYTE = BigInt(0xff);
const EIGHT = BigInt(8);
const ZERO = BigInt(0);

/** Decode a base58 string, or return null if it has an invalid character. */
export function base58Decode(input: string): Uint8Array | null {
  if (input.length === 0) return null;

  let n = ZERO;
  for (const ch of input) {
    const digit = INDEX.get(ch);
    if (digit === undefined) return null;
    n = n * B58 + BigInt(digit);
  }

  const bytes: number[] = [];
  while (n > ZERO) {
    bytes.push(Number(n & BYTE));
    n >>= EIGHT;
  }
  // Each leading "1" stands for a leading zero byte.
  for (const ch of input) {
    if (ch !== "1") break;
    bytes.push(0);
  }
  return Uint8Array.from(bytes.reverse());
}

/** True if `address` is a well-formed Solana public key (32 bytes, base58). */
export function isSolanaAddress(address: string): boolean {
  if (address.length < 32 || address.length > 44) return false;
  return base58Decode(address)?.length === 32;
}
