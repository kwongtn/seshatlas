// Entity, context and statistics tools. Entities are the most personal data here: names become
// pseudonyms, aliases disappear, birth data is coarsened, and `strip` shows a role word only. A client
// entity is invisible unless the owner allowed it, and never leaves without consent (SPEC §9).
import {
  ChartError,
  ContextPreviewQuery,
  chartPlaceMayLeave,
  chartsMayLeave,
  computeSnapshot,
  computeStats,
  getProvider,
  type RedactionProfile,
  type Redactor,
  type StatsFilter,
  snapshotContextText,
  strictestProfile,
} from '@seshatlas/core';
import { asc, eq } from 'drizzle-orm';
import { chartOptionsFor, skyOptions } from '../context/chart-options.js';
import {
  CHART_IDS,
  type ChartPeriod,
  chartSource,
  chartsAsOf,
  chartText as chartTextOf,
  noonOf,
  todayOf,
} from '../context/charts.js';
import { providerOptions, storedSnapshots } from '../context/snapshots.js';
import { entityLinks } from '../db/schema.js';
import { listEntities } from '../entities/list.js';
import { type EntityRow, entityRow, redactableEntities } from '../entities/store.js';
import { localeChain, settingsDoc } from '../settings/store.js';
import { statsReadings } from '../stats/routes.js';
import { userNow } from '../time.js';
import { blockedByConsent, type Ctx, notFound, profileFor, ToolError } from './ctx.js';
import { pageVisible } from './cursor.js';
import type { Outcome } from './disclose.js';
import type { Args } from './impl.js';
import { defined, hiddenSql, redactNullable, redactStrings } from './visibility.js';

const json = (data: unknown) => JSON.stringify(data, null, 2);

async function visibleEntity(ctx: Ctx, id: string): Promise<EntityRow> {
  const row = await entityRow(ctx.app.db, id);
  if (!row || row.user_id !== ctx.userId || row.deleted_at !== null) throw notFound('Entity');
  if (ctx.hidden.includes(id)) throw notFound('Entity');
  return row;
}

async function profileOrRefuse(ctx: Ctx, id: string): Promise<RedactionProfile> {
  const g = await profileFor(ctx, [id]);
  if (!g.ok)
    throw new ToolError(
      'CONSENT_REQUIRED',
      'This entity has not consented to LLM export, so it cannot be shared.',
    );
  return strictestProfile(ctx.p.redaction, g.profile);
}

/**
 * The entity as the client may see it, and the other entities its links name (they have left the system
 * too, so they belong in the ExportRecord). A link to an entity that may not leave (consent gate) or that
 * the client may not see is dropped; the rest is named under the stricter of this profile and the target's
 * own consent floor.
 */
async function entityOut(ctx: Ctx, row: EntityRow, profile: RedactionProfile, sensitive: boolean) {
  const { app } = ctx;
  const red = await ctx.redactor(profile);
  const e = (await redactableEntities(app.db, [row.id], sensitive)).get(row.id);
  if (!e) throw notFound('Entity');
  const base = {
    id: row.id,
    type: row.type,
    name: red.entityName(e),
    relationship: redactNullable(red.text, row.relationship),
  };
  if (profile === 'strip') return { view: base, linked: [] as string[] };
  const linkRows = (
    await app.db.rows(
      app.db
        .select()
        .from(entityLinks)
        .where(eq(entityLinks.entity_id, row.id))
        .orderBy(asc(entityLinks.position)),
    )
  ).map(async (l) => {
    if (ctx.hidden.includes(l.target_id)) return [];
    const g = await profileFor(ctx, [l.target_id]);
    return g.ok ? [{ l, profile: strictestProfile(profile, g.profile) }] : [];
  });
  const links = (await Promise.all(linkRows)).flat();
  const names = await redactableEntities(
    app.db,
    links.map(({ l }) => l.target_id),
    false,
  );
  const view = {
    ...base,
    aliases: profile === 'none' ? e.aliases : [],
    summary: red.text(row.summary),
    links: await Promise.all(
      links.map(async ({ l, profile: lp }) => {
        const t = names.get(l.target_id);
        const rl = await ctx.redactor(lp);
        return {
          entity_id: l.target_id,
          name: t && !t.deleted ? rl.entityName(t) : null,
          relation: rl.text(l.relation),
          note: l.note ? rl.text(l.note) : null,
        };
      }),
    ),
    ...(sensitive
      ? {
          gender: row.gender,
          birth: red.birth(row.birth),
          ...(profile === 'none' ? { birth_lunar: row.birth_lunar } : {}),
          stories: (e.stories ?? []).map((s) => ({
            date: red.date(s.date),
            text: red.text(s.text),
            tags: (s.tags ?? []).map((t) => red.text(t)),
          })),
        }
      : {}),
  };
  return { view, linked: links.map(({ l }) => l.target_id) };
}

/** What the client can see of an entity, as one string: used to keep search from naming real people. */
async function visibleText(ctx: Ctx, row: EntityRow, profile: RedactionProfile): Promise<string> {
  return json((await entityOut(ctx, row, profile, false)).view).toLowerCase();
}

const SCAN_PAGE = 100;
const SCAN_PAGES = 10;

export async function listEntitiesTool(ctx: Ctx, a: Args<'list_entities'>): Promise<Outcome> {
  const { app } = ctx;
  const tokens = a.query
    ? a.query
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((t) => t.normalize('NFC').toLowerCase())
    : [];
  const { kept, next } = await pageVisible(
    app,
    { cursor: a.cursor, limit: a.limit, maxPages: SCAN_PAGES },
    async (at) =>
      await listEntities(app, ctx.userId, {
        ...defined({ q: a.query?.trim() || undefined, type: a.type, cursor: at ?? undefined }),
        ...(ctx.p.canSeeClients ? {} : { is_client: false }),
        deleted: 'exclude',
        limit: SCAN_PAGE,
      } as never),
    async (s) => {
      const row = await entityRow(app.db, s.id);
      if (!row || ctx.hidden.includes(row.id)) return undefined;
      const g = await profileFor(ctx, [row.id]);
      if (!g.ok) return undefined; // the consent gate
      const profile = strictestProfile(ctx.p.redaction, g.profile);
      // Search must match what the client can see, not the stored real name.
      if (tokens.length && profile !== 'none') {
        const hay = await visibleText(ctx, row, profile);
        if (!tokens.every((t) => hay.includes(t))) return undefined;
      }
      return { row, profile };
    },
  );
  const items: unknown[] = [];
  const ids: string[] = [];
  const named = new Set<string>();
  const profiles: RedactionProfile[] = [ctx.p.redaction];
  for (const { row, profile } of kept) {
    const out = await entityOut(ctx, row, profile, false);
    for (const id of out.linked) named.add(id);
    profiles.push(profile);
    ids.push(row.id);
    items.push(out.view);
  }
  return {
    text: json({ items, next_cursor: next }),
    target: { type: 'entity', ids },
    ...(ids.length
      ? {
          disclosed: {
            reading_id: null,
            entity_ids: [...new Set([...ids, ...named])],
            profile: strictestProfile(...profiles),
          },
        }
      : {}),
  };
}

export async function getEntity(ctx: Ctx, a: Args<'get_entity'>): Promise<Outcome> {
  const row = await visibleEntity(ctx, a.entity_id);
  const profile = await profileOrRefuse(ctx, row.id);
  const sensitive = ctx.p.scopes.includes('entities:read_sensitive');
  const out = await entityOut(ctx, row, profile, sensitive);
  return {
    text: json(out.view),
    target: { type: 'entity', ids: [row.id] },
    disclosed: { reading_id: null, entity_ids: [row.id, ...out.linked], profile },
  };
}

const chartText = (
  ctx: Ctx,
  s: { provider_id: string; provider_version: string; as_of: string; payload: unknown },
  full: Parameters<typeof snapshotContextText>[0],
) => ({
  provider_id: s.provider_id,
  provider_version: s.provider_version,
  as_of: s.as_of,
  text: snapshotContextText(full, ctx.chain) ?? null,
  payload: s.payload,
});

export async function getAstroContext(ctx: Ctx, a: Args<'get_astro_context'>): Promise<Outcome> {
  const q = ContextPreviewQuery.safeParse({ datetime: a.datetime, tz: a.tz });
  if (!q.success)
    throw new ToolError(
      'INVALID_ARGUMENT',
      q.error.issues[0]?.message ?? 'datetime and tz do not agree.',
    );
  const { app } = ctx;
  const src = await chartSource(app, ctx.userId);
  const now = await userNow(app, ctx.userId);
  const snapshots = [];
  // The Western sky is facts about the instant, like the moon: always in, whatever SESHATLAS_PROVIDERS says.
  const ids = [...new Set([...app.config.providers, 'western-astrology'])];
  for (const id of ids) {
    const p = getProvider(id);
    if (p) {
      const s = await computeSnapshot(
        p,
        { occurred_at: q.data.datetime, tz: q.data.tz, location: null },
        // The western sky follows the person's western options and pack; lunar and moon read none of them.
        id === 'western-astrology'
          ? skyOptions(chartOptionsFor(app, id, src))
          : await providerOptions(app, ctx.userId),
        { now },
      ).catch((e: unknown) => {
        // The calendars cover a bounded span of years; a date outside it is the caller's input to fix.
        if (e instanceof RangeError || (e instanceof ChartError && e.code === 'DATE_OUT_OF_RANGE'))
          throw new ToolError(
            'INVALID_ARGUMENT',
            'That date is outside the years the calendar covers.',
          );
        throw e;
      });
      snapshots.push(chartText(ctx, s, s as never));
    }
  }
  return {
    text: json({ providers: ids, snapshots }),
    target: { type: 'context', ids: [] },
  };
}

export async function getEntityChart(ctx: Ctx, a: Args<'get_entity_chart'>): Promise<Outcome> {
  const row = await visibleEntity(ctx, a.entity_id);
  const profile = await profileOrRefuse(ctx, row.id);
  const o = (await settingsDoc(ctx.app, ctx.userId)).redaction_options;
  // Every chart pins the birth date (and time) and is read at a day: the bundle's gate (not under strip, not
  // when dates are coarsened to the month).
  if (!chartsMayLeave(profile, o, profile !== 'none' && o.coarsen_dates === 'month'))
    throw new ToolError(
      'UNAVAILABLE',
      "Charts are not available under this client's redaction profile, because they would reveal the birth date and time.",
    );
  const { app } = ctx;
  const s = await chartSource(app, ctx.userId);
  const as_of = a.as_of ?? (await todayOf(app, s.tz));
  const periods = (a.periods ?? []) as ChartPeriod[];
  const locale = (await localeChain(app, ctx.userId))[0] ?? 'en';
  const entries = await chartsAsOf(
    app,
    s,
    row,
    { at: noonOf(as_of, s.tz), tz: s.tz },
    { language: locale, withholdPlace: !chartPlaceMayLeave(profile, o) },
  );
  const snaps = (await storedSnapshots(app, app.db, { type: 'entity', id: row.id })).filter(
    (x) => !(CHART_IDS as readonly string[]).includes(x.provider_id),
  );
  return {
    text: json({
      entity_id: row.id,
      as_of,
      charts: [
        ...snaps.map((x) => chartText(ctx, x, x)),
        ...entries.map(({ state, snapshot }) =>
          snapshot
            ? {
                provider_id: state.provider_id,
                provider_version: snapshot.provider_version,
                as_of: snapshot.as_of,
                status: 'ok',
                approximate_time: state.approximate_time,
                text: chartTextOf(state.provider_id, snapshot.payload, locale, periods),
              }
            : {
                provider_id: state.provider_id,
                status: state.status,
                reason: state.reason,
                message: state.message,
              },
        ),
      ],
      note: 'Calculations only. Houses and angles are included where the owner allows the birth place to leave.',
    }),
    target: { type: 'entity', ids: [row.id] },
    disclosed: { reading_id: null, entity_ids: [row.id], profile },
  };
}

export async function getStatistics(ctx: Ctx, a: Args<'get_statistics'>): Promise<Outcome> {
  const query = {
    ...defined({
      method: a.method,
      deck: a.deck,
      canonical: a.canonical,
      querent: a.querent,
      from: a.from,
      to: a.to,
      // Under redaction a tag is matched as the client sees it (below), never by its stored text.
      tags: ctx.p.redaction === 'none' ? a.tags : undefined,
    }),
    granularity: a.granularity,
  } as Parameters<typeof statsReadings>[2];
  const excluded = hiddenSql([...ctx.hidden, ...(await blockedByConsent(ctx))]);
  const red: Redactor = await ctx.redactor(ctx.p.redaction);
  // A tag filter is a name oracle ("tags: ['Alexandra Quill']" confirms the name): under redaction, tags
  // are compared as the client sees them (case-insensitively, like the tag names themselves).
  const redacted = ctx.p.redaction !== 'none';
  const wanted = (a.tags ?? []).map((t) => t.toLowerCase());
  const readings = (await statsReadings(ctx.app, ctx.userId, query, excluded ? [excluded] : []))
    .map((r) => (redacted ? { ...r, tags: r.tags.map((t) => red.text(t)) } : r))
    .filter((r) => !redacted || wanted.every((t) => r.tags.some((x) => x.toLowerCase() === t)));
  const filter = defined({
    method: a.method,
    deck: a.deck,
    canonical: a.canonical,
    querent: a.querent,
    date_range: a.from || a.to ? defined({ from: a.from, to: a.to }) : undefined,
    tags: redacted ? undefined : a.tags,
  }) as StatsFilter;
  const report = computeStats(readings, filter, { granularity: a.granularity });
  return {
    text: json(redactStrings(red, report)),
    target: { type: 'statistics', ids: [] },
    disclosed: { reading_id: null, entity_ids: [], profile: ctx.p.redaction },
  };
}
