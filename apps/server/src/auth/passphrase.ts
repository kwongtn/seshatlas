// Argon2id passphrase hashing (docs/IMPLEMENTATION.md §6). Default cost is RFC 9106's second
// recommended setting scaled to one lane (64 MiB, t=3); tests pass a cheap cost.
import { hash, verify } from '@node-rs/argon2';

export interface ArgonCost {
  memoryCost: number;
  timeCost: number;
  parallelism: number;
}

export const DEFAULT_ARGON_COST: ArgonCost = { memoryCost: 65_536, timeCost: 3, parallelism: 1 };

export function hashPassphrase(passphrase: string, cost: ArgonCost): Promise<string> {
  return hash(passphrase.normalize('NFC'), cost);
}

/** False for a mismatch or a malformed stored hash; never throws for bad input. */
export async function verifyPassphrase(stored: string, passphrase: string): Promise<boolean> {
  try {
    return await verify(stored, passphrase.normalize('NFC'));
  } catch {
    return false;
  }
}
