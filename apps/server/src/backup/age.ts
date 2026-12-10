// Backup encryption with `age` (SPEC §14.2, ADR-0025). The server only ever holds PUBLIC recipients
// (`age1...`), so a stolen disk or backup folder is unreadable; the private identity stays with the
// owner and is used offline by `seshatctl backup decrypt`. Files are the standard age format, so the
// stock `age` tool can read them too. Streams end to end: a backup is never held in memory.
import { createReadStream, createWriteStream } from 'node:fs';
import { open, readFile, rename, rm } from 'node:fs/promises';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { Decrypter, Encrypter } from 'age-encryption';
import { exists } from '../fs.js';

export class AgeError extends Error {
  override readonly name = 'AgeError';
}

/** Recipients from the env value or mounted file: whitespace or comma separated; `#` lines are comments. */
export function parseRecipients(text: string | undefined): string[] {
  if (!text) return [];
  const found = text
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith('#'))
    .flatMap((line) => line.split(/[\s,]+/))
    .filter(Boolean);
  for (const r of found) {
    try {
      new Encrypter().addRecipient(r); // parses (and so validates) the bech32 key synchronously
    } catch {
      throw new AgeError(
        'not an age public key (it starts with age1); give the recipient, never the AGE-SECRET-KEY',
      );
    }
  }
  return [...new Set(found)];
}

/** A pipeline stage that age-encrypts the stream to every recipient. */
export function encryptTo(recipients: readonly string[]) {
  return async function* (source: AsyncIterable<Uint8Array>): AsyncGenerator<Uint8Array> {
    const e = new Encrypter();
    for (const r of recipients) e.addRecipient(r);
    const out = await e.encrypt(
      Readable.toWeb(Readable.from(source)) as ReadableStream<Uint8Array>,
    );
    for await (const chunk of out) yield chunk;
  };
}

/** The `AGE-SECRET-KEY-...` lines of an identity file (age-keygen writes comments around one). */
export function parseIdentities(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('AGE-SECRET-KEY-'));
}

/** The identities of `identityFile` as a decrypter. A file without a key, or with one this build cannot read, is refused in words. */
async function decrypterFor(identityFile: string): Promise<Decrypter> {
  const identities = parseIdentities(await readFile(identityFile, 'utf8'));
  if (identities.length === 0)
    throw new AgeError(
      `${identityFile} has no AGE-SECRET-KEY line; pass the identity (private key) file`,
    );
  const d = new Decrypter();
  try {
    for (const i of identities) d.addIdentity(i);
  } catch {
    throw new AgeError(`${identityFile} holds a key this build cannot read`);
  }
  return d;
}

/** A failed read of `file`, in words that never hold a key. */
function ageFailure(file: string, e: unknown): AgeError {
  const message = e instanceof Error ? e.message : '';
  if (message.includes('no identity matched'))
    return new AgeError('this backup was encrypted for a different key than the identity file');
  return new AgeError(
    `cannot decrypt ${file}: ${message || 'not an age file, or the archive is damaged'}`,
  );
}

async function* plainChunks(file: string, d: Decrypter): AsyncGenerator<Buffer> {
  try {
    const plain = await d.decrypt(
      Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>,
    );
    for await (const chunk of Readable.fromWeb(
      plain as import('node:stream/web').ReadableStream<Uint8Array>,
    ))
      yield chunk as Buffer;
  } catch (e) {
    throw ageFailure(file, e);
  }
}

const AGE_MAGIC = 'age-encryption.org/v1';

/** Whether `file` starts like an age file (the stock header line), whatever it is called. */
export async function isAgeFile(file: string): Promise<boolean> {
  const head = Buffer.alloc(AGE_MAGIC.length);
  const fh = await open(file, 'r');
  try {
    await fh.read(head, 0, head.length, 0);
  } finally {
    await fh.close();
  }
  return head.toString('latin1') === AGE_MAGIC;
}

/**
 * The plaintext of an age file as a stream, for a reader that never wants it on disk (`seshatctl backup verify`). The identity
 * is checked now; a wrong key, a file that is not age and a damaged or cut file fail while the stream is read, as `AgeError`.
 */
export async function decryptedStream(
  file: string,
  identityFile: string,
): Promise<AsyncIterable<Buffer>> {
  return plainChunks(file, await decrypterFor(identityFile));
}

/**
 * Decrypts `file` to `out` (written next to it first, so a wrong key or a damaged archive leaves no
 * half file behind). Refuses to overwrite. The key is never printed.
 */
export async function decryptBackup(
  file: string,
  identityFile: string,
  out: string,
): Promise<void> {
  if (await exists(out)) throw new AgeError(`${out} already exists; choose another --out`);
  const chunks = await decryptedStream(file, identityFile);
  const partial = `${out}.partial`;
  try {
    await pipeline(Readable.from(chunks), createWriteStream(partial, { flags: 'wx', mode: 0o600 }));
    await rename(partial, out);
  } catch (e) {
    await rm(partial, { force: true });
    if (e instanceof AgeError) throw e;
    if (/EEXIST/.test((e as NodeJS.ErrnoException).code ?? ''))
      throw new AgeError(`${out}.partial already exists; remove it and try again`);
    throw ageFailure(file, e);
  }
}
