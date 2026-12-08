// Cursors that leave through MCP must not be readable. The entity list's cursor holds the real name of the last
// entity on the page, the reading and prediction cursors an exact time: base64 is no secrecy (M4 independent
// review I1). Sealed with AES-256-GCM under a key derived from the server secret. The nonce is a MAC of the
// plaintext, so nothing here needs randomness (P1) and the same cursor always seals to the same string.
import { createCipheriv, createDecipheriv, createHmac } from 'node:crypto';
import type { AppContext } from '../context.js';
import { ToolError } from './ctx.js';

const keyOf = (app: AppContext) =>
  createHmac('sha256', app.secret).update('seshatlas:mcp-cursor').digest();

export function sealCursor(app: AppContext, plain: string): string {
  const key = keyOf(app);
  const nonce = createHmac('sha256', key).update(plain).digest().subarray(0, 12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([nonce, cipher.getAuthTag(), body]).toString('base64url');
}

/** The plaintext, or undefined when the string was not sealed by this server (garbage, edited, old key). */
export function openCursor(app: AppContext, sealed: string): string | undefined {
  try {
    const raw = Buffer.from(sealed, 'base64url');
    if (raw.length < 29) return undefined;
    const decipher = createDecipheriv('aes-256-gcm', keyOf(app), raw.subarray(0, 12));
    decipher.setAuthTag(raw.subarray(12, 28));
    return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8');
  } catch {
    return undefined;
  }
}

/** A cursor the client sends back: it must be one this server sealed. */
export function openedCursor(app: AppContext, sealed: string): string {
  const plain = openCursor(app, sealed);
  if (plain === undefined) throw new ToolError('INVALID_ARGUMENT', 'The cursor is not valid.');
  return plain;
}

/** Where a page continues: the owner-side cursor of the stored page it starts in, and how many visible rows of it went out already. */
interface Paging {
  c: string | null;
  n: number;
}

/**
 * Pages over what the client may see, not over what is stored. A row that is hidden, refused by the consent gate
 * or does not match the redacted text must not turn up as a short page with a cursor: that counts things the
 * client may not know exist (M4 independent review I1). `next` is set only when one more visible row exists (or
 * the scan bound was hit). It is sealed: the stored cursors hold real names and exact times.
 */
export /*@m11*/async function pageVisible<R, V>(
  app: AppContext,
  o: { cursor: string | undefined; limit: number; maxPages: number },
  fetchPage: (
    at: string | null,
  ) =>
    | { items: R[]; next_cursor: string | null }
    | Promise<{ items: R[]; next_cursor: string | null }>,
  visible: (raw: R) => V | undefined | Promise<V | undefined>,
): Promise<{ kept: V[]; next: string | null }> {
  let at: string | null = null;
  let skip = 0;
  if (o.cursor) {
    try {
      const s = JSON.parse(openedCursor(app, o.cursor)) as Paging;
      if ((s.c !== null && typeof s.c !== 'string') || !Number.isInteger(s.n) || s.n < 0)
        throw new Error('shape');
      ({ c: at, n: skip } = s);
    } catch (e) {
      if (e instanceof ToolError) throw e;
      throw new ToolError('INVALID_ARGUMENT', 'The cursor is not valid.');
    }
  }
  const kept: V[] = [];
  let resume: Paging | undefined;
  let next: Paging | undefined;
  for (let scanned = 0; scanned < o.maxPages && !next; scanned++) {
    const page = await fetchPage(at);
    let seen = 0;
    for (const raw of page.items) {
      const v = await visible(raw);
      if (v === undefined) continue;
      seen++;
      if (seen <= skip) continue;
      if (kept.length >= o.limit) {
        next = resume; // one more visible row exists: carry on after the last one sent
        break;
      }
      kept.push(v);
      resume = { c: at, n: seen };
    }
    skip = 0;
    if (next || !page.next_cursor) break;
    at = page.next_cursor;
    // the scan bound was reached with nothing left to say: carry on from the next stored page
    if (scanned === o.maxPages - 1) next = { c: at, n: 0 };
  }
  return { kept, next: next ? sealCursor(app, JSON.stringify(next)) : null };
}
