// The person's recently used cards per deck (the chooser's "recent" row, SPEC §8.2), on this device.
import { readJson, writeJson } from '../storage.js';

const MAX = 12;
const key = (deckId: string) => `recent:${deckId}`;

export function recentCards(deckId: string): string[] {
  const list = readJson<unknown>(key(deckId));
  return Array.isArray(list)
    ? list.filter((x): x is string => typeof x === 'string').slice(0, MAX)
    : [];
}

export function rememberCards(deckId: string, cardRefs: readonly string[]): void {
  const next = [...new Set([...[...cardRefs].reverse(), ...recentCards(deckId)])].slice(0, MAX);
  writeJson(key(deckId), next);
}
