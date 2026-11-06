// Helpers for rendering Markdown from people and models as Svelte elements (never as HTML).
import { Lexer, type TokensList } from 'marked';

let decoder: HTMLTextAreaElement | undefined;
// Only complete references count (CommonMark): `&copy` without `;` stays literal text.
const REFERENCE = /&(?:#\d{1,7}|#[xX][\da-fA-F]{1,6}|[A-Za-z][A-Za-z\d]{1,31});/g;

function decodeOne(ref: string): string {
  decoder ??= document.createElement('textarea');
  // A textarea's content is RCDATA: markup stays text, nothing is parsed into elements or loaded.
  decoder.innerHTML = ref;
  const out = decoder.value;
  // Every real reference decodes to at most two UTF-16 units; more means the browser decoded only a
  // legacy prefix (`&notit;` -> `¬it;`), which CommonMark keeps as text.
  return out.length <= 2 ? out : ref;
}

/**
 * Decodes character references (`&amp;`, `&copy;`, `&#169;`) as CommonMark does. marked keeps named
 * ones encoded in text, link and title fields.
 */
export function decodeEntities(s: string): string {
  return s.includes('&') ? s.replace(REFERENCE, decodeOne) : s;
}

const LINK_PROTOCOLS = new Set(['http:', 'https:', 'mailto:']);
const IMAGE_PROTOCOLS = new Set(['http:', 'https:']);

/**
 * The normalised URL when `raw` is an absolute http, https or mailto URL, else null (the link then
 * renders as text). References are decoded first (unless the destination is literal, as in
 * autolinks), so `&#106;avascript:` is caught; the browser's URL parser decides the scheme, so case,
 * whitespace and control characters cannot hide it.
 */
export function safeHref(
  raw: string,
  {
    literal = false,
    protocols = LINK_PROTOCOLS,
  }: { literal?: boolean; protocols?: ReadonlySet<string> } = {},
): string | null {
  try {
    const url = new URL((literal ? raw : decodeEntities(raw)).trim());
    return protocols.has(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

export const safeImageHref = (raw: string) => safeHref(raw, { protocols: IMAGE_PROTOCOLS });

/** GitHub-flavoured Markdown tokens; local options, so no global `marked.use()` can change them. */
export function lex(source: string): TokensList {
  return Lexer.lex(source, { gfm: true, breaks: false });
}
