// Meaning resolution (SPEC §5.7) with the overlay merge rules of §6.4 and per-field provenance.
import satisfies from 'semver/functions/satisfies.js';
import validRange from 'semver/ranges/valid.js';
import {
  expandLocaleChain,
  needsTraditional,
  rankLocales,
  sameLocale,
  toDisplayText,
} from '../i18n/i18n.js';
import { orientationModelFor } from '../orientation/orientation.js';
import type {
  CardMeaning,
  DeckManifest,
  Lenient,
  MeaningsFile,
  OverlayCardPatch,
  OverlayManifest,
} from '../packs/types.js';

export interface OverlayLayer {
  overlay: Lenient<OverlayManifest>;
  /** Date stamped on this overlay's notes (e.g. its install or last-edit date). */
  date?: string;
}

export interface ResolveMeaningInput {
  deck: Lenient<DeckManifest>;
  /** The deck's meanings files (any locales; files for other decks are ignored). */
  meanings: readonly Lenient<MeaningsFile>[];
  /** Installed overlays; only those targeting this deck (and version range) apply. */
  overlays?: readonly OverlayLayer[];
  /** The personal overlay edited in the UI; always applied last. */
  personal?: OverlayLayer;
  cardKey: string;
  orientationKey: string;
  localeChain: readonly string[];
  spread?: { id: string; position_key: string };
}

export type MeaningField =
  | 'keywords'
  | 'text'
  | 'orientation_text'
  | 'position_text'
  | 'correspondences'
  | 'notes';

export interface MeaningLayer {
  /** `deck` = the card's own `correspondences` in deck.yaml; `base` = a meanings file. */
  kind: 'deck' | 'base' | 'overlay' | 'personal';
  id: string;
  version: string;
  locale?: string;
}

export interface MeaningSource {
  field: MeaningField;
  layer: MeaningLayer;
  op: 'set' | 'replace' | 'add' | 'remove' | 'merge' | 'append';
}

export interface MeaningNote {
  text: string;
  layer: MeaningLayer;
  date?: string;
}

export interface ResolvedMeaning {
  card_key: string;
  orientation_key: string;
  /** The `by_orientation` key whose text is shown: the key itself, its band fallback, or `upright`. */
  orientation_text_key?: string;
  keywords: string[];
  text?: string;
  orientation_text?: string;
  position_text?: string;
  correspondences: Record<string, unknown>;
  notes: MeaningNote[];
  /** Which layer contributed each field, in application order (replaced contributions removed). */
  sources: MeaningSource[];
}

const present = (s: string | undefined): s is string => s !== undefined && s !== '';
const own = <T>(o: Readonly<Record<string, T>> | undefined, k: string): T | undefined =>
  o !== undefined && Object.hasOwn(o, k) ? o[k] : undefined;
const fold = (s: string) => s.toLocaleLowerCase('en');

/**
 * Resolve one card's meaning: base meanings with per-field locale fallback, then overlays in
 * ascending `priority` (ties by id) whose locale is in the reader's chain, then the personal
 * overlay; then the orientation text (`by_orientation[key]` -> band `fallback` -> `upright`) and
 * the position text for `spread`. Empty strings and empty lists in meanings files count as absent.
 */
export function resolveMeaning(input: ResolveMeaningInput): ResolvedMeaning {
  const { deck, cardKey } = input;
  const card = deck.cards.find((c) => c.key === cardKey);
  const sources: MeaningSource[] = [];
  const source = (
    field: MeaningField,
    layer: MeaningLayer,
    op: MeaningSource['op'],
    reset = false,
  ) => {
    if (reset)
      for (let i = sources.length - 1; i >= 0; i--)
        if (sources[i]?.field === field) sources.splice(i, 1);
    sources.push({ field, layer, op });
  };

  let keywords: string[] = [];
  let text: string | undefined;
  const byOrientation = new Map<
    string,
    { text: string; layer: MeaningLayer; op: 'set' | 'replace' }
  >();
  let correspondences: Record<string, unknown> = {};
  const notes: MeaningNote[] = [];
  let position: { text: string; layer: MeaningLayer } | undefined;

  const deckLayer: MeaningLayer = { kind: 'deck', id: deck.id, version: deck.version };
  if (card?.correspondences && Object.keys(card.correspondences).length > 0) {
    correspondences = { ...card.correspondences };
    source('correspondences', deckLayer, 'set');
  }

  // 1. Base meanings, best locale first.
  const files = input.meanings.filter((m) => m.deck === deck.id);
  const order = rankLocales(
    files.map((m) => m.locale),
    input.localeChain,
    deck.default_locale,
  );
  const bases = order.flatMap((locale) => {
    const file = files.find((m) => m.locale === locale);
    const entry = own(file?.cards, cardKey);
    return entry
      ? [
          {
            entry,
            layer: { kind: 'base', id: deck.id, version: deck.version, locale } as MeaningLayer,
          },
        ]
      : [];
  });
  const first = <T>(pick: (m: Lenient<CardMeaning>) => T | undefined) => {
    for (const b of bases) {
      const v = pick(b.entry);
      if (v !== undefined) return { v, layer: b.layer };
    }
    return undefined;
  };
  const kw = first((m) => (m.keywords && m.keywords.length > 0 ? m.keywords : undefined));
  if (kw) {
    keywords = [...kw.v];
    source('keywords', kw.layer, 'set');
  }
  const tx = first((m) => (present(m.text) ? m.text : undefined));
  if (tx) {
    text = tx.v;
    source('text', tx.layer, 'set');
  }
  for (const b of [...bases].reverse()) {
    for (const [k, v] of Object.entries(b.entry.by_orientation ?? {})) {
      if (present(v)) byOrientation.set(k, { text: v, layer: b.layer, op: 'set' });
    }
    if (b.entry.correspondences && Object.keys(b.entry.correspondences).length > 0) {
      correspondences = { ...correspondences, ...b.entry.correspondences };
      source('correspondences', b.layer, 'merge');
    }
  }
  const nt = first((m) => (present(m.notes) ? m.notes : undefined));
  if (nt) {
    notes.push({ text: nt.v, layer: nt.layer });
    source('notes', nt.layer, 'set');
  }

  // 2. Overlays, then the personal overlay.
  const chain = expandLocaleChain(input.localeChain);
  const applies = (o: Lenient<OverlayManifest>, personal: boolean) =>
    o.overlay_for === deck.id &&
    inRange(deck.version, o.overlay_for_range) &&
    (personal || chain.some((l) => sameLocale(l, o.locale)));
  const layers = [...(input.overlays ?? [])]
    .filter((l) => applies(l.overlay, false))
    .sort(
      (a, b) =>
        (a.overlay.priority ?? 100) - (b.overlay.priority ?? 100) ||
        cmp(a.overlay.id, b.overlay.id) ||
        cmp(a.overlay.version, b.overlay.version),
    )
    .map((l) => ({ ...l, kind: 'overlay' as MeaningLayer['kind'] }));
  if (input.personal && applies(input.personal.overlay, true))
    layers.push({ ...input.personal, kind: 'personal' });

  for (const { overlay, date, kind } of layers) {
    if (!card && !overlay.allow_new_cards) continue;
    const layer: MeaningLayer = {
      kind,
      id: overlay.id,
      version: overlay.version,
      locale: overlay.locale,
    };
    const patch: Lenient<OverlayCardPatch> | undefined = own(overlay.cards, cardKey);
    if (patch) {
      if (patch.keywords !== undefined) {
        keywords = dedupe(patch.keywords);
        source('keywords', layer, 'replace', true);
      }
      if (patch.keywords_remove?.length) {
        const drop = new Set(patch.keywords_remove.map(fold));
        keywords = keywords.filter((k) => !drop.has(fold(k)));
        source('keywords', layer, 'remove');
      }
      if (patch.keywords_add?.length) {
        keywords = dedupe([...keywords, ...patch.keywords_add]);
        source('keywords', layer, 'add');
      }
      if (patch.text !== undefined) {
        text = present(patch.text) ? patch.text : undefined;
        source('text', layer, 'replace', true);
      }
      for (const [k, v] of Object.entries(patch.by_orientation ?? {}))
        byOrientation.set(k, { text: v, layer, op: 'replace' });
      if (present(patch.notes)) {
        notes.push(
          date === undefined ? { text: patch.notes, layer } : { text: patch.notes, layer, date },
        );
        source('notes', layer, 'append');
      }
      if (patch.correspondences) {
        correspondences = { ...correspondences, ...patch.correspondences };
        source('correspondences', layer, 'merge');
      }
    }
    const spread = input.spread;
    const pos =
      spread && own(own(own(overlay.position_meanings, spread.id), spread.position_key), cardKey);
    if (pos !== undefined) position = { text: pos, layer };
  }

  // 3. Orientation text.
  const model = orientationModelFor(deck, card);
  const band =
    model.type === 'banded' ? model.bands?.find((b) => b.key === input.orientationKey) : undefined;
  const candidates = [input.orientationKey, band?.fallback, 'upright'].filter(
    (k): k is string => k !== undefined,
  );
  const chosenKey = candidates.find((k) => present(byOrientation.get(k)?.text));
  const chosen = chosenKey === undefined ? undefined : byOrientation.get(chosenKey);
  if (chosen) source('orientation_text', chosen.layer, chosen.op);
  if (position) source('position_text', position.layer, 'replace');

  // Display only (ADR-0044): Simplified text is shown converted when the chain prefers Traditional.
  const chainIn = input.localeChain;
  const show = (field: MeaningField, s: string) => {
    const x = sources.find((y) => y.field === field && needsTraditional(y.layer.locale, chainIn));
    return x ? toDisplayText(s, x.layer.locale, chainIn) : s;
  };
  return {
    card_key: cardKey,
    orientation_key: input.orientationKey,
    ...(chosenKey !== undefined && { orientation_text_key: chosenKey }),
    keywords: keywords.map((k) => show('keywords', k)),
    ...(text !== undefined && { text: show('text', text) }),
    ...(chosen && { orientation_text: show('orientation_text', chosen.text) }),
    ...(position && { position_text: show('position_text', position.text) }),
    correspondences,
    notes: notes.map((n) => ({ ...n, text: toDisplayText(n.text, n.layer.locale, chainIn) })),
    sources,
  };
}

function inRange(version: string, range: string | undefined): boolean {
  if (range === undefined) return true;
  return validRange(range) !== null && satisfies(version, range);
}

function dedupe(list: readonly string[]): string[] {
  const seen = new Set<string>();
  return list.filter((k) => {
    const f = fold(k);
    if (seen.has(f)) return false;
    seen.add(f);
    return true;
  });
}

const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
