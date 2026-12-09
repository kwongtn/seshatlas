// MM.4b gate matrix (SPEC 10.5 and 12.4): the Western blocks (lots, patterns, parallels and, since the fixed-star slice, the fixed stars)
// travel WITH the Western payload, so the existing Western gates decide and nothing new is added. Every block is birth data, so at EVERY egress nothing leaves unless the chart gate allows it
// (profile `none`, or `pseudonymize` with `keep_birth_data` and no month coarsening; never `strip`). The lots also need the
// Ascendant and the houses, so they are place-derived: they leave only when the PLACE gate allows it too, else the block says
// `place_withheld` and carries no lot. The patterns, the parallels and the fixed stars read no place: the chart gate alone (the star
// rows are as sensitive as the chart: a body in conjunction with a star gives the birth moment away as much as a planet does). The owner's own page
// stores a snapshot computed WITH the place and the blocks, and no egress may serve it where the place may not leave.
// The sites: the bundle's `charts` section, the prompt variables, the copy on the entity page, the file export of the wheel
// picture (the blocks are not drawn) and MCP `get_entity_chart`.
import type { EntityChartCopy, EntityDetail } from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { auditEvents, contextSnapshots, exportRecords } from '../db/schema.js';
import { ALL_SCOPES, callTool, exportRows, localToken, parse } from '../mcp/testing.js';
import {
  ALL_ON,
  AS_OF,
  CASES,
  type Case,
  chartsSection,
  configure,
  type Fixture,
  openFixture,
  ownerWestern,
  type Profile,
  setWestern,
  variables,
} from './western-blocks-fixture.js';

let f: Fixture;
let LOT_ROW = '';
let OBLIQUITY = '';
let STAR_ROW = '';
const FOOTER = /Computed by [^\n]*\bwestern-astrology v1\./;
const HEAD = {
  lots: 'Lots',
  patterns: 'Aspect patterns',
  parallels: 'Declination parallels',
  fixed_stars: 'Fixed stars',
};
type Block = keyof typeof HEAD;
const BLOCKS = Object.keys(HEAD) as Block[];

/** A heading of a block, as a `###` heading (escaped in a bundle section, which cannot carry a heading of its own) or as the bold line a prompt variable turns it into. */
const hasHead = (text: string, k: Block) =>
  new RegExp(`^(\\\\?#{1,6} |\\*\\*)${HEAD[k]}(\\*\\*)?$`, 'm').test(text);
const placeNote = (text: string) =>
  /^(\\?#{1,6} |\*\*)Lots(\*\*)?\n\n- Not computed \(the birth place is not part of this export/m.test(
    text,
  );

beforeAll(async () => {
  // The Swiss backend with the bundled folder, so the star block has its file and holds real rows (computed, not published values).
  f = await openFixture({}, { stars: true });
  await setWestern(f.c, ALL_ON);
  const own = await ownerWestern(f);
  LOT_ROW = /^\| Lot of Fortune \|.*$/m.exec(own.text)?.[0] ?? '';
  OBLIQUITY = /^- Mean obliquity of date: .*$/m.exec(own.text)?.[0] ?? '';
  STAR_ROW = /^\| Regulus \|.*$/m.exec(own.text)?.[0] ?? '';
  // The entity page stores a snapshot computed WITH the place and the blocks: an egress must not serve it where the place may not leave.
  await f.c.ok<EntityDetail>(f.c.get(`/api/entities/${f.entityId}`));
}, 90_000);
afterAll(() => f.close());

const stored = async () =>
  await f.s.ctx.db.rows(
    f.s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, f.entityId),
          eq(contextSnapshots.provider_id, 'western-astrology'),
        ),
      ),
  );

it('has markers that tell a lot, a pattern block, a parallel block and a star row apart from the rest of the chart', async () => {
  expect(LOT_ROW).toMatch(/^\| Lot of Fortune \| .+ \| \d+ \|$/);
  expect(OBLIQUITY).toMatch(/\d°$/);
  // Computed, not a published value: the Sun of this birth lies within the orb of Regulus.
  expect(STAR_ROW).toMatch(
    /^\| Regulus \| Leo \| 149\.83° \| [-+]\d+\.\d\d° \| 1\.40 \| 1 \| Sun \| -?\d+\.\d\d° \|$/,
  );
  const { text, payload } = await ownerWestern(f);
  for (const k of BLOCKS) expect(hasHead(text, k), k).toBe(true);
  expect(placeNote(text)).toBe(false);
  expect(payload?.natal.lots).toMatchObject({ status: 'ok' });
  expect(payload?.natal.patterns).toMatchObject({ status: 'ok' });
  expect(payload?.natal.parallels).toMatchObject({ status: 'ok' });
  expect(payload?.natal.fixed_stars).toMatchObject({ status: 'ok', star_set: 'royal' });
  // The stored snapshot of the owner page holds the place-derived block.
  expect(await stored()).toHaveLength(1);
  expect(JSON.stringify((await stored())[0]?.payload)).toContain('"lots"');
  expect(JSON.stringify((await stored())[0]?.payload)).not.toContain('place_withheld');
});

describe.each(CASES)('$name', (k: Case) => {
  /** What a text may and may not carry: the lots need both gates, the patterns, the parallels and the fixed stars the chart gate. */
  const check = (text: string, label: string) => {
    const lots = k.chart && k.place;
    expect(text.includes(LOT_ROW), `${label}: lot row`).toBe(lots);
    expect(placeNote(text), `${label}: lots withheld note`).toBe(k.chart && !k.place);
    expect(hasHead(text, 'lots'), `${label}: lots heading`).toBe(k.chart);
    expect(hasHead(text, 'patterns'), `${label}: patterns heading`).toBe(k.chart);
    expect(hasHead(text, 'parallels'), `${label}: parallels heading`).toBe(k.chart);
    expect(text.includes(OBLIQUITY), `${label}: parallels body`).toBe(k.chart);
    expect(hasHead(text, 'fixed_stars'), `${label}: fixed stars heading`).toBe(k.chart);
    expect(text.includes(STAR_ROW), `${label}: star row`).toBe(k.chart);
  };

  it('the bundle `charts` section carries what the gates allow', async () => {
    await configure(f.c, k);
    const r = await chartsSection(f);
    const everything = r.markdown + JSON.stringify(r.json);
    expect(FOOTER.test(everything)).toBe(k.chart);
    check(everything, 'bundle');
  });

  it('the prompt variables are filled as the gates allow, else missing with the reason', async () => {
    await configure(f.c, k);
    const r = await variables(f);
    for (const name of BLOCKS.map((b) => `western.${b}`)) {
      const v = r.variables.find((x) => x.name === name);
      expect(v?.missing, name).toBe(!k.chart);
      if (!k.chart) expect(v).toMatchObject({ reason: 'redaction_profile' });
    }
    if (!k.chart) expect(r.markdown).toContain('⟨missing: western.lots⟩');
    check(r.markdown, 'variables');
  });

  it('the copy on the entity page leaves with an ExportRecord of its own, or not at all', async () => {
    await configure(f.c, k);
    const r0 = (await f.s.ctx.db.rows(f.s.ctx.db.select().from(exportRecords))).length;
    const a0 = (
      await f.s.ctx.db.rows(
        f.s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_copy')),
      )
    ).length;
    const res = await f.c.post(`/api/entities/${f.entityId}/charts/copy`, {
      provider_id: 'western-astrology',
      language: 'en',
      as_of: AS_OF,
    });
    if (!k.chart) {
      expect(res.status).toBe(409);
      const body = await res.text();
      expect(body).toContain('CHARTS_WITHHELD');
      check(body, 'copy refusal');
      expect(await f.s.ctx.db.rows(f.s.ctx.db.select().from(exportRecords))).toHaveLength(r0);
      return;
    }
    const out = await f.c.ok<EntityChartCopy>(Promise.resolve(res), 201);
    check(out.content, 'copy');
    expect(out.content.trim()).toMatch(FOOTER);
    expect(await f.s.ctx.db.rows(f.s.ctx.db.select().from(exportRecords))).toHaveLength(r0 + 1);
    expect(out.export_record).toMatchObject({
      entity_ids: [f.entityId],
      redaction_profile: k.profile,
      bytes: Buffer.byteLength(out.content, 'utf8'),
    });
    // Neither the record nor the audit line holds a lot, the name or the place.
    const held = JSON.stringify([
      await f.s.ctx.db.rows(f.s.ctx.db.select().from(exportRecords)),
      await f.s.ctx.db.rows(
        f.s.ctx.db.select().from(auditEvents).where(eq(auditEvents.action, 'entity.chart_copy')),
      ),
    ]);
    for (const secret of [LOT_ROW, '2000-08-16', 'Lindqvist', '101.6869']) {
      expect(held).not.toContain(secret);
    }
    expect((await f.s.ctx.db.rows(f.s.ctx.db.select().from(auditEvents))).length).toBeGreaterThan(
      a0,
    );
  });

  it('the file export of the wheel is refused with the chart gate, and never draws a block', async () => {
    await configure(f.c, k);
    const res = await f.c.post(`/api/entities/${f.entityId}/charts/export`, {
      chart: 'western',
      format: 'svg',
      theme: 'light',
      header: 'minimal',
      as_of: AS_OF,
      language: 'en',
      options: {},
      text_mode: 'live',
    });
    const raw = await res.text();
    expect(res.status).toBe(k.chart ? 200 : 409);
    if (!k.chart) expect(raw).toContain('CHARTS_WITHHELD');
    for (const marker of [LOT_ROW, STAR_ROW, ...Object.values(HEAD), 'Lot of Fortune', 'Regulus'])
      expect(raw, marker).not.toContain(marker);
  });

  it('MCP get_entity_chart returns what the gates allow, and records what left', async () => {
    await configure(f.c, k);
    const before = (await exportRows(f.s)).length;
    const { token } = await localToken(f.c, {
      scopes: ALL_SCOPES,
      redaction_profile: k.profile as Profile,
    });
    const r = await callTool(f.s.app, token, 'get_entity_chart', {
      entity_id: f.entityId,
      as_of: AS_OF,
    });
    if (!k.chart) {
      expect(r.isError).toBe(true);
      expect(parse<{ error: string }>(r.text).error).toBe('UNAVAILABLE');
      expect(r.rpc.raw).not.toContain('Lot of Fortune');
      expect(await exportRows(f.s)).toHaveLength(before);
      return;
    }
    expect(r.isError).toBe(false);
    const out = parse<{ charts: { provider_id: string; status?: string; text?: string }[] }>(
      r.text,
    );
    const w = out.charts.find((x) => x.provider_id === 'western-astrology');
    expect(w?.status).toBe('ok');
    check(w?.text ?? '', 'mcp');
    expect(r.text.includes(LOT_ROW), 'mcp reply: lot row').toBe(k.place);
    expect(await exportRows(f.s)).toHaveLength(before + 1);
  });
});

describe('the place gate decides the lots and nothing else (the star rows read no place)', () => {
  const noPlace = CASES[4] as Case; // pseudonymize with keep_birth_data and no keep_locations: chart gate open, place gate shut

  it('with the place gate shut the block says place_withheld and holds no lot, while the patterns, parallels and star rows are whole', async () => {
    await configure(f.c, noPlace);
    const { token } = await localToken(f.c, {
      scopes: ALL_SCOPES,
      redaction_profile: 'pseudonymize',
    });
    const r = await callTool(f.s.app, token, 'get_entity_chart', { entity_id: f.entityId });
    expect(r.isError).toBe(false);
    // The MCP text is Markdown; the JSON payload is what the chart route sends: the snapshot of the withheld read is its own entry.
    expect(placeNote(r.text.replaceAll('\\n', '\n'))).toBe(true);
    expect(r.text.includes(STAR_ROW), 'the star row leaves with the chart gate alone').toBe(true);
    const own = await ownerWestern(f);
    expect(own.payload?.natal.lots).toMatchObject({ status: 'ok' });
    expect(own.text).toContain(LOT_ROW);
  });

  it('the stored snapshot of the owner page keeps its lots: a withheld read neither replaces nor drops it', async () => {
    await configure(f.c, noPlace);
    await chartsSection(f);
    await variables(f);
    const rows = await stored();
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows[0]?.payload)).toContain('"lots"');
    expect(JSON.stringify(rows[0]?.payload)).not.toContain('place_withheld');
    // The bundle of the shut place gate never carries what that stored snapshot holds.
    const r = await chartsSection(f);
    expect(r.markdown).not.toContain(LOT_ROW);
    expect(placeNote(r.markdown)).toBe(true);
  });

  it('a stored snapshot computed with the place does not win over the withheld recomputation (all four sites)', async () => {
    await configure(f.c, noPlace);
    // The stored snapshot's own rendering holds the lot row: that is what a careless egress would serve.
    expect(JSON.stringify((await stored())[0]?.rendered_text)).toContain('Lot of Fortune');
    const sections = [(await chartsSection(f)).markdown, (await variables(f)).markdown];
    const copy = await f.c.ok<EntityChartCopy>(
      f.c.post(`/api/entities/${f.entityId}/charts/copy`, {
        provider_id: 'western-astrology',
        language: 'en',
        as_of: AS_OF,
      }),
      201,
    );
    sections.push(copy.content);
    for (const text of sections) {
      expect(text).not.toContain(LOT_ROW);
      expect(placeNote(text)).toBe(true);
      // The recomputation without the place keeps the star rows: they were never place-derived.
      expect(text).toContain(STAR_ROW);
    }
  });
});
