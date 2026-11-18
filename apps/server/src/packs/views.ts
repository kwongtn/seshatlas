// Catalog responses built from installed packs (api/views/packs.ts), resolved in a locale chain.
import {
  buildPath,
  type CardView,
  type DeckCard,
  type DeckDetail,
  type DeckSummary,
  encodeQuery,
  expandSpread,
  type I18nObject,
  type InstalledPack,
  type LoadedDeck,
  type LoadedMethod,
  type LoadedPrompts,
  type LoadedSpread,
  type MethodSummary,
  type NameKind,
  NO_NAMES,
  type OrientationModel,
  orientationKeys,
  orientationModelFor,
  PACK_REF,
  type PackLabel,
  type PersonalNames,
  type PositionView,
  type PromptCatalog,
  resolveI18nDisplay,
  type SpreadDetail,
  type SpreadSummary,
  withDeckLocale,
} from '@seshatlas/core';
import { chartChoices } from './chart-choices.js';
import type { Installed, PackRegistry, PackRow } from './registry.js';
import { refOf } from './registry.js';

type I18nValue = string | Readonly<Record<string, string>> | undefined;

export function i18nObject(value: I18nValue, fallbackLocale: string): I18nObject {
  if (value === undefined) return {};
  return typeof value === 'string' ? { [fallbackLocale]: value } : { ...value };
}

const DEFAULT_LABELS: Record<string, Record<string, string>> = {
  upright: { en: 'Upright', 'zh-CN': '正位', 'zh-TW': '正位' },
  reversed: { en: 'Reversed', 'zh-CN': '逆位', 'zh-TW': '逆位' },
};

/** Label for an orientation key under a model: band/labels text, else a built-in word, else null. */
export function orientationLabel(
  model: {
    readonly bands?: readonly { readonly key: string; readonly label?: I18nValue }[] | undefined;
    readonly labels?: Readonly<Record<string, I18nValue>> | undefined;
  },
  key: string,
  chain: readonly string[],
  defaultLocale?: string,
): string | null {
  if (key.startsWith('deg:')) return `${key.slice(4)}°`;
  const band = model.bands?.find((b) => b.key === key);
  const own = band?.label ?? model.labels?.[key];
  return (
    resolveI18nDisplay(own, chain, defaultLocale) ??
    resolveI18nDisplay(DEFAULT_LABELS[key], chain, 'en') ??
    null
  );
}

const enc = (ref: string) => ({ ref });

export function deckImageUrl(deckRef: string, cardKey: string, size: 'full' | 'thumb'): string {
  return (
    buildPath('/api/decks/:ref/cards/:card_key/image', { ...enc(deckRef), card_key: cardKey }) +
    (size === 'thumb' ? encodeQuery({ size }) : '')
  );
}

function hasImage(deck: LoadedDeck, key: string): boolean {
  return key in deck.images || (deck.atlas !== undefined && key in deck.atlas.map);
}

function packBase(
  row: PackRow,
  reg: PackRegistry,
  name: I18nValue,
  chain: readonly string[],
  dl: string,
) {
  const m = row.manifest as {
    description?: I18nValue;
    private?: boolean;
    license: { spdx: string };
  };
  return {
    ref: refOf(row),
    id: row.pack_id,
    version: row.version,
    name: resolveI18nDisplay(name, chain, dl) ?? row.pack_id,
    name_i18n: i18nObject(name, dl),
    description: resolveI18nDisplay(m.description, chain, dl) ?? null,
    source: row.source,
    enabled: row.enabled,
    latest: reg.isLatest(row),
    private: m.private ?? false,
    license_spdx: m.license.spdx,
  };
}

const deckLocale = (d: LoadedDeck) => d.manifest.default_locale ?? d.manifest.locales[0] ?? 'en';

/**
 * May a report show this deck's card images (M9 D12)? The manifest says so when it can; without it a built-in
 * deck does, and an imported or user deck does not (the same "no" as `images_in_bundle`, SPEC 6.1).
 */
export const imagesInReport = (row: Installed<LoadedDeck>): boolean =>
  row.loaded.manifest.export_policy?.images_in_report ?? row.source === 'builtin';

export function deckSummary(
  row: Installed<LoadedDeck>,
  reg: PackRegistry,
  chain: readonly string[],
  names: PersonalNames = NO_NAMES,
): DeckSummary {
  const d = row.loaded;
  const m = d.manifest;
  const ref = refOf(row);
  const dchain = withDeckLocale(chain, m.locales);
  const name = names.apply('deck', row.pack_id, PACK_REF, m.name, dchain, deckLocale(d));
  return {
    ...packBase(row, reg, name, dchain, deckLocale(d)),
    system: m.system,
    structure_type: m.structure.type,
    card_count: m.cards.length,
    orientation_type: m.orientation_model.type,
    share_pack: m.export_policy?.share_pack ?? true,
    images_in_bundle: m.export_policy?.images_in_bundle ?? false,
    images_in_report: imagesInReport(row),
    back_image_url: d.back ? buildPath('/api/decks/:ref/back-image', enc(ref)) : null,
    locales: m.locales,
  };
}

export function cardView(
  row: Installed<LoadedDeck>,
  card: DeckCard,
  chain: readonly string[],
  names: PersonalNames = NO_NAMES,
): CardView {
  const d = row.loaded;
  const dl = deckLocale(d);
  const ref = refOf(row);
  const image = hasImage(d, card.key);
  const dchain = withDeckLocale(chain, d.manifest.locales);
  const name = names.apply('card', row.pack_id, card.key, card.name, dchain, dl);
  return {
    key: card.key,
    card_ref: `${d.manifest.id}/${card.key}`,
    canonical: card.canonical ?? null,
    name: resolveI18nDisplay(name, dchain, dl) ?? card.key,
    name_i18n: i18nObject(name, dl),
    number: card.number ?? null,
    arcana: card.arcana ?? null,
    suit: card.suit ?? null,
    rank: card.rank ?? null,
    reversible: card.reversible ?? true,
    orientation_model: orientationModelFor(d.manifest, card) as OrientationModel,
    image_url: image ? deckImageUrl(ref, card.key, 'full') : null,
    thumb_url: image ? deckImageUrl(ref, card.key, 'thumb') : null,
    correspondences: card.correspondences ?? {},
    tags: card.tags ?? [],
  };
}

export function deckDetail(
  row: Installed<LoadedDeck>,
  reg: PackRegistry,
  chain: readonly string[],
  names: PersonalNames = NO_NAMES,
): DeckDetail {
  const d = row.loaded;
  const m = d.manifest;
  const dl = deckLocale(d);
  const dchain = withDeckLocale(chain, m.locales);
  const labels: Record<string, string> = {};
  const models = [
    m.orientation_model,
    ...m.cards.flatMap((c) => (c.orientation_model ? [c.orientation_model] : [])),
  ];
  for (const model of models)
    for (const key of orientationKeys(model)) {
      const label = orientationLabel(model, key, dchain, dl);
      if (label !== null && !(key in labels)) labels[key] = label;
    }
  const suitNames: Record<string, string> = {};
  for (const [suit, name] of Object.entries(m.structure.suit_names ?? {}))
    suitNames[suit] = resolveI18nDisplay(name, dchain, dl) ?? suit;
  return {
    ...deckSummary(row, reg, chain, names),
    orientation_model: m.orientation_model as OrientationModel,
    orientation_labels: labels,
    suit_names: suitNames,
    locales: m.locales,
    default_locale: m.default_locale ?? null,
    reading_conventions: {
      reversals: m.reading_conventions?.reversals ?? null,
      combination_based: m.reading_conventions?.combination_based ?? null,
      notes: resolveI18nDisplay(m.reading_conventions?.notes, dchain, dl) ?? null,
    },
    cards: m.cards.map((c) => cardView(row, c, chain, names)),
  };
}

export function packLabel(
  reg: PackRegistry,
  ref: string | null,
  chain: readonly string[],
  names: PersonalNames = NO_NAMES,
): PackLabel | null {
  if (!ref) return null;
  const row = reg.byRef(ref);
  if (!row) return { ref, name: ref.slice(0, ref.lastIndexOf('@')), installed: false };
  const m = row.manifest as { name: I18nValue; default_locale?: string; locales?: string[] };
  const dchain = withDeckLocale(chain, m.locales);
  const name = names.apply(
    row.kind as NameKind,
    row.pack_id,
    PACK_REF,
    m.name,
    dchain,
    m.default_locale,
  );
  return {
    ref,
    name: resolveI18nDisplay(name, dchain, m.default_locale) ?? row.pack_id,
    installed: true,
  };
}

const spreadLocale = 'en';

/** Line spreads (`min_cards`/`max_cards`) expand to the number of position cards laid, kept in range. */
export function lineCardCount(
  m: { min_cards?: number | undefined; max_cards?: number | undefined },
  placements: readonly { role: string }[],
): { cardCount?: number } {
  if (m.min_cards === undefined && m.max_cards === undefined) return {};
  const lines = placements.filter((p) => p.role === 'position').length;
  return {
    cardCount: Math.min(Math.max(lines, m.min_cards ?? 1), m.max_cards ?? Math.max(lines, 1)),
  };
}

export function positionViews(
  s: LoadedSpread,
  chain: readonly string[],
  cardCount?: number,
  names: PersonalNames = NO_NAMES,
): PositionView[] {
  const m = s.manifest;
  const opts = cardCount === undefined ? {} : { cardCount };
  return expandSpread(m, opts).map((p) => ({
    key: p.key,
    order: p.order,
    label:
      resolveI18nDisplay(
        names.apply('position', m.id, p.key, p.label, chain, spreadLocale),
        chain,
        spreadLocale,
      ) ?? p.key,
    meaning: resolveI18nDisplay(p.meaning, chain, spreadLocale) ?? null,
    x: p.x ?? null,
    y: p.y ?? null,
    w: p.x === undefined ? null : (p.w ?? 0.12),
    rotation: p.rotation ?? 0,
    optional: p.optional,
    allow_stack: p.allow_stack,
    group: p.group ?? null,
    row: p.row ?? null,
    col: p.col ?? null,
    house: p.house ?? null,
    generated: p.generated,
  }));
}

export function spreadSummary(
  row: Installed<LoadedSpread>,
  reg: PackRegistry,
  chain: readonly string[],
  names: PersonalNames = NO_NAMES,
): SpreadSummary {
  const m = row.loaded.manifest;
  const name = names.apply('spread', row.pack_id, PACK_REF, m.name, chain, spreadLocale);
  return {
    ...packBase(row, reg, name, chain, spreadLocale),
    systems: m.systems ?? [],
    layout_type: m.layout.type,
    position_count: expandSpread(m).length,
    min_cards: m.min_cards ?? null,
    max_cards: m.max_cards ?? null,
    allow_extra_cards: m.allow_extra_cards ?? false,
    needs_owner_review: m.needs_owner_review ?? false,
  };
}

export function spreadDetail(
  row: Installed<LoadedSpread>,
  reg: PackRegistry,
  chain: readonly string[],
  cardCount?: number,
  names: PersonalNames = NO_NAMES,
): SpreadDetail {
  const m = row.loaded.manifest;
  const positions = positionViews(row.loaded, chain, cardCount, names);
  return {
    ...spreadSummary(row, reg, chain, names),
    position_count: positions.length,
    instructions: resolveI18nDisplay(m.instructions, chain, spreadLocale) ?? null,
    layout: {
      type: m.layout.type,
      aspect: m.layout.aspect ?? null,
      cols: m.layout.cols ?? null,
      rows: m.layout.rows ?? null,
    },
    positions,
  };
}

export function promptCatalog(
  rows: Installed<LoadedPrompts>[],
  chain: readonly string[],
): PromptCatalog {
  const out: PromptCatalog = { blocks: [], templates: [] };
  for (const row of rows) {
    if (!row.enabled) continue;
    const m = row.loaded.manifest;
    const pack_ref = refOf(row);
    for (const b of m.blocks)
      out.blocks.push({
        id: b.id,
        category: b.category,
        title: resolveI18nDisplay(b.title, chain, 'en') ?? b.id,
        body: resolveI18nDisplay(b.body, chain, 'en') ?? null,
        toggle: b.toggle ?? null,
        methods: b.methods ?? [],
        pack_ref,
      });
    for (const t of m.templates ?? [])
      out.templates.push({
        id: t.id,
        version: t.version,
        name: resolveI18nDisplay(t.name, chain, 'en') ?? t.id,
        description: resolveI18nDisplay(t.description, chain, 'en') ?? null,
        blocks: t.blocks,
        order_mode: t.order_mode ?? 'category',
        default_toggles: t.defaults?.toggles ?? {},
        default_variant: t.defaults?.variant ?? 'full',
        variables: t.variables ?? {},
        pack_ref,
      });
  }
  return out;
}

export function installedPack(row: PackRow, chain: readonly string[]): InstalledPack {
  const m = row.manifest as { name: I18nValue; default_locale?: string; locales?: string[] };
  return {
    pack_id: row.pack_id,
    version: row.version,
    kind: row.kind,
    source: row.source,
    installed_at: row.installed_at,
    enabled: row.enabled,
    checksum: row.checksum,
    ref: refOf(row),
    name:
      resolveI18nDisplay(m.name, withDeckLocale(chain, m.locales), m.default_locale) ?? row.pack_id,
  };
}

/** Locales the pack names come in: the manifest's, and those of its hexagram names (iching). */
function methodLocales(row: Installed<LoadedMethod>): string[] {
  const m = row.loaded.manifest;
  const found = new Set<string>();
  const add = (v: unknown) => {
    if (v && typeof v === 'object') for (const k of Object.keys(v)) found.add(k);
  };
  add(m.name);
  for (const doc of Object.values(row.loaded.data))
    for (const h of (doc as { hexagrams?: { name?: unknown }[] } | null)?.hexagrams ?? [])
      add(h?.name);
  return [...found].sort();
}

export function methodSummary(
  row: Installed<LoadedMethod>,
  chain: readonly string[],
  flags: { active?: boolean; default?: boolean } = {},
  names: PersonalNames = NO_NAMES,
): MethodSummary {
  const m = row.loaded.manifest;
  const name = names.apply('method', row.pack_id, PACK_REF, m.name, chain, 'en');
  return {
    id: row.pack_id,
    name: resolveI18nDisplay(name, chain, 'en') ?? row.pack_id,
    version: row.version,
    ref: refOf(row),
    adapter: m.adapter,
    input_kind: m.input_kind,
    source: row.source,
    description: m.description ? (resolveI18nDisplay(m.description, chain, 'en') ?? null) : null,
    license_spdx: m.license.spdx,
    publisher: m.publisher ?? null,
    locales: methodLocales(row),
    ...flags,
    ...chartChoices(m.adapter, row.loaded, chain),
  };
}
