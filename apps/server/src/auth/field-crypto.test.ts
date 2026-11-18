import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decryptField, encryptField, FieldDecryptError, parseFieldKey } from './field-crypto.js';

const key = randomBytes(32);
const PREFIX = 'enc:v1:';
const bytesOf = (stored: string) => Buffer.from(stored.slice(PREFIX.length), 'base64');
const storedOf = (bytes: Buffer) => PREFIX + bytes.toString('base64');

describe('field crypto', () => {
  it('round-trips text, including empty, long and non-Latin', () => {
    for (const text of ['alex@example.com', '', '李小龙 +60 12-345 6789', 'x'.repeat(2000)])
      expect(decryptField(key, encryptField(key, text))).toBe(text);
  });

  it('stores iv(12) | ciphertext | tag(16) after the enc:v1: prefix', () => {
    const stored = encryptField(key, 'hello');
    expect(stored.startsWith(PREFIX)).toBe(true);
    expect(bytesOf(stored).length).toBe(12 + Buffer.byteLength('hello') + 16);
    expect(stored).not.toContain('hello');
  });

  it('uses a fresh IV per call', () => {
    const a = encryptField(key, 'same');
    const b = encryptField(key, 'same');
    expect(a).not.toBe(b);
    expect(bytesOf(a).subarray(0, 12)).not.toEqual(bytesOf(b).subarray(0, 12));
  });

  it('detects a tampered value in the iv, the ciphertext and the tag', () => {
    const raw = bytesOf(encryptField(key, 'hello'));
    for (const at of [0, 12, raw.length - 1]) {
      const bad = Buffer.from(raw);
      bad[at] = (bad[at] ?? 0) ^ 0x01;
      expect(() => decryptField(key, storedOf(bad))).toThrow(FieldDecryptError);
    }
  });

  it('rejects a truncated value, a plain value and the wrong key', () => {
    const stored = encryptField(key, 'hello');
    expect(() => decryptField(key, storedOf(bytesOf(stored).subarray(0, 20)))).toThrow(
      FieldDecryptError,
    );
    expect(() => decryptField(key, PREFIX)).toThrow(FieldDecryptError);
    expect(() => decryptField(key, 'alex@example.com')).toThrow(FieldDecryptError);
    expect(() => decryptField(randomBytes(32), stored)).toThrow(FieldDecryptError);
  });
});

describe('parseFieldKey', () => {
  it('accepts 32 bytes of base64 (padded or not) and treats an absent key as none', () => {
    const b64 = key.toString('base64');
    expect(parseFieldKey(b64)?.equals(key)).toBe(true);
    expect(parseFieldKey(` ${b64.replace(/=$/, '')}\n`)?.equals(key)).toBe(true);
    expect(parseFieldKey(undefined)).toBeNull();
    expect(parseFieldKey('')).toBeNull();
    expect(parseFieldKey('  ')).toBeNull();
  });

  it('rejects a malformed key without repeating it', () => {
    const secret = randomBytes(16).toString('base64'); // 16 bytes, not 32
    for (const bad of [secret, 'not base64 at all!', randomBytes(33).toString('base64'), 'AAAA']) {
      let message = '';
      try {
        parseFieldKey(bad);
      } catch (e) {
        message = (e as Error).message;
      }
      expect(message).not.toBe('');
      expect(message).not.toContain(bad);
    }
  });
});
