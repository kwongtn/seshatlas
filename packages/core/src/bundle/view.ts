// The bundle as prepared data: pack text resolved for the locale chain, record text redacted once.
// Markdown (./markdown.ts) and the sidecar (./sidecar.ts) are both rendered from this.
import { shortId } from '../ids.js';
import type { MeaningLayer, ResolvedMeaning } from '../meanings/resolve.js';
import { getAdapter } from '../methods/registry.js';
import type { Lenient } from '../packs/types.js';
import type { Redactor } from '../redaction/redactor.js';
import type { RedactableEntity } from '../redaction/types.js';
import { wallClock } from '../time.js';
import { ROLE_TITLES } from './constants.js';
import type { BundleInput, BundlePlacement, ContextText } from './input.js';
import type { BundleSidecar } from './sidecar.js';
import {
  bandHint,
  degrees,
  display,
  listItem,
  local,
  noHeadings,
  orientationLabel,
  orientationName,
  orientationSummary,
  orientationText,
  primary,
  shows,
} from './text.js';

export interface EntityView {
  id: string;
  name: string;
  type: string;
  relationship: string | null;
  summary: string | null;
  birth: string | null;
  stories: { date: string; text: string }[];
}

/** An adapter's facts: the sidecar form and the Markdown body of `## Method facts`. */
export interface MethodFactsView {
  sidecar: NonNullable<BundleSidecar['facts']>;
  text: string;
}

export interface MeaningView {
  sequence: number;
  card_ref: string;
  heading: string;
  /** `general` lines are the card general text, the third thing the budget trims. */
  lines: { text: string; general?: boolean }[];
  keywords: string[];
  text: string | null;
  orientation_text: string | null;
  orientation_text_key: string | null;
  position_text: string | null;
  hint: string | null;
  /** The hint as a meaning line, shown with `orientation_hints`. */
  hint_line: string | null;
  notes: { text: string; layer: string }[];
  sources: { field: string; layer: string; op: string }[];
}

export interface PlacementView {
  placement_id: string | null;
  role: string;
  sequence: number;
  position_key: string | null;
  position_order: number | null;
  position_label: string | null;
  card_ref: string;
  card_name: string | null;
  card_name_en: string | null;
  canonical: string | null;
  orientation_key: string;
  orientation_label: string | null;
  rotation_deg: number;
  shows_rotation: boolean;
  face_down: boolean;
  deck_override: string | null;
  clarifies: string | null;
  note: string | null;
  /** Rendered pieces. */
  role_title: string;
  position_cell: string;
  card_cell: string;
  orientation_cell: string;
}

export interface RelatedView {
  date: string;
  question: string;
  spread: string | null;
  cards: { name: string; orientation_key: string }[];
  outcome: string | null;
  outcome_text: string | null;
  rating: number | null;
}

export interface View {
  title: string;
  reading: {
    id: string | null;
    short_id: string | null;
    kind: string;
    method: string;
    occurred_at: string;
    tz: string;
    location: {
      name?: string | undefined;
      lat?: number | undefined;
      lon?: number | undefined;
    } | null;
    querent: { type: 'self' | 'entity' | 'anonymous'; label: string | null };
    question: string;
    question_category: string | null;
    context_notes: string;
    tags: string[];
    revision: number;
    deck_ref: string | null;
    spread_ref: string | null;
  } | null;
  deck: { ref: string; name: string; orientation: string } | null;
  spread: {
    ref: string;
    name: string;
    positions: { key: string; order: number; label: string; meaning: string | null }[];
  } | null;
  positions: PlacementView[];
  extras: PlacementView[];
  meanings_allowed: boolean;
  meanings: MeaningView[];
  facts: MethodFactsView | null;
  querent: {
    kind: 'self' | 'anonymous' | 'entity' | 'role';
    text: string;
    entity: EntityView | null;
  } | null;
  entities: EntityView[];
  related: RelatedView[];
  calendar: ContextText[];
  astro: ContextText[];
  charts: ContextText[];
  attachments: { name: string; caption: string | null }[];
  previous: {
    id: string;
    date: string;
    author: string;
    body: string;
    summary: string | null;
  } | null;
}

const safeWall = (ts: string, tz: string) => {
  try {
    return wallClock(ts, tz);
  } catch {
    return ts.slice(0, 19);
  }
};

const layerTag = (l: Lenient<MeaningLayer>) => (l.kind === 'overlay' ? `overlay:${l.id}` : l.kind);

function tags(m: Lenient<ResolvedMeaning>, field: string): string {
  const seen = [
    ...new Set(m.sources.filter((s) => s.field === field).map((s) => layerTag(s.layer))),
  ];
  return seen.map((t) => ` [${t}]`).join('');
}

function placementView(p: BundlePlacement, input: BundleInput, R: Redactor): PlacementView {
  const chain = input.locale_chain;
  const pos = input.spread?.positions.find((x) => x.key === p.position_key);
  const posFallback = input.spread?.default_locale;
  const card = p.card;
  const cardName = card ? (local(card.name, chain, card.default_locale) ?? card.key) : null;
  return {
    placement_id: R.coarsenDates ? null : p.id,
    role: p.role,
    sequence: p.sequence,
    position_key: p.position_key,
    position_order: pos?.order ?? null,
    position_label: pos ? (local(pos.label, chain, posFallback) ?? pos.key) : p.position_key,
    card_ref: p.card_ref,
    card_name: cardName,
    card_name_en: card ? (primary(card.name, chain, card.default_locale) ?? null) : null,
    canonical: card?.canonical ?? null,
    orientation_key: p.orientation_key,
    orientation_label:
      local(orientationLabel(p.orientation_model, p.orientation_key), chain) ?? null,
    rotation_deg: p.rotation_deg,
    shows_rotation: shows(p.orientation_model),
    face_down: p.face_down,
    deck_override: p.deck_override,
    clarifies: p.clarifies,
    note: p.note ? forms(R).item(p.note) : null,
    role_title: ROLE_TITLES[p.role] ?? p.role,
    position_cell: pos
      ? (display(pos.label, chain, posFallback) ?? pos.key)
      : (p.position_key ?? '—'),
    card_cell: card
      ? (display(card.name, chain, card.default_locale) ?? card.key)
      : `${p.card_ref} (card not installed)`,
    orientation_cell: orientationText(p.orientation_model, p.orientation_key, chain),
  };
}

function meaningView(p: BundlePlacement, v: PlacementView, input: BundleInput, R: Redactor) {
  const chain = input.locale_chain;
  const T = forms(R).item;
  const m = p.meaning;
  const model = p.orientation_model;
  const name = v.card_name_en ?? v.card_name ?? v.card_ref;
  const where =
    p.role === 'position'
      ? (primary(input.spread?.positions.find((x) => x.key === p.position_key)?.label, chain) ??
        p.position_key ??
        'position')
      : p.role;
  const heading = `### ${name}${model.type === 'none' ? '' : ` — ${p.orientation_key}`} (${where})`;
  const hintText = local(bandHint(model, p.orientation_key), chain);
  const continuous = model.type === 'continuous' ? local(model.continuous_hint, chain) : undefined;
  const view: MeaningView = {
    sequence: p.sequence,
    card_ref: p.card_ref,
    heading,
    lines: [],
    keywords: (m?.keywords ?? []).map(T),
    text: m?.text ? T(m.text) : null,
    orientation_text: m?.orientation_text ? T(m.orientation_text) : null,
    orientation_text_key: m?.orientation_text_key ?? null,
    position_text: m?.position_text ? T(m.position_text) : null,
    hint: hintText ?? continuous ?? null,
    hint_line: hintText
      ? `- Orientation hint (${orientationName(model, p.orientation_key, chain)}): ${hintText} [deck]`
      : continuous
        ? `- Orientation (${degrees(p.rotation_deg)}): ${continuous} [deck]`
        : null,
    notes: (m?.notes ?? []).map((n) => ({ text: T(n.text), layer: layerTag(n.layer) })),
    sources: (m?.sources ?? []).map((s) => ({
      field: s.field,
      layer: layerTag(s.layer),
      op: s.op,
    })),
  };
  if (!m) {
    view.lines.push({ text: '- (no meaning available)' });
    return view;
  }
  if (view.keywords.length)
    view.lines.push({ text: `- Keywords: ${view.keywords.join(', ')}${tags(m, 'keywords')}` });
  if (view.text && view.text !== view.orientation_text)
    view.lines.push({ text: `- General: ${view.text}${tags(m, 'text')}`, general: true });
  if (view.orientation_text) {
    const key = view.orientation_text_key ?? p.orientation_key;
    const label =
      key === p.orientation_key
        ? orientationName(model, key, chain)
        : `${orientationName(model, key, chain)} (for ${orientationName(model, p.orientation_key, chain)})`;
    view.lines.push({ text: `- ${label}: ${view.orientation_text}${tags(m, 'orientation_text')}` });
  }
  if (view.position_text) {
    const spreadName = primary(input.spread?.name, chain) ?? 'spread';
    view.lines.push({
      text: `- Position note (${spreadName}, ${where}): ${view.position_text}${tags(m, 'position_text')}`,
    });
  }
  for (const n of view.notes)
    view.lines.push({
      text: `- ${n.layer === 'base' ? 'Note' : 'Personal note'}: ${n.text} [${n.layer}]`,
    });
  if (!view.lines.length) view.lines.push({ text: '- (no meaning text)' });
  return view;
}

/** Record text as a paragraph, inside one line, or as a list item (see ./text.ts). */
function forms(R: Redactor) {
  const block = (s: string) => noHeadings(R.text(s));
  return {
    block,
    line: (s: string) => R.text(s).replace(/\s*\r?\n\s*/g, ' '),
    item: (s: string) => listItem(block(s)),
  };
}

function entityView(e: RedactableEntity, R: Redactor): EntityView {
  const f = forms(R);
  const b = R.birth(e.birth);
  const time = b?.time_known === 'approximate' ? ', approximate time' : '';
  const birth = b
    ? `Birth: ${b.date}${b.time ? ` ${b.time}` : ''}${b.tz ? ` (${b.tz})` : ''}${time}${b.calendar === 'lunar' ? ', lunar calendar' : ''}${b.place ? `, ${f.line(b.place)}` : ''}.`
    : null;
  return {
    id: e.id,
    name: R.entityName(e),
    type: e.type,
    relationship: e.relationship ? f.line(e.relationship) : null,
    summary: e.summary?.trim() ? f.block(e.summary.trim()) : null,
    birth,
    stories: [...(e.stories ?? [])]
      .sort((a, b2) =>
        a.date < b2.date ? -1 : a.date > b2.date ? 1 : (a.id ?? '') < (b2.id ?? '') ? -1 : 0,
      )
      .map((s) => ({ date: R.date(s.date), text: f.item(s.text) })),
  };
}

const orientationSuffix = (key: string) =>
  key === 'upright'
    ? ''
    : key === 'reversed'
      ? ' R'
      : key.startsWith('deg:')
        ? ` (${key.slice(4)}°)`
        : ` (${key})`;

/** Placements in table order: positions by spread `order` then `sequence`; extras by `sequence`. */
export function tableOrder(input: BundleInput) {
  const order = new Map(input.spread?.positions.map((p) => [p.key, p.order]));
  const rank = (p: BundlePlacement) => order.get(p.position_key ?? '') ?? Number.MAX_SAFE_INTEGER;
  const bySeq = (a: BundlePlacement, b: BundlePlacement) => a.sequence - b.sequence;
  return {
    positions: input.placements
      .filter((p) => p.role === 'position')
      .sort((a, b) => rank(a) - rank(b) || bySeq(a, b)),
    extras: input.placements.filter((p) => p.role !== 'position').sort(bySeq),
  };
}

function methodFacts(
  method: string,
  input: BundleInput,
  placed: readonly BundlePlacement[],
): MethodFactsView | null {
  const adapter = getAdapter(method);
  const data = adapter?.derive({
    placements: placed,
    spread: input.spread?.positions ?? [],
    cast: input.reading?.cast ?? null,
    method: input.method_data ?? null,
  });
  if (!adapter || data == null || typeof data !== 'object') return null;
  const text = adapter.renderBundleSection({ method }, data, { locale_chain: input.locale_chain });
  // Tarot keeps its own sidecar shape (byte-stable); the others carry their adapter id.
  const sidecar = adapter.id === 'tarot' ? data : { adapter: adapter.id, ...data };
  // Pack text (hexagram, card and trigram names, line texts) sits in these lines: it must not forge a heading (ADR-0042).
  return text ? { sidecar: sidecar as MethodFactsView['sidecar'], text: noHeadings(text) } : null;
}

export function buildView(input: BundleInput, R: Redactor): View {
  const chain = input.locale_chain;
  const f = forms(R);
  const r = input.reading;
  const wall = r ? safeWall(r.occurred_at, r.tz) : '';
  const date = R.coarsenDates ? wall.slice(0, 7) : wall.slice(0, 16).replace('T', ' ');
  const title = r
    ? `# Reading${R.coarsenDates ? '' : ` ${shortId(r.id)}`} — ${date} (${r.tz})`
    : `# Reading history — ${f.line(input.history_label ?? 'related readings')}`;
  const { positions, extras } = tableOrder(input);
  const placed = [...positions, ...extras];
  const views = new Map(placed.map((p) => [p, placementView(p, input, R)]));
  const pv = (p: BundlePlacement) => views.get(p) as PlacementView;
  for (const p of extras) {
    if (p.role !== 'clarifier' || !p.clarifies) continue;
    const target = placed.find((x) => x.id.toLowerCase() === p.clarifies?.toLowerCase());
    const pos = input.spread?.positions.find((x) => x.key === p.clarifies);
    const name = target
      ? target.role === 'position'
        ? pv(target).position_cell
        : pv(target).card_cell
      : pos
        ? (display(pos.label, chain, input.spread?.default_locale) ?? pos.key)
        : p.clarifies;
    pv(p).role_title = `Clarifier (for ${name})`;
  }
  const q = r?.querent;
  const querentEntity = input.querent ? entityView(input.querent, R) : null;
  return {
    title,
    reading: r && {
      id: R.coarsenDates ? null : r.id,
      short_id: R.coarsenDates ? null : shortId(r.id),
      kind: r.kind,
      method: r.method,
      occurred_at: R.coarsenDates ? wall.slice(0, 7) : r.occurred_at,
      tz: r.tz,
      location: R.location(r.location),
      querent: {
        type: q?.type ?? 'self',
        label:
          q?.type === 'anonymous'
            ? f.line(q.label)
            : q?.type === 'entity'
              ? (querentEntity?.name ?? null)
              : null,
      },
      question: f.block(r.question),
      question_category: r.question_category ? f.line(r.question_category) : null,
      context_notes: f.block(r.context_notes),
      tags: r.tags.map(f.line),
      revision: r.revision,
      deck_ref: r.deck_ref,
      spread_ref: r.spread_ref,
    },
    deck: input.deck && {
      ref: input.deck.ref,
      name: primary(input.deck.name, chain, input.deck.default_locale) ?? input.deck.ref,
      orientation: orientationSummary(input.deck.orientation_model),
    },
    spread: input.spread && {
      ref: input.spread.ref,
      name: primary(input.spread.name, chain, input.spread.default_locale) ?? input.spread.ref,
      positions: [...input.spread.positions]
        .sort((a, b) => a.order - b.order)
        .map((p) => {
          const meaning = local(p.meaning, chain, input.spread?.default_locale);
          return {
            key: p.key,
            order: p.order,
            label: primary(p.label, chain, input.spread?.default_locale) ?? p.key,
            meaning: meaning ? f.item(meaning) : null,
          };
        }),
    },
    positions: positions.map(pv),
    extras: extras.map(pv),
    meanings_allowed: input.deck?.meanings_in_bundle ?? true,
    meanings: placed.map((p) => meaningView(p, pv(p), input, R)),
    facts: r ? methodFacts(r.method, input, placed) : null,
    querent: !q
      ? null
      : q.type === 'self'
        ? { kind: 'self', text: 'Self.', entity: null }
        : q.type === 'anonymous'
          ? { kind: 'anonymous', text: `Anonymous: ${f.line(q.label)}.`, entity: null }
          : R.profile === 'strip' && input.querent
            ? { kind: 'role', text: `${R.entityName(input.querent)}.`, entity: null }
            : {
                kind: 'entity',
                text: querentEntity ? '' : 'An entity without details.',
                entity: querentEntity,
              },
    entities: input.entities.map((e) => entityView(e, R)),
    related: input.related.map((x) => ({
      date: R.date(safeWall(x.occurred_at, x.tz).slice(0, 10)),
      question: f.line(x.question),
      spread: x.spread_name ? (primary(x.spread_name, chain) ?? null) : null,
      cards: x.cards.map((c) => ({
        name: primary(c.name, chain) ?? '?',
        orientation_key: c.orientation_key,
      })),
      outcome: x.outcome?.outcome ?? null,
      outcome_text: x.outcome?.text.trim() ? f.line(x.outcome.text.trim()) : null,
      rating: x.rating,
    })),
    calendar: input.calendar.map((c) => ({ ...c, text: f.block(c.text) })),
    astro: input.astro.map((c) => ({ ...c, text: f.block(c.text) })),
    charts: input.charts.map((c) => ({ ...c, text: f.block(c.text) })),
    attachments: input.attachments.map((a) => ({
      name: f.line(a.name),
      caption: a.caption?.trim() ? f.line(a.caption.trim()) : null,
    })),
    previous: input.previous && {
      id: input.previous.id,
      date: R.date(input.previous.created_at.slice(0, 10)),
      author:
        input.previous.author.type === 'llm'
          ? `${input.previous.author.name} (${input.previous.author.provider}/${input.previous.author.model})`
          : 'the user',
      body: R.text(input.previous.body_markdown.trim()),
      summary: input.previous.summary?.trim() ? R.text(input.previous.summary.trim()) : null,
    },
  };
}

export const relatedLine = (x: RelatedView) =>
  [
    `- ${x.date}`,
    `"${x.question}"`,
    ...(x.spread ? [x.spread] : []),
    x.cards.map((c) => `${c.name}${orientationSuffix(c.orientation_key)}`).join(', ') || 'no cards',
    x.outcome
      ? `outcome: ${x.outcome}${x.outcome_text ? ` (${x.outcome_text})` : ''}`
      : 'no follow-up yet',
    ...(x.rating !== null ? [`rating ${x.rating}/5`] : []),
  ].join(' · ');
