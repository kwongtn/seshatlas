// The M5 built-in decks (Lenormand, playing cards, runes) and grid spreads as the API serves them,
// built from the committed packs, for component tests of the generalised wizard.
import {
  type CardView,
  type DeckDetail,
  expandSpread,
  type Lenient,
  type OrientationModel,
  orientationModelFor,
  parseSafeYaml,
  resolveI18n,
  type SpreadDetail,
  type SpreadManifest,
} from '@seshatlas/core';
import runesYaml from '../../../../packages/packs/decks/elder-futhark/deck.yaml?raw';
import lenormandYaml from '../../../../packages/packs/decks/petit-lenormand-36/deck.yaml?raw';
import playingYaml from '../../../../packages/packs/decks/playing-cards-52/deck.yaml?raw';
import grand9Yaml from '../../../../packages/packs/spreads/grand-tableau-9x4/spread.yaml?raw';
import boxYaml from '../../../../packages/packs/spreads/lenormand-box-9/spread.yaml?raw';
import lineYaml from '../../../../packages/packs/spreads/lenormand-line/spread.yaml?raw';

type I18n = string | Record<string, string>;
const obj = (v: I18n | undefined): Record<string, string> =>
  v === undefined ? {} : typeof v === 'string' ? { en: v } : v;

function parse<T>(text: string, file: string): T {
  const r = parseSafeYaml(text, file);
  if (!r.ok) throw new Error(`${file}: ${r.issues.map((i) => i.message).join('; ')}`);
  return r.value as T;
}

interface DeckYaml {
  id: string;
  version: string;
  name: I18n;
  system: string;
  structure: { type: string; suit_names?: Record<string, I18n> };
  orientation_model: OrientationModel & { labels?: Record<string, I18n> };
  locales: string[];
  default_locale: string;
  cards: {
    key: string;
    canonical?: string;
    name: I18n;
    number?: number;
    suit?: string;
    rank?: string;
    reversible?: boolean;
    correspondences?: Record<string, unknown>;
  }[];
}

function deck(source: string, chain: string[]): DeckDetail {
  const d = parse<DeckYaml>(source, 'deck.yaml');
  const text = (v: I18n | undefined) => resolveI18n(v, chain) ?? '';
  const none = { type: 'none' } as OrientationModel;
  const cards: CardView[] = d.cards.map((c) => {
    const model = orientationModelFor({ orientation_model: d.orientation_model }, {
      reversible: c.reversible,
    } as never) as OrientationModel;
    return {
      key: c.key,
      card_ref: `${d.id}/${c.key}`,
      canonical: c.canonical ?? null,
      name: text(c.name),
      name_i18n: obj(c.name),
      number: c.number ?? null,
      arcana: null,
      suit: c.suit ?? null,
      rank: c.rank ?? null,
      reversible: c.reversible !== false,
      orientation_model: c.reversible === false ? none : model,
      image_url: null,
      thumb_url: null,
      correspondences: c.correspondences ?? {},
      tags: [],
    };
  });
  return {
    ref: `${d.id}@${d.version}`,
    id: d.id,
    version: d.version,
    name: text(d.name),
    name_i18n: obj(d.name),
    description: null,
    source: 'builtin',
    enabled: true,
    latest: true,
    private: false,
    license_spdx: 'CC0-1.0',
    system: d.system,
    structure_type: d.structure.type as DeckDetail['structure_type'],
    card_count: cards.length,
    orientation_type: d.orientation_model.type,
    share_pack: true,
    images_in_bundle: false,
    back_image_url: null,
    orientation_model: d.orientation_model,
    orientation_labels: Object.fromEntries(
      Object.entries(d.orientation_model.labels ?? {}).map(([k, v]) => [k, text(v)]),
    ),
    suit_names: Object.fromEntries(
      Object.entries(d.structure.suit_names ?? {}).map(([k, v]) => [k, text(v)]),
    ),
    locales: d.locales,
    default_locale: d.default_locale,
    reading_conventions: { reversals: null, combination_based: null, notes: null },
    cards,
  };
}

export const lenormandDeck = (chain = ['en']) => deck(lenormandYaml, chain);
/** A second deck of the Lenormand system (an imported pack), to test that two decks of one system both show. */
export function kipperMiniDeck(chain = ['en']): DeckDetail {
  const base = lenormandDeck(chain);
  const id = 'fixture/kipper-mini';
  return {
    ...base,
    id,
    ref: `${id}@1.0.0`,
    name: 'Kipper Mini',
    name_i18n: { en: 'Kipper Mini' },
    source: 'import',
    cards: base.cards.map((c) => ({ ...c, card_ref: `${id}/${c.key}` })),
  };
}
export const playingDeck = (chain = ['en']) => deck(playingYaml, chain);
export const runesDeck = (chain = ['en']) => deck(runesYaml, chain);

const SPREADS = {
  'lenormand-box-9': boxYaml,
  'grand-tableau-9x4': grand9Yaml,
  'lenormand-line': lineYaml,
} as const;

export function gridSpread(
  id: keyof typeof SPREADS,
  options: { cardCount?: number; chain?: string[] } = {},
): SpreadDetail {
  const chain = options.chain ?? ['en'];
  const s = parse<Lenient<SpreadManifest>>(SPREADS[id], 'spread.yaml');
  const positions = expandSpread(s, options.cardCount ? { cardCount: options.cardCount } : {});
  return {
    ref: `${s.id}@${s.version}`,
    id: s.id,
    version: s.version,
    name: resolveI18n(s.name as I18n, chain) ?? s.id,
    name_i18n: obj(s.name as I18n),
    description: null,
    source: 'builtin',
    enabled: true,
    latest: true,
    private: false,
    license_spdx: 'CC0-1.0',
    systems: [...(s.systems ?? [])],
    layout_type: s.layout.type,
    position_count: positions.length,
    min_cards: s.min_cards ?? null,
    max_cards: s.max_cards ?? null,
    allow_extra_cards: s.allow_extra_cards ?? true,
    needs_owner_review: false,
    instructions: null,
    layout: {
      type: s.layout.type,
      aspect: s.layout.aspect ?? null,
      cols: s.layout.cols ?? null,
      rows: s.layout.rows ?? null,
    },
    positions: positions.map((p) => ({
      key: p.key,
      order: p.order,
      label: resolveI18n(p.label as I18n | undefined, chain) ?? p.key,
      meaning: null,
      x: p.x ?? null,
      y: p.y ?? null,
      w: p.w ?? null,
      rotation: p.rotation ?? 0,
      optional: p.optional,
      allow_stack: p.allow_stack,
      group: p.group ?? null,
      row: p.row ?? null,
      col: p.col ?? null,
      house: p.house ?? null,
      generated: p.generated,
    })),
  };
}
