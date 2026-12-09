// Gathers a BundleInput for the LLM-core renderer (docs/handoffs/llm-core.md §1). The server only
// collects data: the renderer writes the Markdown and redacts. P10: previous interpretations and
// related readings come from accepted, non-deleted records only. P7 / SPEC §9: every entity the
// bundle names (querent, reader, mentions, related readings; trashed ones too) is passed to the
// redactor and the consent gate; related readings naming an entity that may not leave are left out.
import {
  AppError,
  type BundleCard,
  type BundleInput,
  type BundleOptions,
  type BundlePlacement,
  type BundleResult,
  CHART_PROVIDER_IDS,
  chartLanguageChoice,
  chartPlaceMayLeave,
  chartsMayLeave,
  type DeckCard,
  defaultTemplateFor,
  effectiveLocaleChain,
  expandSpread,
  type LoadedDeck,
  type LoadedPrompts,
  orientationModelFor,
  PACK_REF,
  type PersonalNames,
  type PromptBlock,
  parseCardRef,
  type Reading,
  type ReadingFilter,
  type RedactableEntity,
  type RelatedReading,
  renderBundle,
  resolveProfile,
  snapshotContextText,
  wallClock,
} from '@seshatlas/core';
import { and, asc, desc, eq, inArray, isNull, notInArray, sql } from 'drizzle-orm';
import type { z } from 'zod';
import { personalNames } from '../annotations/names.js';
import {
  type ChartId,
  chartVariables,
  ensureEntitySnapshots,
  onIds,
  PLACE_GATED,
} from '../context/charts.js';
import { ensureSnapshots, providerOptions } from '../context/snapshots.js';
import type { AppContext } from '../context.js';
import { jsonArrayHas, jsonAt } from '../db/fragments.js';
import { attachments, entities, followups, interpretations } from '../db/schema.js';
import { entityRow, exportAllowed, redactableEntities } from '../entities/store.js';
import { meaningFor } from '../packs/meaning.js';
import { personalPack } from '../packs/personal-prompts.js';
import type { Installed } from '../packs/registry.js';
import { lineCardCount } from '../packs/views.js';
import { filterConditions } from '../readings/list.js';
import { methodDataFor } from '../readings/method-context.js';
import { entityRefs, readingRow, toReading } from '../readings/store.js';
import { acceptedInterpretation } from '../readings/views.js';
import { matchingRowids } from '../search/fts.js';
import { redactsUnlinkedNames, type SettingsDoc, settingsDoc } from '../settings/store.js';
import { serverNow, userNow } from '../time.js';
import { collectStrings, relevantNameOnly } from './relevant.js';

type Options = z.output<typeof BundleOptions>;
/** `mcp`: a connected app; its profile comes from the client's setting, not the owner's clipboard default. */
export type Destination = 'clipboard' | 'file' | 'mcp';

const RELATED_MAX = 20;

/** The chart ids the `charts` section carries (behind the chart gate). `lunar` and `moon` stay a separate, ungated list: never add a chart id to it. */
export const BUNDLE_CHART_IDS: readonly string[] = CHART_PROVIDER_IDS;

function bundleCard(
  deck: Installed<LoadedDeck>,
  card: DeckCard,
  names: PersonalNames,
  chain: readonly string[],
): BundleCard {
  const dl = deck.loaded.manifest.default_locale ?? undefined;
  return {
    key: card.key,
    canonical: card.canonical ?? null,
    // The person's own wording is part of the names the renderer resolves (their notes are not: ADR-0043).
    name: names.apply('card', deck.pack_id, card.key, card.name, chain, dl) ?? card.name,
    default_locale: deck.loaded.manifest.default_locale ?? null,
    arcana: card.arcana ?? null,
    suit: card.suit ?? null,
    rank: card.rank ?? null,
    number: card.number ?? null,
    correspondences: card.correspondences ?? {},
  };
}

function findCard(app: AppContext, deckRef: string | null, cardRef: string) {
  const deck = deckRef ? app.packs.resolve('deck', deckRef) : undefined;
  const card = deck?.loaded.manifest.cards.find((c) => c.key === parseCardRef(cardRef).card_key);
  return deck && card ? { deck, card } : undefined;
}

async function placementsOf(
  app: AppContext,
  userId: string,
  r: Reading,
  chain: readonly string[],
): Promise<BundlePlacement[]> {
  const spreadId = r.spread_ref ? r.spread_ref.slice(0, r.spread_ref.lastIndexOf('@')) : undefined;
  const names = await personalNames(app, userId);
  return await Promise.all(
    r.placements.map(async (p): Promise<BundlePlacement> => {
      const found = findCard(app, p.deck_override ?? r.deck_ref, p.card_ref);
      if (!found) return { ...p, card: null, orientation_model: { type: 'none' }, meaning: null };
      const { deck, card } = found;
      return {
        ...p,
        card: bundleCard(deck, card, names, chain),
        orientation_model: orientationModelFor(
          deck.loaded.manifest,
          card,
        ) as BundlePlacement['orientation_model'],
        meaning: await meaningFor(app, userId, deck, {
          cardKey: card.key,
          orientationKey: p.orientation_key,
          localeChain: chain,
          spread:
            p.role === 'position' && p.position_key && spreadId
              ? { id: spreadId, position_key: p.position_key }
              : undefined,
        }),
      };
    }),
  );
}

/** Default history: readings sharing an entity querent, a tag or a mention (M2: tags in practice). */
function relatedFilterSql(r: Reading) {
  const parts = [];
  if (r.querent.type === 'entity') parts.push(sql`r.querent_key = ${r.querent.id}`);
  if (r.tags.length)
    parts.push(
      sql`EXISTS (SELECT 1 FROM reading_tags t WHERE t.reading_id = r.id AND t.name IN ${r.tags})`,
    );
  for (const m of r.mentions) parts.push(jsonArrayHas(sql`r.mentions`, m));
  return parts.length ? sql`(${sql.join(parts, sql` OR `)})` : undefined;
}

/** Entities that may not leave the system at all (SPEC §9 consent gate), trashed ones included. */
async function blockedEntities(app: AppContext, userId: string): Promise<string[]> {
  return (
    await app.db.rows(
      app.db
        .select({ id: entities.id, is_client: entities.is_client, consent: entities.consent })
        .from(entities)
        .where(eq(entities.user_id, userId)),
    )
  )
    .filter((e) => !exportAllowed(e))
    .map((e) => e.id);
}

/** On `r` = readings: the reading names none of `ids` as querent, reader or mention. */
function namesNone(ids: readonly string[]) {
  if (!ids.length) return undefined;
  return sql`NOT (r.querent_key IN ${ids} OR coalesce(${jsonAt(sql`r.reader`, 'id')}, '') IN ${ids}
    OR EXISTS (SELECT 1 FROM reading_mentions m WHERE m.reading_id = r.id AND m.entity_id IN ${ids}))`;
}

interface Related {
  readings: RelatedReading[];
  /** Entities the related readings name (querent, reader, mentions). */
  entityIds: string[];
}

async function relatedReadings(
  app: AppContext,
  userId: string,
  exclude: string | null,
  filter: Partial<ReadingFilter> | undefined,
  around: Reading | null,
  blocked: readonly string[],
  chain: readonly string[],
): Promise<Related> {
  const names = await personalNames(app, userId);
  const where = filterConditions(userId, filter ?? {});
  const allowed = namesNone(blocked);
  if (allowed) where.push(allowed);
  // P7: a history filter's text query narrows what leaves, like it narrows the list.
  const fts = filter?.q ? matchingRowids(filter.q) : undefined;
  if (filter?.q && !fts) return { readings: [], entityIds: [] };
  if (fts) where.push(sql`r.seq IN (SELECT rowid FROM (${fts.sql}))`);
  if (!filter) {
    const share = around ? relatedFilterSql(around) : undefined;
    if (!share) return { readings: [], entityIds: [] };
    where.push(share);
  }
  if (exclude) where.push(sql`r.id <> ${exclude}`);
  // scope: where[] is filterConditions(userId, ...) built above
  const ids = (
    await app.db.rawRows<{ id: string }>(
      sql`SELECT r.id AS id FROM readings r WHERE ${sql.join(where, sql` AND `)}
          ORDER BY r.occurred_ms DESC, r.id DESC LIMIT ${RELATED_MAX}`,
    )
  ).map((x) => x.id);
  const latest = new Map<string, typeof followups.$inferSelect>();
  if (ids.length)
    for (const f of await app.db.rows(
      app.db
        .select()
        .from(followups)
        .where(and(inArray(followups.reading_id, ids), isNull(followups.deleted_at)))
        .orderBy(desc(followups.recorded_ms), desc(followups.id)),
    ))
      if (!latest.has(f.reading_id)) latest.set(f.reading_id, f);
  const entityIds = new Set<string>();
  // sequential: entityIds keeps the order of the readings
  const readings = [];
  for (const id of ids) {
    const row = await readingRow(app.db, id);
    if (!row) continue;
    const r = await toReading(app.db, row, false);
    for (const e of entityRefs(r)) entityIds.add(e);
    const spread = r.spread_ref ? app.packs.resolve('spread', r.spread_ref) : undefined;
    const f = latest.get(id);
    readings.push({
      id: r.id,
      occurred_at: r.occurred_at,
      tz: r.tz,
      question: r.question,
      spread_name: spread
        ? (names.apply(
            'spread',
            spread.pack_id,
            PACK_REF,
            spread.loaded.manifest.name,
            chain,
            'en',
          ) ?? null)
        : null,
      cards: r.placements.map((p) => {
        const f = findCard(app, p.deck_override ?? r.deck_ref, p.card_ref);
        return {
          name: f
            ? (names.apply(
                'card',
                f.deck.pack_id,
                f.card.key,
                f.card.name,
                chain,
                f.deck.loaded.manifest.default_locale ?? undefined,
              ) ?? f.card.name)
            : p.card_ref,
          orientation_key: p.orientation_key,
        };
      }),
      outcome: f ? { outcome: f.outcome, text: f.text } : null,
      rating: f?.rating ?? null,
    });
  }
  return { readings, entityIds: [...entityIds] };
}

async function promptFor(
  app: AppContext,
  userId: string,
  options: Options,
  s: SettingsDoc,
  method: string,
): Promise<BundleInput['prompt']> {
  const id = options.template_id ?? s.bundle_defaults.template_id ?? defaultTemplateFor(method);
  const mine = await personalPack(app, userId);
  const packs = [...app.packs.ofKind('prompts').filter((p) => p.enabled), ...(mine ? [mine] : [])];
  let found:
    | {
        pack: Installed<LoadedPrompts>;
        template: NonNullable<LoadedPrompts['manifest']['templates']>[number];
      }
    | undefined;
  for (const pack of packs)
    for (const t of pack.loaded.manifest.templates ?? [])
      if (
        t.id === id &&
        (options.template_version === undefined || t.version === options.template_version)
      )
        if (!found || t.version > found.template.version) found = { pack, template: t };
  if (!found)
    throw new AppError('REFERENCE_INVALID', {
      errors: [
        {
          code: 'TEMPLATE_UNKNOWN',
          detail: `No installed template ${id}`,
          pointer: '/body/template_id',
        },
      ],
    });
  const own = found.pack;
  const blocks: PromptBlock[] = [
    ...own.loaded.manifest.blocks,
    ...packs.filter((p) => p !== own).flatMap((p) => p.loaded.manifest.blocks),
  ];
  // The composer's unsaved edits (ADR-0041): its blocks, order and variables on top of the chosen template.
  const d = options.template_draft;
  const template = d
    ? { ...found.template, blocks: d.blocks, order_mode: d.order_mode, variables: d.variables }
    : found.template;
  return { template, blocks };
}

function describeFilter(f: Partial<ReadingFilter>): string {
  const parts: string[] = [];
  if (f.tags?.length) parts.push(`tags ${f.tags.join(', ')}`);
  if (f.querent) parts.push(`querent ${f.querent}`);
  if (f.deck_id) parts.push(`deck ${f.deck_id}`);
  if (f.spread_id) parts.push(`spread ${f.spread_id}`);
  if (f.canonical?.length) parts.push(`cards ${f.canonical.join(', ')}`);
  if (f.q) parts.push(`"${f.q}"`);
  if (f.from || f.to) parts.push(`${f.from?.slice(0, 10) ?? '…'} to ${f.to?.slice(0, 10) ?? '…'}`);
  return parts.join(' · ') || 'all readings';
}

async function attachmentNames(
  app: AppContext,
  r: Reading,
  coarsen: boolean,
): Promise<BundleInput['attachments']> {
  // scope: by id of the caller's reading r
  const rows = await app.db.rows(
    app.db
      .select()
      .from(attachments)
      .where(
        and(
          eq(attachments.owner_type, 'reading'),
          eq(attachments.owner_id, r.id),
          isNull(attachments.deleted_at),
        ),
      )
      .orderBy(asc(attachments.created_at), asc(attachments.id)),
  );
  const stamp = wallClock(r.occurred_at, r.tz).slice(0, 16).replace('T', '-').replace(':', '');
  // `coarsen_dates: month`: the name must not carry the day and time either.
  return rows.map((a, i) => ({
    name: coarsen ? `photo-${i + 1}.${a.ext}` : `photo-${stamp}${i ? `-${i + 1}` : ''}.${a.ext}`,
    caption: a.caption,
  }));
}

async function previousFor(
  app: AppContext,
  r: Reading,
  wanted: string | undefined,
): Promise<BundleInput['previous']> {
  const rows = await app.db.rows(
    app.db
      .select()
      .from(interpretations)
      .where(and(eq(interpretations.reading_id, r.id), acceptedInterpretation))
      .orderBy(desc(interpretations.created_at), desc(interpretations.id)),
  );
  const row = wanted ? rows.find((i) => i.id === wanted) : rows[0];
  if (wanted && !row)
    throw new AppError('REFERENCE_INVALID', {
      errors: [
        {
          code: 'INTERPRETATION_UNKNOWN',
          detail: 'Not an interpretation of this reading',
          pointer: '/body/interpretation_id',
        },
      ],
    });
  return row
    ? {
        id: row.id,
        created_at: row.created_at,
        author: row.author,
        body_markdown: row.body_markdown,
        summary: row.structured?.summary ?? null,
      }
    : null;
}

const consentRefused = (ids: readonly string[], detail: string) =>
  new AppError('CONSENT_REQUIRED', {
    detail,
    // `detail` of each finding is the entity id: the UI names it and links to its consent form.
    errors: ids.map((id) => ({ code: 'CONSENT_REQUIRED', detail: id })),
  });

const strip = ({ deleted: _d, ...e }: RedactableEntity & { deleted: boolean }) => e;

/**
 * MCP only: every entity the bundle does not name, for the redactor alone. A name typed into a question,
 * a note or an accepted interpretation is not a link, so it must be replaced too. They carry no consent
 * fields: they are not part of the bundle and must neither gate it nor appear in its ExportRecord.
 */
export async function nameOnlyEntities(
  app: AppContext,
  userId: string,
  known: ReadonlySet<string>,
) {
  const ids = (
    await app.db.rows(
      app.db
        .select({ id: entities.id })
        .from(entities)
        .where(
          known.size
            ? and(eq(entities.user_id, userId), notInArray(entities.id, [...known]))
            : eq(entities.user_id, userId),
        ),
    )
  ).map((e) => e.id);
  return [...(await redactableEntities(app.db, ids, false)).values()].map((e) => ({
    ...strip(e),
    is_client: false,
    consent: undefined,
    stories: [],
  }));
}

/** Renders the bundle for a reading (`null` reading only for the `history` variant). */
export async function renderReadingBundle(
  app: AppContext,
  userId: string,
  reading: Reading,
  options: Options,
  destination: Destination,
  /** Entities the caller may not see (MCP clients without client-entity access): left out like unconsented ones. */
  hiddenEntities: readonly string[] = [],
): Promise<Extract<BundleResult, { ok: true }>> {
  const s = await settingsDoc(app, userId);
  // Card language, else interface language, then English, then the deck's first locale (ADR-0020).
  const chain = effectiveLocaleChain({
    ui_locale: s.ui_locale,
    card_language: s.card_language,
    deck_locales: reading.deck_ref
      ? app.packs.resolve('deck', reading.deck_ref)?.loaded.manifest.locales
      : undefined,
  });
  const history = options.variant === 'history';
  const blocked = [...(await blockedEntities(app, userId)), ...hiddenEntities];
  const related = history
    ? await relatedReadings(app, userId, null, options.history_filter, reading, blocked, chain)
    : await relatedReadings(app, userId, reading.id, undefined, reading, blocked, chain);
  // History renders only the filtered readings: the anchor's own entities do not go out.
  const own = history ? [] : entityRefs(reading);
  const ents = await redactableEntities(app.db, [...new Set([...own, ...related.entityIds])], true);
  const querentId = reading.querent.type === 'entity' && !history ? reading.querent.id : null;
  const querentRow = querentId ? ents.get(querentId) : undefined;
  const querent = querentRow && !querentRow.deleted ? strip(querentRow) : null;
  const mentioned = history
    ? []
    : reading.mentions.flatMap((id) => {
        const e = ents.get(id);
        return e && !e.deleted && id !== querentId ? [strip(e)] : [];
      });
  const shown = new Set([...(querent ? [querent.id] : []), ...mentioned.map((e) => e.id)]);
  // Named but not rendered (reader, trashed ones, related readings' entities): redacted and gated.
  const relatedEntities = [...ents.values()]
    .filter((e) => !shown.has(e.id))
    .map((e) => ({ ...strip(e), stories: [] }));
  const destinationDefault = destination === 'mcp' ? 'none' : s.redaction_defaults[destination];
  const redactionOptions = {
    keep_birth_data: s.redaction_options.keep_birth_data,
    keep_locations: s.redaction_options.keep_locations,
    coarsen_dates: s.redaction_options.coarsen_dates,
  };
  const resolution = resolveProfile(destinationDefault, options.redaction_profile, [
    ...(querent ? [querent] : []),
    ...mentioned,
    ...relatedEntities,
  ]);
  if (!resolution.ok) throw consentRefused(resolution.entity_ids, resolution.message);
  // Names that are not linked to the reading (typed into a question or a note): MCP apps always have them
  // replaced; the owner's own exports do too while a profile applies and the option is on (ADR-0031).
  // `none` replaces nothing, so no lookup is needed. The matcher is built once per render.
  const wantNameOnly =
    destination === 'mcp' || (resolution.profile !== 'none' && redactsUnlinkedNames(s));
  const coarsen = resolution.profile !== 'none' && redactionOptions.coarsen_dates === 'month';
  const opts = await providerOptions(app, userId);
  const snapshots = history
    ? []
    : await ensureSnapshots(
        app,
        { type: 'reading', id: reading.id },
        { occurred_at: reading.occurred_at, tz: reading.tz, location: reading.location },
        opts,
        false,
        await userNow(app, userId),
      );
  const querentEntity = querentId ? await entityRow(app.db, querentId) : undefined;
  const entityChart = querent && querentEntity ? querentEntity : null;
  const placeOk = chartPlaceMayLeave(resolution.profile, redactionOptions);
  // The stored western snapshot holds houses and angles, which give the birth place away, and a stored Hebrew one may hold
  // the date of the sunset at it: without the place gate they are left out and the ones computed below (planets only; no
  // sunset date) take their place. `texts()` takes the first snapshot of an id, so a stored one must not be in the list.
  const stored = entityChart
    ? (await ensureEntitySnapshots(app, userId, entityChart)).snapshots.filter(
        (x) => placeOk || !PLACE_GATED.includes(x.provider_id as ChartId),
      )
    : [];
  // ziwei, bazi and western charts of the querent, read at the reading's own instant (ADR-0047). They hold the
  // birth date and time: same gate as the `charts` section (profile none, or the keep-birth-data option).
  const birthOk = chartsMayLeave(resolution.profile, redactionOptions, coarsen);
  // The chart language (ADR-0058) decides the words of the charts when the person chose one; `auto` keeps the chain.
  const chartChoice = chartLanguageChoice(s.charts);
  const chartChain = chartChoice === 'auto' ? chain : [chartChoice, ...chain];
  const chartVars = await chartVariables(
    app,
    s,
    entityChart,
    { at: reading.occurred_at, tz: reading.tz },
    chartChain[0] ?? 'en',
    !birthOk,
    !placeOk,
  );
  const charts = [...stored, ...chartVars.entries.flatMap((e) => (e.snapshot ? [e.snapshot] : []))];
  const texts = (list: typeof snapshots, ids: readonly string[], via: readonly string[] = chain) =>
    ids.flatMap((id) => {
      const snap = list.find((x) => x.provider_id === id);
      const t = snap && snapshotContextText(snap, via);
      return t ? [t] : [];
    });
  const mine = await personalNames(app, userId);
  const deckRow = reading.deck_ref ? app.packs.resolve('deck', reading.deck_ref) : undefined;
  const spreadRow = reading.spread_ref
    ? app.packs.resolve('spread', reading.spread_ref)
    : undefined;
  const sm = spreadRow?.loaded.manifest;
  const input: BundleInput = {
    reading: history ? null : reading,
    deck: deckRow
      ? {
          ref: reading.deck_ref ?? '',
          name:
            mine.apply(
              'deck',
              deckRow.pack_id,
              PACK_REF,
              deckRow.loaded.manifest.name,
              chain,
              deckRow.loaded.manifest.default_locale ?? undefined,
            ) ?? deckRow.loaded.manifest.name,
          default_locale: deckRow.loaded.manifest.default_locale ?? null,
          orientation_model: deckRow.loaded.manifest
            .orientation_model as BundlePlacement['orientation_model'],
          meanings_in_bundle: deckRow.loaded.manifest.export_policy?.meanings_in_bundle ?? true,
        }
      : null,
    spread:
      spreadRow && sm
        ? {
            ref: reading.spread_ref ?? '',
            name: mine.apply('spread', sm.id, PACK_REF, sm.name, chain, 'en') ?? sm.name,
            default_locale: null,
            positions: expandSpread(sm, lineCardCount(sm, reading.placements)).map((p) => ({
              ...p,
              label: mine.apply('position', sm.id, p.key, p.label, chain, 'en') ?? p.label,
            })),
          }
        : null,
    placements: await placementsOf(app, userId, reading, chain),
    own_wording: mine.values(),
    // Hexagram and trigram tables for the `iching` facts; other methods have none (ADR-0039).
    method_data: history
      ? undefined
      : ((await methodDataFor(app, userId, reading.method, reading.method_pack)) ?? undefined),
    querent,
    entities: mentioned,
    related_entities: relatedEntities,
    related: related.readings,
    calendar: texts(snapshots, ['lunar', 'moon']),
    astro: texts(snapshots, ['western-astrology']),
    // The chart ids that are on (a system whose switch is off is in none of the lists); lunar and moon stay ungated.
    charts: [
      ...texts(charts, ['lunar', 'moon']),
      ...texts(
        charts,
        onIds(s).filter((id) => BUNDLE_CHART_IDS.includes(id)),
        chartChain,
      ),
    ],
    variables: chartVars.values,
    attachments: await attachmentNames(app, reading, coarsen),
    prompt: await promptFor(app, userId, options, s, reading.method),
    previous:
      options.variant === 'continue'
        ? await previousFor(app, reading, options.interpretation_id)
        : null,
    history_label: history ? describeFilter(options.history_filter ?? {}) : null,
    locale_chain: chain,
    user: { name: s.name, locale: s.ui_locale },
    now: await serverNow(app, s.tz),
    redaction: { destination_default: destinationDefault, options: redactionOptions },
  };
  // Only the strangers whose names occur in something the bundle holds can change it (relevant.ts).
  const nameOnly =
    wantNameOnly && resolution.profile !== 'none'
      ? relevantNameOnly(
          await nameOnlyEntities(app, userId, new Set(ents.keys())),
          [...collectStrings(input), options.question ?? ''].join('\n'),
        )
      : [];
  const result = renderBundle(
    { ...input, related_entities: [...relatedEntities, ...nameOnly] },
    {
      variant: options.variant,
      toggles: options.toggles,
      max_tokens: options.max_tokens ?? s.bundle_defaults.max_tokens,
      redaction_profile: options.redaction_profile,
      question: options.question,
    },
  );
  if (!result.ok) throw consentRefused(result.entity_ids, result.message);
  const redactionOnly = new Set(nameOnly.map((e) => e.id));
  // Why a chart variable is missing, for the preview. (The querent is always in `entity_ids`, toggles aside.)
  const render = {
    ...result.render,
    variables: result.render.variables.map((v) =>
      v.missing && chartVars.reasons[v.name] ? { ...v, reason: chartVars.reasons[v.name] } : v,
    ),
  };
  return {
    ...result,
    render,
    entity_ids: result.entity_ids.filter((id) => !redactionOnly.has(id)),
  };
}
