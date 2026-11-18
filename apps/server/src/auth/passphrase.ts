// Argon2id passphrase hashing (docs/IMPLEMENTATION.md §6). Default cost is RFC 9106's second
// recommended setting scaled to one lane (64 MiB, t=3); tests pass a cheap cost.
import { hash, verify } from '@node-rs/argon2';

export interface ArgonCost {
  memoryCost: number;
  timeCost: number;
  parallelism: number;
}

export const DEFAULT_ARGON_COST: ArgonCost = { memoryCost: 65_536, timeCost: 3, parallelism: 1 };

/** At most `limit` tasks at once; the rest wait their turn in the order they asked. */
export class Semaphore {
  private active = 0;
  private readonly waiting: (() => void)[] = [];

  constructor(private readonly limit: number) {}

  async run<T>(task: () => Promise<T>): Promise<T> {
    if (this.active >= this.limit) await new Promise<void>((go) => this.waiting.push(go));
    else this.active += 1;
    try {
      return await task();
    } finally {
      const next = this.waiting.shift();
      if (next)
        next(); // the slot passes on without being freed
      else this.active -= 1;
    }
  }
}

/** Two 64 MiB hashes at once is the most this process spends on logins (MU.1, T13). */
export const ARGON_PARALLEL = 2;
const gate = new Semaphore(ARGON_PARALLEL);

export function hashPassphrase(passphrase: string, cost: ArgonCost): Promise<string> {
  return gate.run(() => hash(passphrase.normalize('NFC'), cost));
}

/** False for a mismatch or a malformed stored hash; never throws for bad input. */
export function verifyPassphrase(stored: string, passphrase: string): Promise<boolean> {
  return gate.run(async () => {
    try {
      return await verify(stored, passphrase.normalize('NFC'));
    } catch {
      return false;
    }
  });
}

/**
 * What an unknown username is checked against, so that the time of "no such account" matches "wrong passphrase" (T3). It is an
 * Argon2id hash at the default cost of a passphrase nobody has; nothing can log in with it because no account holds it.
 */
export const DUMMY_HASH =
  '$argon2id$v=19$m=65536,t=3,p=1$Oej09Bbp4L6LL7IPYp5C/w$adpvj/K9cAsToMlEYI2yCdri/yCEJs6jDDKZjpcbOI0';

/** The check an unknown or disabled account gets instead of a real one; always false. */
export async function verifyDummy(passphrase: string): Promise<false> {
  await verifyPassphrase(DUMMY_HASH, passphrase);
  return false;
}
