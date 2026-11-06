// Token, code and client-secret generation (ADR-0021). The only randomness in the OAuth server; it
// never selects anything divinatory (P1). Everything is 256-bit (128-bit for public client ids) and
// stored only as a SHA-256 hash.
import { createHash, randomBytes } from 'node:crypto';

export type SecretKind = 'access' | 'refresh' | 'pat' | 'code' | 'client_secret' | 'request';

/** The prefixes make leaked values easy to recognise (secret scanners) and impossible to mix up. */
const PREFIX: Record<SecretKind, string> = {
  access: 'sla',
  refresh: 'slr',
  pat: 'slp',
  code: 'slc',
  client_secret: 'sls',
  request: 'req',
};

export function newSecret(kind: SecretKind): string {
  return `${PREFIX[kind]}_${randomBytes(32).toString('base64url')}`;
}

/** The public `client_id` (not a secret): 128 random bits. */
export function newClientId(): string {
  return `mcp_${randomBytes(16).toString('base64url')}`;
}

/** The id of a grant (an internal handle, never sent to a client). */
export function newGrantId(): string {
  return randomBytes(16).toString('hex');
}

/** RFC 7636 section 4.2: `BASE64URL(SHA256(verifier))`. */
export function s256(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url');
}

/** RFC 7636 section 4.1 and 4.2 grammars. */
export const VERIFIER_RE = /^[A-Za-z0-9\-._~]{43,128}$/;
export const CHALLENGE_RE = /^[A-Za-z0-9\-_]{43}$/;
