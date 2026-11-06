// Links into the browse screens. A card key (`tarot:cups:03`), card ref (`rws-1909/cups-03`) or pack
// ref (`kwongtn/rws-personal@0.3.0`) is one path segment: `resolve` does not encode, so we do.
import { encodeQuery } from '@seshatlas/core';
import { resolve } from '$app/paths';

type Query = Record<string, string | undefined>;

export function cardHref(card: string, query: Query = {}): string {
  return resolve('/cards/[card]', { card: encodeURIComponent(card) }) + encodeQuery(query);
}

export function deckHref(ref: string): string {
  return resolve('/library/decks/[ref]', { ref: encodeURIComponent(ref) });
}

export function spreadHref(ref: string): string {
  return resolve('/library/spreads/[ref]', { ref: encodeURIComponent(ref) });
}

/** `rws-1909@1.0.0` → `rws-1909` (pack ids never contain `@`). */
export function packId(ref: string): string {
  const at = ref.indexOf('@');
  return at < 0 ? ref : ref.slice(0, at);
}
