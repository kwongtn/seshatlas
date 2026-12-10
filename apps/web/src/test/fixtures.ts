// Realistic API data for component tests, built from the committed built-in packs (packages/packs),
// so the chooser and layouts are tested against the real 78-card deck and SPEC §7.9 spreads.
import {
  type CardView,
  type DeckDetail,
  expandSpread,
  type Lenient,
  type OrientationModel,
  parseSafeYaml,
  type ReadingDetail,
  type ReadingSummary,
  resolveI18n,
  type SessionInfo,
  type Settings,
  type SpreadDetail,
  type SpreadManifest,
} from '@seshatlas/core';
import deckYaml from '../../../../packages/packs/decks/rws-1909/deck.yaml?raw';
import celticYaml from '../../../../packages/packs/spreads/celtic-cross-10/spread.yaml?raw';
import horseshoeYaml from '../../../../packages/packs/spreads/horseshoe-7/spread.yaml?raw';
import singleYaml from '../../../../packages/packs/spreads/single-card/spread.yaml?raw';
import threeYaml from '../../../../packages/packs/spreads/three-card/spread.yaml?raw';

const CHAIN = ['en'];
const NOW = '2026-10-31T17:48:00+08:00';
const TZ = 'Asia/Kuala_Lumpur';

function yaml<T>(text: string, file: string): T {
  const r = parseSafeYaml(text, file);
  if (!r.ok) throw new Error(`${file}: ${r.issues.map((i) => i.message).join('; ')}`);
  return r.value as T;
}

type I18nValue = string | Record<string, string>;
const i18nObject = (v: I18nValue | undefined): Record<string, string> =>
  v === undefined ? {} : typeof v === 'string' ? { en: v } : v;
const text = (v: I18nValue | undefined, chain = CHAIN) => resolveI18n(v, chain) ?? '';

interface DeckYaml {
  id: string;
  version: string;
  name: I18nValue;
  system: string;
  orientation_model: OrientationModel & { labels?: Record<string, I18nValue> };
  structure: { suit_names: Record<string, I18nValue> };
  locales: string[];
  default_locale: string;
  cards: {
    key: string;
    canonical?: string;
    name: I18nValue;
    number?: number;
    arcana?: 'major' | 'minor';
    suit?: string;
    rank?: string;
    correspondences?: Record<string, unknown>;
  }[];
}

export function rwsDeck(chain = CHAIN, options: { images?: boolean } = {}): DeckDetail {
  const d = yaml<DeckYaml>(deckYaml, 'deck.yaml');
  const ref = `${d.id}@${d.version}`;
  const model: OrientationModel = { type: 'binary' };
  const labels = Object.fromEntries(
    Object.entries(d.orientation_model.labels ?? {}).map(([k, v]) => [k, text(v, chain)]),
  );
  const cards: CardView[] = d.cards.map((c) => ({
    key: c.key,
    card_ref: `${d.id}/${c.key}`,
    canonical: c.canonical ?? null,
    name: text(c.name, chain),
    name_i18n: i18nObject(c.name),
    number: c.number ?? null,
    arcana: c.arcana ?? null,
    suit: c.suit ?? null,
    rank: c.rank ?? null,
    reversible: true,
    orientation_model: model,
    image_url: options.images ? `/api/decks/${encodeURIComponent(ref)}/cards/${c.key}/image` : null,
    thumb_url: options.images
      ? `/api/decks/${encodeURIComponent(ref)}/cards/${c.key}/image?size=thumb`
      : null,
    correspondences: c.correspondences ?? {},
    tags: [],
  }));
  return {
    ref,
    id: d.id,
    version: d.version,
    name: text(d.name, chain),
    name_i18n: i18nObject(d.name),
    description: null,
    source: 'builtin',
    enabled: true,
    latest: true,
    private: false,
    license_spdx: 'CC0-1.0 AND MIT',
    system: d.system,
    structure_type: 'tarot-78',
    card_count: cards.length,
    orientation_type: 'binary',
    share_pack: true,
    images_in_bundle: false,
    back_image_url: null,
    orientation_model: model,
    orientation_labels: labels,
    suit_names: Object.fromEntries(
      Object.entries(d.structure.suit_names).map(([k, v]) => [k, text(v, chain)]),
    ),
    locales: d.locales,
    default_locale: d.default_locale,
    reading_conventions: { reversals: true, combination_based: false, notes: null },
    cards,
  };
}

/** A round deck with banded orientation (SPEC §7.2), for the dial. */
export const BANDED_MODEL: OrientationModel = {
  type: 'banded',
  bands: [
    { key: 'upright', from: 337.5, to: 22.5, label: { en: 'Upright' } },
    { key: 'right_tilt', from: 22.5, to: 157.5, label: { en: 'Right tilt' }, fallback: 'upright' },
    { key: 'reversed', from: 157.5, to: 202.5, label: { en: 'Reversed' } },
    { key: 'left_tilt', from: 202.5, to: 337.5, label: { en: 'Left tilt' }, fallback: 'reversed' },
  ],
} as OrientationModel;

const SPREADS: Record<string, string> = {
  'horseshoe-7': horseshoeYaml,
  'single-card': singleYaml,
  'three-card': threeYaml,
  'celtic-cross-10': celticYaml,
};

export function spread(id: keyof typeof SPREADS & string, chain = CHAIN): SpreadDetail {
  const s = yaml<Lenient<SpreadManifest> & { needs_owner_review?: boolean }>(
    SPREADS[id] as string,
    'spread.yaml',
  );
  const positions = expandSpread(s);
  return {
    ref: `${s.id}@${s.version}`,
    id: s.id,
    version: s.version,
    name: text(s.name as I18nValue, chain),
    name_i18n: i18nObject(s.name as I18nValue),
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
    needs_owner_review: s.needs_owner_review ?? false,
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
      label: text(p.label as I18nValue | undefined, chain) || p.key,
      meaning: text(p.meaning as I18nValue | undefined, chain) || null,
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

export const loggedIn: SessionInfo = {
  state: 'logged_in',
  csrf_token: 'csrf-test-token-0123456789',
  user: { name: 'Mei', ui_locale: 'en' },
};

/** A logged-in session of an instance with accounts (MU); `loggedIn` above stays the one-person shape without them. */
export const loggedInAs = (username: string, role: 'admin' | 'member' = 'member'): SessionInfo => ({
  ...loggedIn,
  user: { name: 'Mei', ui_locale: 'en', username, role },
});

/** A logged-in session of a server whose diary is in PostgreSQL (M11): the purge dialogs then say what a delete leaves behind. */
export const loggedInOnPostgres: SessionInfo = {
  state: 'logged_in',
  csrf_token: 'csrf-test-token-0123456789',
  user: { name: 'Mei', ui_locale: 'en' },
  storage: 'postgres',
};

/** The same on SQLite: a server of this version says so; an older one says nothing (`loggedIn`), and the dialogs treat both alike. */
export const loggedInOnSqlite: SessionInfo = { ...loggedInOnPostgres, storage: 'sqlite' };

/** The login screen; `usernameRequired` is what the server says once two or more accounts can log in. */
export const loggedOut = (usernameRequired?: boolean): SessionInfo => ({
  state: 'logged_out',
  csrf_token: 'csrf-test-token-0123456789',
  ...(usernameRequired === undefined ? {} : { username_required: usernameRequired }),
});

export function settings(overrides: Partial<Settings> = {}): Settings {
  return {
    name: 'Mei',
    tz: TZ,
    locale_chain: ['en'],
    ui_locale: 'en',
    card_language: 'auto',
    default_deck_id: 'rws-1909',
    default_spread_id: 'horseshoe-7',
    show_streaks: false,
    redaction_defaults: { clipboard: 'none', file: 'none' },
    default_entity_redaction: 'none',
    bundle_defaults: { template_id: null, max_tokens: 8000 },
    saved_filters: [],
    late_zi_next_day: false,
    redaction_options: { keep_birth_data: false, keep_locations: false, coarsen_dates: null },
    backup_enabled: true,
    backup_time: '03:30',
    backup_keep: 7,
    ics_feed_url: null,
    providers: [],
    updated_at: NOW,
    ...overrides,
  };
}

export const ids = {
  reading: '0192f3b2-7c1e-7a00-8000-000000000001',
  reading2: '0192f3b2-7c1e-7a00-8000-000000000002',
  placement: (n: number) => `0192f3b2-7c1e-7b00-8000-${String(n).padStart(12, '0')}`,
  interpretation: '0192f3b2-7c1e-7c00-8000-000000000001',
  prediction: '0192f3b2-7c1e-7d00-8000-000000000001',
  exportRecord: '0192f3b2-7c1e-7e00-8000-000000000001',
};

/** A saved horseshoe reading with the given card keys in position order. */
export function readingDetail(
  cardKeys: string[] = [
    'pentacles-08',
    'swords-02',
    'major-18',
    'wands-05',
    'swords-queen',
    'major-14',
    'cups-03',
  ],
  overrides: Partial<ReadingDetail['reading']> = {},
): ReadingDetail {
  const deck = rwsDeck();
  const sp = spread('horseshoe-7');
  const placements = cardKeys.map((key, i) => {
    const position = sp.positions[i] ?? null;
    return {
      id: ids.placement(i + 1),
      role: 'position' as const,
      position_key: position?.key ?? null,
      clarifies: null,
      card_ref: `rws-1909/${key}`,
      deck_override: null,
      rotation_deg: i === 1 ? 180 : 0,
      orientation_key: i === 1 ? 'reversed' : 'upright',
      sequence: i + 1,
      face_down: false,
      note: null,
    };
  });
  const reading = {
    id: ids.reading,
    kind: 'reading' as const,
    status: 'complete' as const,
    method: 'tarot',
    occurred_at: NOW,
    tz: TZ,
    location: null,
    querent: { type: 'self' as const },
    reader: { type: 'self' as const },
    question: 'When will the Lighthouse beta be ready?',
    question_category: null,
    context_notes: 'Drew after the planning call.',
    deck_ref: deck.ref,
    spread_ref: sp.ref,
    placements,
    cast: null,
    mentions: [],
    tags: ['work'],
    attachments: [],
    context_snapshots: [],
    privacy: 'private' as const,
    session: null,
    revision: 1,
    created_at: NOW,
    updated_at: NOW,
    deleted_at: null,
    ...overrides,
  };
  return {
    reading,
    querent_name: null,
    deck: { ref: deck.ref, name: deck.name, installed: true },
    spread: sp,
    placements: reading.placements.map((p) => {
      const card = deck.cards.find((c) => c.card_ref === p.card_ref) ?? null;
      return {
        ...p,
        deck_ref: deck.ref,
        card,
        orientation_label: deck.orientation_labels[p.orientation_key] ?? null,
        position: sp.positions.find((pos) => pos.key === p.position_key) ?? null,
      };
    }),
    attachments: [],
    interpretations: [],
    predictions: [],
    followups: [],
    revision_count: reading.revision,
  };
}

export function readingSummary(detail: ReadingDetail = readingDetail()): ReadingSummary {
  const r = detail.reading;
  return {
    id: r.id,
    kind: r.kind,
    status: r.status,
    method: r.method,
    occurred_at: r.occurred_at,
    tz: r.tz,
    question: r.question,
    question_category: r.question_category,
    privacy: r.privacy,
    revision: r.revision,
    querent: r.querent,
    querent_name: null,
    deck: detail.deck,
    spread: detail.spread
      ? { ref: detail.spread.ref, name: detail.spread.name, installed: true }
      : null,
    cards: detail.placements.map((p) => ({
      placement_id: p.id,
      role: p.role,
      position_key: p.position_key,
      card_ref: p.card_ref,
      name: p.card?.name ?? p.card_ref,
      orientation_key: p.orientation_key,
      orientation_label: p.orientation_label,
      thumb_url: null,
    })),
    tags: r.tags,
    photo_count: 0,
    thumb_url: null,
    interpretation_count: detail.interpretations.length,
    open_prediction_count: 0,
    latest_outcome: null,
    snippet: null,
    created_at: r.created_at,
    updated_at: r.updated_at,
    deleted_at: r.deleted_at,
  };
}
