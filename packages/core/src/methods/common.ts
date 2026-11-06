// Shared by the adapters: resolving a reading against pack data, and the checks every card method
// makes. Pure; the caller passes the data in.
import type { BundleCard } from '../bundle/input.js';
import { parseCardRef } from '../domain/common.js';
import { deriveOrientation, NO_ORIENTATION, orientationModelFor } from '../orientation/index.js';
import type { DeckManifest, Lenient, SpreadManifest } from '../packs/types.js';
import { expandSpread } from '../spreads/expand.js';
import type {
  AdapterContext,
  AdapterSpread,
  FactPlacement,
  MethodData,
  ReadingLike,
  ValidationIssue,
  ValidationResult,
} from './types.js';

/** Counts in first-appearance order (Map keeps insertion order). */
export function counter() {
  const m = new Map<string, number>();
  return { add: (k: string) => m.set(k, (m.get(k) ?? 0) + 1), rows: () => [...m] };
}

export const countsText = (rows: readonly [string, number][]) =>
  rows.map(([k, n]) => `${k} ${n}`).join(', ');

/** Orientation keys of position cards whose model has orientations, first appearance. */
export function orientationCounts(positions: readonly FactPlacement[]) {
  const c = counter();
  for (const p of positions) {
    const type = p.orientation_model.type;
    if (type === 'binary' || type === 'banded') c.add(p.orientation_key);
  }
  return c.rows().map(([key, count]) => ({ key, count }));
}

/** `Reversed: 1 of 7.` or `Orientations: a 1, b 2.` (empty when no card has orientations). */
export function orientationSentence(rows: readonly { key: string; count: number }[]): string {
  const total = rows.reduce((n, r) => n + r.count, 0);
  if (!total) return '';
  return rows.every((r) => r.key === 'upright' || r.key === 'reversed')
    ? `Reversed: ${rows.find((r) => r.key === 'reversed')?.count ?? 0} of ${total}.`
    : `Orientations: ${countsText(rows.map((r) => [r.key, r.count]))}.`;
}

export const positionCards = (placements: readonly FactPlacement[]) =>
  placements.filter((p) => p.role === 'position');

/** Closes every non-tarot section: the line the person (and the model) can rely on. */
export const factsNote = (source: 'draw' | 'cast' = 'draw') =>
  `Derived from the recorded ${source}; facts only, no interpretation.`;

export const ISSUE = (
  severity: ValidationIssue['severity'],
  code: string,
  pointer: string,
  message: string,
): ValidationIssue => ({ severity, code, pointer, message });

export const result = (issues: ValidationIssue[]): ValidationResult => ({
  ok: !issues.some((i) => i.severity === 'error'),
  issues,
});

/** A spread manifest as `AdapterContext.spread` wants it (grid cells, houses, `line-N` expanded). */
export function adapterSpread(
  spread: Lenient<SpreadManifest>,
  options: { cardCount?: number } = {},
): AdapterSpread {
  return {
    id: spread.id,
    systems: spread.systems,
    allow_extra_cards: spread.allow_extra_cards ?? true,
    min_cards: spread.min_cards,
    max_cards: spread.max_cards,
    positions: expandSpread(spread, options).map((p) => ({
      key: p.key,
      order: p.order,
      row: p.row,
      col: p.col,
      house: p.house,
      x: p.x,
      y: p.y,
      allow_stack: p.allow_stack,
    })),
  };
}

/**
 * Method-pack data files (`LoadedMethod.data`, keyed by file) as one object: each file's top-level
 * arrays are concatenated under their key in file-name order; `schema` and `method` are dropped.
 */
export function mergeMethodData(files: Readonly<Record<string, unknown>>): MethodData {
  // A Map, so a data file with a key such as `constructor` or `__proto__` cannot reach Object.prototype.
  const out = new Map<string, unknown[]>();
  for (const ref of Object.keys(files).sort()) {
    const doc = files[ref];
    if (!doc || typeof doc !== 'object' || Array.isArray(doc)) continue;
    for (const [k, v] of Object.entries(doc)) {
      if (Array.isArray(v) && k !== '__proto__') out.set(k, [...(out.get(k) ?? []), ...v]);
    }
  }
  return Object.fromEntries(out);
}

/** The deck of a card ref's deck id; own entries only (`constructor/01` names no deck). */
const deckOf = (ctx: AdapterContext, id: string) =>
  Object.hasOwn(ctx.decks, id) ? ctx.decks[id] : undefined;

/** Placements with their card data and effective orientation model, in table order. */
export function resolvePlacements(reading: ReadingLike, ctx: AdapterContext): FactPlacement[] {
  const cardMaps = new Map<string, Map<string, Lenient<DeckManifest>['cards'][number]>>();
  const rank = new Map(ctx.spread?.positions.map((p) => [p.key, p.order]));
  const out = reading.placements.map((p) => {
    const { deck_id, card_key } = parseCardRef(p.card_ref);
    const deck = deckOf(ctx, deck_id);
    let cards = cardMaps.get(deck_id);
    if (deck && !cards) {
      cards = new Map(deck.cards.map((c) => [c.key, c]));
      cardMaps.set(deck_id, cards);
    }
    const raw = cards?.get(card_key);
    const card: BundleCard | null =
      deck && raw
        ? {
            key: raw.key,
            canonical: raw.canonical ?? null,
            name: raw.name,
            default_locale: deck.default_locale ?? null,
            arcana: raw.arcana,
            suit: raw.suit,
            rank: raw.rank,
            number: raw.number,
            correspondences: raw.correspondences,
          }
        : null;
    const model = deck ? orientationModelFor(deck, raw) : NO_ORIENTATION;
    let orientation_key = p.orientation_key;
    if (orientation_key === undefined) {
      try {
        orientation_key = deriveOrientation(model, p.rotation_deg ?? 0).key;
      } catch {
        orientation_key = 'upright';
      }
    }
    return {
      role: p.role,
      position_key: p.position_key ?? null,
      card_ref: p.card_ref,
      sequence: p.sequence,
      face_down: p.face_down ?? false,
      orientation_key,
      orientation_model: model,
      card,
    } satisfies FactPlacement;
  });
  const big = Number.MAX_SAFE_INTEGER;
  const pos = (p: FactPlacement) => rank.get(p.position_key ?? '') ?? big;
  return [
    ...out
      .filter((p) => p.role === 'position')
      .sort((a, b) => pos(a) - pos(b) || a.sequence - b.sequence),
    ...out.filter((p) => p.role !== 'position').sort((a, b) => a.sequence - b.sequence),
  ];
}

/**
 * What every card method checks (SPEC §5.4, §6.5): decks and cards exist, positions exist and are not
 * used twice (unless `allow_stack`), line spreads get 3..N cards, extras only when the spread allows
 * them, rotation 0 for decks without orientation, no cast. Messages never repeat the person's input.
 */
export function validateCards(
  reading: ReadingLike,
  ctx: AdapterContext,
  method: string,
  options: { markSignificator?: boolean } = {},
): ValidationResult {
  const issues: ValidationIssue[] = [];
  const err = (code: string, pointer: string, message: string) =>
    issues.push(ISSUE('error', code, pointer, message));
  const warn = (code: string, pointer: string, message: string) =>
    issues.push(ISSUE('warning', code, pointer, message));
  if (reading.cast !== null) err('CAST_NOT_ALLOWED', '/cast', `A ${method} reading has no cast.`);
  const spread = ctx.spread ?? null;
  if (reading.spread_ref && !spread)
    warn(
      'SPREAD_UNAVAILABLE',
      '/spread_ref',
      'The spread is not installed; positions are not checked.',
    );
  if (spread?.systems && !spread.systems.includes(method))
    warn('SPREAD_SYSTEM_MISMATCH', '/spread_ref', `This spread is not meant for ${method}.`);
  const positions = new Map(spread?.positions.map((p) => [p.key, p]));
  const used = new Map<string, number>();
  const cardsSeen = new Set<string>();
  const warnedDecks = new Set<string>();
  reading.placements.forEach((p, i) => {
    const at = (field: string) => `/placements/${i}/${field}`;
    const deck = deckOf(ctx, parseCardRef(p.card_ref).deck_id);
    if (!deck) err('DECK_UNAVAILABLE', at('card_ref'), 'The deck of this card is not installed.');
    else {
      const card = deck.cards.find((c) => c.key === parseCardRef(p.card_ref).card_key);
      if (!card) err('CARD_UNKNOWN', at('card_ref'), 'The deck has no such card.');
      if (deck.system !== method && !warnedDecks.has(deck.id)) {
        warnedDecks.add(deck.id);
        warn('DECK_SYSTEM_MISMATCH', at('card_ref'), `This deck is not a ${method} deck.`);
      }
      if (card && (p.rotation_deg ?? 0) !== 0 && orientationModelFor(deck, card).type === 'none')
        err(
          'ROTATION_NOT_ALLOWED',
          at('rotation_deg'),
          'This card has no orientation; rotation must be 0.',
        );
    }
    // A `significator` placement may name a card that is also laid (Grand Tableau): it marks, it adds none.
    const marks = options.markSignificator === true && p.role === 'significator';
    if (!marks) {
      if (cardsSeen.has(p.card_ref))
        warn('CARD_DUPLICATE', at('card_ref'), 'This card is already in the reading.');
      cardsSeen.add(p.card_ref);
    }
    if (p.role === 'position' && spread && p.position_key) {
      const cell = positions.get(p.position_key);
      if (!cell) err('POSITION_UNKNOWN', at('position_key'), 'The spread has no such position.');
      else {
        const n = (used.get(p.position_key) ?? 0) + 1;
        used.set(p.position_key, n);
        if (n > 1 && !cell.allow_stack)
          err('POSITION_DUPLICATE', at('position_key'), 'This position already holds a card.');
      }
    }
    if (p.role !== 'position' && !marks && spread && !spread.allow_extra_cards)
      err('EXTRA_NOT_ALLOWED', at('role'), 'This spread takes no extra cards.');
  });
  if (spread) {
    const laid = reading.placements.filter((p) => p.role === 'position').length;
    if (spread.min_cards !== undefined && laid < spread.min_cards)
      err('POSITION_COUNT', '/placements', `This spread needs at least ${spread.min_cards} cards.`);
    if (spread.max_cards !== undefined && laid > spread.max_cards)
      err('POSITION_COUNT', '/placements', `This spread takes at most ${spread.max_cards} cards.`);
  }
  return result(issues);
}
