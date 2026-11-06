// Canonical key registry (SPEC §5.5). Canonical keys align statistics across decks of one method.

const TWO = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => String(from + i).padStart(2, '0')).join('|');

const ELDER = [
  'fehu',
  'uruz',
  'thurisaz',
  'ansuz',
  'raidho',
  'kenaz',
  'gebo',
  'wunjo',
  'hagalaz',
  'nauthiz',
  'isa',
  'jera',
  'eihwaz',
  'perthro',
  'algiz',
  'sowilo',
  'tiwaz',
  'berkano',
  'ehwaz',
  'mannaz',
  'laguz',
  'ingwaz',
  'dagaz',
  'othala',
  'blank',
].join('|');

/**
 * Built-in methods. `null` = the method has no canonical keys by default (oracle decks opt in with
 * `canonical_system`). Methods not listed own their namespace: keys must start with `<method>:`.
 */
const REGISTRY: Record<string, RegExp | null> = {
  tarot: new RegExp(
    `^tarot:(?:major:(?:${TWO(0, 21)})|(?:wands|cups|swords|pentacles):(?:${TWO(1, 10)}|page|knight|queen|king))$`,
  ),
  // Extra cards (second Man/Woman) take a `b` suffix: lenormand:28b.
  lenormand: new RegExp(`^lenormand:(?:${TWO(1, 36)})b?$`),
  runes: new RegExp(`^rune:(?:elder:(?:${ELDER})|(?:younger|anglo):[a-z0-9][a-z0-9-]*)$`),
  'playing-cards':
    /^playing:(?:(?:hearts|diamonds|clubs|spades):(?:a|[2-9]|10|j|q|k)|joker:(?:red|black))$/,
  iching: new RegExp(`^iching:hex:(?:${TWO(1, 64)})$`),
  oracle: null,
};

const SHAPE = /^[a-z][a-z0-9-]*:[a-z0-9][a-z0-9-]*(?::[a-z0-9][a-z0-9-]*)*$/;

/**
 * Whether `key` is a valid canonical key for `method` (a deck's `canonical_system ?? system`).
 * Built-in methods use the SPEC §5.5 registry; `oracle` has none; any other method id accepts
 * well-formed keys in its own namespace (`<method>:...`).
 */
export function isValidCanonicalKey(method: string, key: string): boolean {
  if (Object.hasOwn(REGISTRY, method)) return REGISTRY[method]?.test(key) ?? false;
  return SHAPE.test(key) && key.startsWith(`${method}:`);
}

/** Example key for messages. */
export function canonicalExample(method: string): string | undefined {
  return {
    tarot: '`tarot:major:00`, `tarot:cups:03`, `tarot:swords:queen`',
    lenormand: '`lenormand:01` ... `lenormand:36`, `lenormand:28b`',
    runes: '`rune:elder:fehu`, `rune:elder:blank`',
    'playing-cards': '`playing:hearts:q`, `playing:joker:red`',
    iching: '`iching:hex:01` ... `iching:hex:64`',
  }[method];
}
