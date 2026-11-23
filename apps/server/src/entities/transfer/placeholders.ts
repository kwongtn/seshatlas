// Placeholder ids of an entity-transfer export (ET, ADR-0117): the stub that stands in for a related entry R when the
// root entry is exported. Derived, not drawn: an HMAC of the two ids under the install's secret (a purpose label, as the
// purge placeholder and the ICS token are, ADR-0007). The same data gives the same stub on this instance, so a second
// export finds the stub a first import made, and nothing of R's id can be recomputed without the secret.
import { hmac, sha256Hex } from '../../auth/crypto.js';

const PURPOSE = 'transfer-placeholder:v1';

/** A valid UUID (version 8, RFC 9562 variant) built from a hash: `Id` accepts it. */
export function placeholderId(secret: Uint8Array, rootId: string, relatedId: string): string {
  const h = sha256Hex(
    `${hmac(secret, PURPOSE)}:${rootId.toLowerCase()}:${relatedId.toLowerCase()}`,
  );
  const variant = ((Number.parseInt(h.charAt(16), 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-8${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
