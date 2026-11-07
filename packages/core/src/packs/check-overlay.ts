// Overlay pack semantics (SPEC §6.4, §6.8). Target checks need the target deck: from the same file
// map or `ctx.installed`; without either they are skipped (the server checks again at install).
import satisfies from 'semver/functions/satisfies.js';
import validRange from 'semver/ranges/valid.js';
import { expandSpread } from '../spreads/expand.js';
import { orientationKeyIssues, unknownKeyHint } from './check-deck.js';
import { type Doc, esc, type Run, reportAt } from './run.js';
import type {
  DeckManifest,
  GuideManifest,
  LoadedOverlay,
  MethodManifest,
  OverlayManifest,
  SpreadManifest,
} from './types.js';

export interface Known {
  decks: DeckManifest[];
  spreads: SpreadManifest[];
  methods: MethodManifest[];
  guides: GuideManifest[];
  /** False when no installation context was given: absence then proves nothing. */
  complete: boolean;
}

export function checkOverlay(
  run: Run,
  doc: Doc<OverlayManifest>,
  base: string,
  known: Known,
): LoadedOverlay {
  const overlay = doc.value;
  const loaded: LoadedOverlay = { kind: 'overlay', path: doc.path, base, manifest: overlay };
  const range = overlay.overlay_for_range;
  if (range !== undefined && validRange(range) === null) {
    reportAt(
      run,
      doc,
      '/overlay_for_range',
      'RANGE_INVALID',
      `\`${range}\` is not a semver range.`,
      'e.g. `">=1.0.0 <2.0.0"` or `"^1.0.0"`.',
    );
    return loaded;
  }
  const sameId = known.decks.filter((d) => d.id === overlay.overlay_for);
  const targets = range === undefined ? sameId : sameId.filter((d) => satisfies(d.version, range));
  if (targets.length === 0) {
    if (sameId.length > 0) {
      const versions = sameId.map((d) => d.version).join(', ');
      reportAt(
        run,
        doc,
        '/overlay_for_range',
        'OVERLAY_DORMANT',
        `Deck \`${overlay.overlay_for}\` is installed (${versions}) but no version matches \`${range}\`; the overlay stays dormant.`,
      );
    } else if (known.complete) {
      reportAt(
        run,
        doc,
        '/overlay_for',
        'OVERLAY_DORMANT',
        `Deck \`${overlay.overlay_for}\` is not installed; the overlay stays dormant until it is.`,
      );
    }
    return loaded;
  }

  const cards = new Map(
    targets.flatMap((d) => d.cards.map((c) => [c.key, { deck: d, card: c }] as const)),
  );
  const unknown = (key: string, pointer: string) => {
    if (cards.has(key) || overlay.allow_new_cards) return;
    reportAt(
      run,
      doc,
      pointer,
      'OVERLAY_UNKNOWN_CARD',
      `Deck \`${overlay.overlay_for}\` has no card \`${key}\`.`,
      unknownKeyHint(key, cards) ??
        'Fix the key, or set `allow_new_cards: true` to extend the deck.',
    );
  };
  for (const [key, patch] of Object.entries(overlay.cards ?? {})) {
    const pointer = `/cards/${esc(key)}`;
    unknown(key, pointer);
    const target = cards.get(key);
    if (target) orientationKeyIssues(run, doc, pointer, target.deck, target.card, patch);
  }
  for (const [spreadId, byPosition] of Object.entries(overlay.position_meanings ?? {})) {
    const spread = known.spreads.find((s) => s.id === spreadId);
    const positions = spread ? positionKeys(spread) : undefined;
    for (const [position, byCard] of Object.entries(byPosition)) {
      const pointer = `/position_meanings/${esc(spreadId)}/${esc(position)}`;
      if (positions && !positions.has(position)) {
        reportAt(
          run,
          doc,
          pointer,
          'POSITION_MEANING_UNKNOWN',
          `Spread \`${spreadId}\` has no position \`${position}\`; this text is never shown.`,
        );
      }
      for (const key of Object.keys(byCard)) unknown(key, `${pointer}/${esc(key)}`);
    }
  }
  return loaded;
}

export function positionKeys(spread: SpreadManifest): Set<string> | undefined {
  try {
    return new Set(expandSpread(spread).map((p) => p.key));
  } catch {
    return undefined; // the spread's own validation reports why it cannot expand
  }
}
