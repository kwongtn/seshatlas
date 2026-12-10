// Reading tools: search, get, bundle, open predictions, and the one write, add_interpretation (pending).
// Every read applies the client's redaction profile and hides readings that name entities the client may
// not see; only accepted interpretations are ever read (P10).

import type { BundleToggles } from '@seshatlas/core';
import {
  AppError,
  type BundleOptions,
  detectLanguage,
  exportContent,
  extractTrailer,
  foldForSearch,
  foldTokens,
  initialInterpretationStatus,
  newId,
  type Reading,
  type ReadingFilter,
  type RedactionProfile,
  type Redactor,
  snapshotContextText,
  strictestProfile,
  Trailer,
} from '@seshatlas/core';
import { and, count, desc, eq, isNull, sql } from 'drizzle-orm';
import { personalNames } from '../annotations/names.js';
import { storedSnapshots } from '../context/snapshots.js';
import { jsonAt } from '../db/fragments.js';
import { exportRecords, interpretations } from '../db/schema.js';
import { redactableEntities } from '../entities/store.js';
import { renderReadingBundle } from '../llm/bundle.js';
import { openLoops } from '../llm/loops.js';
import { cleanName } from '../oauth/clients.js';
import { filterConditions } from '../readings/list.js';
import { cardNames, entityRefs, loadReading, readingRow, toReading } from '../readings/store.js';
import {
  acceptedInterpretations,
  inventedCards,
  readingDetail,
  readingSummaries,
} from '../readings/views.js';
import { matchingRowids } from '../search/fts.js';
import { userNow } from '../time.js';
import {
  atomically,
  type Ctx,
  gateReading,
  notFound,
  profileFor,
  readingHidden,
  ToolError,
} from './ctx.js';
import { openedCursor, pageVisible, sealCursor } from './cursor.js';
import type { Outcome } from './disclose.js';
import type { Args } from './impl.js';
import {
  defined,
  hiddenSql,
  redactDate,
  redactHorizon,
  redactNullable,
  redactStrings,
} from './visibility.js';

const json = (data: unknown) => JSON.stringify(data, null, 2);
const MAX_PENDING_PER_CLIENT = 100;

async function liveReading(ctx: Ctx, id: string): Promise<Reading> {
  const row = await readingRow(ctx.app.db, id);
  if (!row || row.user_id !== ctx.userId || row.deleted_at !== null) throw notFound('Reading');
  return await toReading(ctx.app.db, row, false);
}

/** The name of a querent or reader entity as the profile allows; null when trashed or unknown. */
async function entityLabel(ctx: Ctx, red: Redactor, id: string): Promise<string | null> {
  const e = (await redactableEntities(ctx.app.db, [id], false)).get(id);
  return e && !e.deleted ? red.entityName(e) : null;
}

async function party(ctx: Ctx, red: Redactor, p: Reading['querent'] | Reading['reader']) {
  if (p.type !== 'entity') return { type: p.type };
  return { type: 'entity', id: p.id, name: await entityLabel(ctx, red, p.id) };
}

const cursorOf = (m: number, id: string) => Buffer.from(`${m}|${id}`).toString('base64url');
function readCursor(raw: string): [number, string] {
  const [m, id] = Buffer.from(raw, 'base64url').toString('utf8').split('|');
  if (!m || !id || !/^-?\d+$/.test(m))
    throw new ToolError('INVALID_ARGUMENT', 'The cursor is not valid.');
  return [Number(m), id];
}

export async function searchReadings(ctx: Ctx, a: Args<'search_readings'>): Promise<Outcome> {
  const { app } = ctx;
  const q = a.query?.trim() || undefined;
  const filter = defined({
    method: a.method,
    deck_id: a.deck_id,
    spread_id: a.spread_id,
    canonical: a.canonical,
    querent: a.querent_entity_id,
    mentions_entity_id: a.mentions_entity_id,
    tags: ctx.p.redaction === 'none' ? a.tags : undefined,
    from: a.from,
    to: a.to,
    has_followup: a.has_followup,
  }) as Partial<ReadingFilter>;
  const own = await personalNames(app, ctx.userId);
  const where = filterConditions(ctx.userId, filter);
  const hidden = hiddenSql(ctx.hidden);
  if (hidden) where.push(hidden);
  if (q) {
    const fts = matchingRowids(q);
    if (!fts)
      return { text: json({ items: [], next_cursor: null }), target: { type: 'reading', ids: [] } };
    where.push(sql`r.seq IN (SELECT rowid FROM (${fts.sql}))`);
  }
  if (a.cursor) {
    const [m, id] = readCursor(openedCursor(app, a.cursor));
    where.push(sql`(r.occurred_ms < ${m} OR (r.occurred_ms = ${m} AND r.id < ${id}))`);
  }
  const wantTags = (a.tags ?? []).map((t) => t.toLowerCase());
  const tokens = q ? foldTokens(q) : [];
  const reds = new Map<RedactionProfile, Redactor>();
  const red = async (p: RedactionProfile) =>
    reds.get(p) ?? (reds.set(p, await ctx.redactor(p)).get(p) as Redactor);
  const kept: { r: Reading; profile: RedactionProfile; ms: number }[] = [];
  let lastScanned: { ms: number; id: string } | undefined;
  let exhausted = false;
  const BATCH = 100;
  // Rows the consent gate or the redacted-text check drops are skipped, so scan on until one more than
  // a page is kept (that tells whether a next page exists) or a bound is reached.
  for (let offset = 0; kept.length <= a.limit && offset < 1000; offset += BATCH) {
    // scope: where[] is filterConditions(ctx.userId, ...) built above
    const rows = await app.db.rawRows<{ id: string; ms: number }>(
      sql`SELECT r.id AS id, r.occurred_ms AS ms FROM readings r WHERE ${sql.join(where, sql` AND `)}
          ORDER BY r.occurred_ms DESC, r.id DESC LIMIT ${BATCH} OFFSET ${offset}`,
    );
    for (const row of rows) {
      lastScanned = { ms: row.ms, id: row.id };
      const r = await loadReading(app.db, row.id);
      if (!r) continue;
      const g = await profileFor(ctx, entityRefs(r));
      if (!g.ok) continue; // the consent gate: such a reading cannot leave
      const profile = strictestProfile(ctx.p.redaction, g.profile);
      const rd = await red(profile);
      // A tag filter is a name oracle ("tags: ['Alexandra Quill']" confirms the name): compare the tags
      // as the client sees them. With no redaction the SQL filter above already did this.
      if (wantTags.length && profile !== 'none') {
        const seen = r.tags.map((t) => rd.text(t).toLowerCase());
        if (!wantTags.every((t) => seen.includes(t))) continue;
      }
      // Same for words: with redaction on, a term has to match the redacted text, not only the stored one (folded as the
      // search folds, so the tokens of foldTokens are found in it as they were in the stored text).
      if (tokens.length && profile !== 'none') {
        const hay = foldForSearch(
          rd.text(
            [
              r.question,
              r.context_notes,
              r.tags.join(' '),
              r.placements
                .flatMap((p) => cardNames(app, p.deck_override ?? r.deck_ref, p.card_ref, own))
                .join(' '),
              ...(await acceptedInterpretations(app.db, r.id)).map((i) => i.body_markdown),
            ].join('\n'),
          ),
        );
        if (!tokens.every((t) => hay.includes(t))) continue;
      }
      kept.push({ r, profile, ms: row.ms });
      if (kept.length > a.limit) break;
    }
    if (rows.length < BATCH) {
      exhausted = true;
      break;
    }
  }
  const page = kept.slice(0, a.limit);
  const summaries = await readingSummaries(
    app,
    page.map((k) => k.r),
    ctx.chain,
    undefined,
    own,
  );
  const items = await Promise.all(
    summaries.map(async (s, i) => {
      const profile = page[i]?.profile ?? ctx.p.redaction;
      const rd = await red(profile);
      return {
        id: s.id,
        kind: s.kind,
        method: s.method,
        occurred_at: rd.date(s.occurred_at),
        tz: s.tz,
        question: rd.text(s.question),
        question_category: redactNullable(rd.text, s.question_category),
        querent: await party(ctx, rd, s.querent),
        deck: s.deck?.name ?? null,
        spread: s.spread?.name ?? null,
        cards: s.cards.map((c) => ({
          position_key: c.position_key,
          role: c.role,
          card_ref: c.card_ref,
          name: c.name,
          orientation_key: c.orientation_key,
          orientation_label: c.orientation_label,
        })),
        tags: s.tags.map((t) => rd.text(t)),
        accepted_interpretations: s.interpretation_count,
        open_predictions: s.open_prediction_count,
        latest_outcome: s.latest_outcome,
        redaction_profile: profile,
      };
    }),
  );
  const lastKept = page.at(-1);
  const next =
    kept.length > a.limit && lastKept
      ? cursorOf(lastKept.ms, lastKept.r.id)
      : !exhausted && lastScanned
        ? cursorOf(lastScanned.ms, lastScanned.id) // the scan bound was hit: carry on from there
        : null;
  const profile = strictestProfile(ctx.p.redaction, ...page.map((k) => k.profile));
  return {
    text: json({ items, next_cursor: next ? sealCursor(app, next) : null }),
    target: { type: 'reading', ids: page.map((k) => k.r.id) },
    disclosed: items.length
      ? {
          reading_id: null,
          entity_ids: [...new Set(page.flatMap((k) => entityRefs(k.r)))],
          profile,
        }
      : undefined,
  } as Outcome;
}

export async function getReading(ctx: Ctx, a: Args<'get_reading'>): Promise<Outcome> {
  const { app } = ctx;
  const reading = await liveReading(ctx, a.reading_id);
  const profile = strictestProfile(ctx.p.redaction, await gateReading(ctx, reading));
  const red = await ctx.redactor(profile);
  const text = (s: string) => red.text(s);
  const detail = await readingDetail(app, reading, ctx.chain, ctx.userId);
  const include = new Set(a.include ?? []);
  const out: Record<string, unknown> = {
    id: reading.id,
    kind: reading.kind,
    status: reading.status,
    method: reading.method,
    occurred_at: red.date(reading.occurred_at),
    tz: reading.tz,
    location: red.location(reading.location),
    revision: reading.revision,
    question: text(reading.question),
    question_category: redactNullable(text, reading.question_category),
    context_notes: text(reading.context_notes),
    tags: reading.tags.map(text),
    querent: await party(ctx, red, reading.querent),
    reader: await party(ctx, red, reading.reader),
    mentions: await Promise.all(
      reading.mentions.map(async (id) => ({ id, name: await entityLabel(ctx, red, id) })),
    ),
    deck: detail.deck ? { ref: detail.deck.ref, name: detail.deck.name } : null,
    spread: detail.spread ? { ref: detail.spread.ref, name: detail.spread.name } : null,
    placements: detail.placements.map((p) => ({
      sequence: p.sequence,
      role: p.role,
      position_key: p.position_key,
      position_label: p.position?.label ?? null,
      position_meaning: p.position?.meaning ?? null,
      card_ref: p.card_ref,
      card_name: p.card?.name ?? p.card_ref,
      canonical: p.card?.canonical ?? null,
      orientation_key: p.orientation_key,
      orientation_label: p.orientation_label,
      rotation_deg: p.rotation_deg,
      face_down: p.face_down,
      clarifies: p.clarifies,
      note: p.note ? text(p.note) : null,
    })),
    photo_count: detail.attachments.length,
    redaction_profile: profile,
  };
  if (include.has('interpretations')) {
    out.interpretations = detail.interpretations.map((i) => ({
      id: i.id,
      created_at: red.date(i.created_at),
      author:
        i.author.type === 'llm'
          ? { type: 'llm', name: i.author.name, provider: i.author.provider, model: i.author.model }
          : { type: 'human' },
      channel: i.channel,
      language: i.language,
      rating: i.rating,
      body_markdown: text(i.body_markdown),
      structured: i.structured ? redactStrings(red, i.structured) : null,
      invented_cards: i.invented_cards,
    }));
    out.predictions = detail.predictions.map((p) => ({
      id: p.id,
      interpretation_id: p.interpretation_id,
      text: text(p.text),
      horizon: redactHorizon(red, p.horizon),
      confidence: p.confidence,
      check_in_at: redactDate(red, p.check_in_at),
      status: p.status,
    }));
  }
  if (include.has('followups'))
    out.followups = detail.followups.map((f) => ({
      id: f.id,
      prediction_id: f.prediction_id,
      recorded_at: red.date(f.recorded_at),
      outcome: f.outcome,
      text: text(f.text),
      rating: f.rating,
    }));
  // Counts and positions derived from the recorded draw or cast (ADR-0037); no user text, so nothing to redact.
  if (include.has('facts')) out.facts = detail.facts ?? null;
  // Lunar and moon text pins the day and the hour: like bundles, no sky facts when dates are shown by month.
  if (include.has('snapshots'))
    out.snapshots = red.coarsenDates
      ? []
      : (await storedSnapshots(app, app.db, { type: 'reading', id: reading.id })).map((s) => ({
          provider_id: s.provider_id,
          provider_version: s.provider_version,
          as_of: red.date(s.as_of),
          text: snapshotContextText(s, ctx.chain) ?? null,
        }));
  const body = json(out);
  return {
    text: body,
    target: { type: 'reading', ids: [reading.id] },
    disclosed: {
      reading_id: reading.id,
      reading_revision: reading.revision,
      entity_ids: entityRefs(reading),
      profile,
    },
  };
}

export async function getContextBundle(ctx: Ctx, a: Args<'get_context_bundle'>): Promise<Outcome> {
  const reading = await liveReading(ctx, a.reading_id);
  await gateReading(ctx, reading);
  if (a.variant === 'history')
    throw new ToolError(
      'INVALID_ARGUMENT',
      'The history variant is not available to connected apps.',
    );
  const options = defined({
    variant: a.variant,
    template_id: a.template_id,
    toggles: a.toggles ?? {},
    max_tokens: a.max_tokens,
    redaction_profile: ctx.p.redaction,
    question: a.question,
    interpretation_id: a.interpretation_id,
  }) as BundleOptions & { toggles: BundleToggles };
  let r: Awaited<ReturnType<typeof renderReadingBundle>>;
  try {
    r = await renderReadingBundle(
      ctx.app,
      ctx.userId,
      reading,
      options as never,
      'mcp',
      ctx.hidden,
    );
  } catch (e) {
    if (e instanceof AppError && e.code === 'CONSENT_REQUIRED')
      throw new ToolError(
        'CONSENT_REQUIRED',
        'An entity in this reading has not consented to LLM export, so no bundle was made.',
      );
    if (e instanceof AppError && e.code === 'REFERENCE_INVALID')
      throw new ToolError('INVALID_ARGUMENT', e.errors[0]?.detail ?? 'A reference is not valid.');
    throw e;
  }
  const format = a.format === 'both' ? 'markdown_json' : a.format;
  const content = exportContent(r.render, format).content;
  const meta = json({
    bundle_hash: r.render.bundle_hash,
    redaction_profile: r.render.redaction_profile,
    token_estimate: r.render.token_estimate,
    trimmed: r.render.trimmed,
    warnings: r.render.warnings,
  });
  return {
    text: `${content}\n\n<!-- bundle metadata\n${meta}\n-->`,
    target: { type: 'reading', ids: [reading.id] },
    disclosed: {
      reading_id: reading.id,
      reading_revision: reading.revision,
      entity_ids: r.entity_ids,
      variant: r.render.prompt_ref.bundle_variant,
      profile: r.render.redaction_profile,
      bundle_hash: r.render.bundle_hash,
      prompt_ref: r.render.prompt_ref,
    },
  };
}

type OpenLoop = {
  prediction: {
    id: string;
    text: string;
    horizon: { from: string | null; to: string | null; relative: string | null };
    confidence: number | null;
    check_in_at: string | null;
    status: string;
  };
  reading: { id: string; occurred_at: string; tz: string; question: string };
  author: { type: string; name?: string };
};

export async function listOpenPredictions(
  ctx: Ctx,
  a: Args<'list_open_predictions'>,
): Promise<Outcome> {
  const SCAN = 100;
  const { kept, next } = await pageVisible(
    ctx.app,
    { cursor: a.cursor, limit: a.limit, maxPages: 10 },
    async (at) =>
      (await openLoops(ctx.req, {
        limit: SCAN,
        ...(a.until ? { until: a.until } : {}),
        ...(at ? { cursor: at } : {}),
      } as never)) as { items: OpenLoop[]; next_cursor: string | null },
    async (it) => {
      const r = await loadReading(ctx.app.db, it.reading.id);
      if (!r || readingHidden(ctx, r)) return undefined;
      const g = await profileFor(ctx, entityRefs(r));
      if (!g.ok) return undefined;
      return { it, r, profile: strictestProfile(ctx.p.redaction, g.profile) };
    },
  );
  const profiles: RedactionProfile[] = [ctx.p.redaction, ...kept.map((k) => k.profile)];
  const entityIds = new Set(kept.flatMap((k) => entityRefs(k.r)));
  const items = await Promise.all(
    kept.map(async ({ it, profile }) => {
      const rd = await ctx.redactor(profile);
      return {
        prediction: {
          id: it.prediction.id,
          text: rd.text(it.prediction.text),
          horizon: redactHorizon(rd, it.prediction.horizon),
          confidence: it.prediction.confidence,
          check_in_at: redactDate(rd, it.prediction.check_in_at),
          status: it.prediction.status,
        },
        reading: {
          id: it.reading.id,
          occurred_at: rd.date(it.reading.occurred_at),
          tz: it.reading.tz,
          question: rd.text(it.reading.question),
        },
        author: { type: it.author.type, name: it.author.name },
      };
    }),
  );
  return {
    text: json({ items, next_cursor: next }),
    target: { type: 'prediction', ids: kept.map((k) => k.it.prediction.id) },
    ...(items.length
      ? {
          disclosed: {
            reading_id: null,
            entity_ids: [...entityIds],
            profile: strictestProfile(...profiles),
          },
        }
      : {}),
  };
}

/** P10: the only write. The interpretation is `pending`; no Prediction, no check-in, no index entry. */
export async function addInterpretation(ctx: Ctx, a: Args<'add_interpretation'>): Promise<Outcome> {
  const { app } = ctx;
  const reading = await liveReading(ctx, a.reading_id);
  // Same gate as every read: a reading the client may not see, or that names someone who has not
  // consented to LLM export, is not something it can answer.
  await gateReading(ctx, reading);
  const t = extractTrailer(a.body_markdown);
  let structured = t.structured;
  let trailerError = t.trailer_error;
  if (a.structured !== undefined) {
    const parsed = Trailer.safeParse(a.structured);
    structured = parsed.success ? parsed.data : null;
    trailerError = parsed.success
      ? null
      : 'The structured trailer did not validate against the schema.';
  }
  let exportRow: typeof exportRecords.$inferSelect | undefined;
  if (a.bundle_hash)
    // scope: by id of the caller's reading and this client's own destination
    exportRow = await app.db.row(
      app.db
        .select()
        .from(exportRecords)
        .where(
          and(
            eq(exportRecords.reading_id, reading.id),
            eq(exportRecords.bundle_hash, a.bundle_hash),
            eq(exportRecords.destination, `mcp:${ctx.p.clientId}`),
          ),
        )
        .orderBy(desc(exportRecords.created_at)),
    );
  const now = await userNow(app, ctx.userId);
  const invented = inventedCards(app, reading, structured);
  const id = newId();
  // The cap and the one write share a transaction: calls of one app that arrive together cannot all see the same count (H-H3-01).
  await atomically(ctx, async (tx) => {
    const waiting =
      (
        await tx.row(
          tx
            .select({ n: count() })
            .from(interpretations)
            .where(
              and(
                eq(interpretations.status, 'pending'),
                isNull(interpretations.deleted_at),
                sql`${jsonAt(interpretations.author, 'client_id')} = ${ctx.p.clientId}`,
              ),
            ),
        )
      )?.n ?? 0;
    if (waiting >= MAX_PENDING_PER_CLIENT)
      throw new ToolError(
        'UNAVAILABLE',
        'Too many of your interpretations are waiting for review. Ask the person to review them in Seshatlas.',
      );
    await tx.exec(
      tx.insert(interpretations).values({
        id,
        reading_id: reading.id,
        reading_revision: exportRow?.reading_revision ?? reading.revision,
        author: {
          type: 'llm',
          name: cleanName(a.author.name ?? a.author.model, a.author.model),
          provider: a.author.provider,
          model: a.author.model,
          client_id: ctx.p.clientId,
        },
        author_type: 'llm',
        provider: a.author.provider,
        channel: 'mcp',
        status: initialInterpretationStatus('mcp'),
        status_changed_at: null,
        body_markdown: t.body,
        structured,
        trailer_error: trailerError,
        prompt_ref: exportRow?.prompt_ref ?? null,
        export_record_id: exportRow?.id ?? null,
        language: a.language ?? detectLanguage(t.body),
        rating: null,
        invented_cards: invented,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      }),
    );
  });
  return {
    text: json({
      id,
      status: 'pending',
      message:
        'Stored as pending. The person must accept it in the Seshatlas app before it counts as part of their record. It creates no predictions or check-ins until then, and you cannot accept it.',
      ...(invented.length
        ? { warning: 'The trailer names cards that are not in the draw.', invented_cards: invented }
        : {}),
      ...(trailerError ? { trailer_error: trailerError } : {}),
    }),
    target: { type: 'interpretation', ids: [id] },
    details: { reading_id: reading.id, pending: true },
  };
}
