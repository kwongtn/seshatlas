// The person's own wording for pack names (personal annotations, ADR-0043) is text they typed, so a bundle redacts it
// like any other record string: "Mom" as the name of The Empress must not leave when "Mom" is a redacted person. Pack
// text is left alone (it is never personal, and the redactor could alter a card named "The Sun" for a person called Sun).
import type { I18N } from '../packs/types.js';
import type { Redactor } from '../redaction/redactor.js';
import type { BundleInput } from './input.js';

export function redactOwnWording(input: BundleInput, R: Redactor): BundleInput {
  const own = input.own_wording;
  if (!own || own.size === 0) return input;
  const s = (v: string) => (own.has(v) ? R.text(v) : v);
  const i18n = <T extends I18N | null | undefined>(v: T): T =>
    (typeof v === 'string' ? s(v) : v && typeof v === 'object' ? mapValues(v, s) : v) as T;
  const named = (rows: unknown): unknown =>
    Array.isArray(rows)
      ? rows.map((r) =>
          r && typeof r === 'object' && 'name' in r
            ? { ...r, name: i18n((r as { name: I18N }).name) }
            : r,
        )
      : rows;
  const data = input.method_data;
  return {
    ...input,
    deck: input.deck && { ...input.deck, name: i18n(input.deck.name) },
    spread: input.spread && {
      ...input.spread,
      name: i18n(input.spread.name),
      positions: input.spread.positions.map((p) =>
        p.label === undefined ? p : { ...p, label: i18n(p.label) },
      ),
    },
    placements: input.placements.map((p) =>
      p.card ? { ...p, card: { ...p.card, name: i18n(p.card.name) } } : p,
    ),
    related: input.related.map((r) => ({
      ...r,
      spread_name: i18n(r.spread_name),
      cards: r.cards.map((c) => ({ ...c, name: i18n(c.name) })),
    })),
    method_data: data && {
      ...data,
      ...(data.hexagrams ? { hexagrams: named(data.hexagrams) } : {}),
      ...(data.trigrams ? { trigrams: named(data.trigrams) } : {}),
    },
  };
}

const mapValues = (o: Readonly<Record<string, string>>, f: (v: string) => string) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)]));
