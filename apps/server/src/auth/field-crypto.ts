// Field encryption (SPEC §14.4, docs/handoffs/m9-contracts.md section 4, ADR-0115): AES-256-GCM for the one encrypted
// field, `client.contact`. The key is `SESHATLAS_FIELD_KEY` (32 bytes, base64); it is never logged, never stored in the
// database, the mirror or a backup. A stored value is `enc:v1:` + base64 of iv (12) | ciphertext | tag (16). The IV comes
// from node:crypto, a fresh one per call (identifying and sealing, never choosing a divinatory item: P1).
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ENCRYPTED_FIELD_PREFIX } from '@seshatlas/core';

const ALGORITHM = 'aes-256-gcm';
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
/** A 32-byte key as base64 is 43 characters plus one `=` of padding. */
const KEY_PATTERN = /^[A-Za-z0-9+/]{43}=?$/;

/** The stored value is not a valid envelope, or the key or the data is wrong. The UI shows the field as locked. */
export class FieldDecryptError extends Error {
  override readonly name = 'FieldDecryptError';
}

/**
 * `SESHATLAS_FIELD_KEY` as 32 bytes, or `null` when it is not set. A value that is not 32 bytes of base64 throws with a
 * plain message that never repeats the value.
 */
export function parseFieldKey(value: string | undefined): Buffer | null {
  const text = value?.trim();
  if (!text) return null;
  if (!KEY_PATTERN.test(text))
    throw new Error(
      'must be 32 random bytes as base64 (44 characters); generate one with: openssl rand -base64 32',
    );
  const key = Buffer.from(text, 'base64');
  if (key.length !== KEY_BYTES) throw new Error('must decode to exactly 32 bytes');
  return key;
}

export function encryptField(key: Buffer, plaintext: string): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, key, iv);
  const sealed = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return `${ENCRYPTED_FIELD_PREFIX}${Buffer.concat([iv, sealed, cipher.getAuthTag()]).toString('base64')}`;
}

export function decryptField(key: Buffer, stored: string): string {
  if (!stored.startsWith(ENCRYPTED_FIELD_PREFIX))
    throw new FieldDecryptError('not an enc:v1 value');
  const raw = Buffer.from(stored.slice(ENCRYPTED_FIELD_PREFIX.length), 'base64');
  if (raw.length < IV_BYTES + TAG_BYTES) throw new FieldDecryptError('the value is too short');
  try {
    const decipher = createDecipheriv(ALGORITHM, key, raw.subarray(0, IV_BYTES));
    decipher.setAuthTag(raw.subarray(raw.length - TAG_BYTES));
    return Buffer.concat([
      decipher.update(raw.subarray(IV_BYTES, raw.length - TAG_BYTES)),
      decipher.final(),
    ]).toString('utf8');
  } catch (e) {
    throw new FieldDecryptError('wrong key or damaged value', { cause: e });
  }
}
