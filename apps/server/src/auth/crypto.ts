// The server's only randomness (P1 allow-list: apps/server/src/auth/**): session, pre-session and
// feed secrets. Nothing here selects a divinatory item.
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/** 256-bit URL-safe random token. */
export function randomToken(): string {
  return randomBytes(32).toString('base64url');
}

/** 128-bit random hex id (feed ids, temp names that must not be guessable). */
export function randomHex(bytes = 16): string {
  return randomBytes(bytes).toString('hex');
}

export function sha256Hex(value: string | Uint8Array): string {
  return createHash('sha256').update(value).digest('hex');
}

export function hmac(secret: Uint8Array, message: string): string {
  return createHmac('sha256', secret).update(message).digest('base64url');
}

/** Constant-time string comparison (both sides hashed first, so lengths never leak). */
export function safeEqual(a: string, b: string): boolean {
  return timingSafeEqual(
    createHash('sha256').update(a).digest(),
    createHash('sha256').update(b).digest(),
  );
}
