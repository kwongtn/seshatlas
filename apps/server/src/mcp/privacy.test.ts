// sqlite-only: raw SQLite handle (sqliteClient)
// What a connected app can learn about people (SPEC §9, P7; ADR-0022): with redaction on, no read tool or
// resource shows a name, alias, email or phone number; search is not an oracle for them; client entities and
// trashed records do not exist for an app; birth data is coarsened; an app cannot choose its own profile.
import type { EntityView } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { type TestServer, testServer } from '../test/harness.js';
import { buildWorld, EMAIL, errorCode, leak, tokenFor, type World } from './fixtures-b.js';
import {
  ALL_SCOPES,
  callTool,
  newEntity,
  parse,
  pasteBack,
  rpc,
  scopesExcept,
  withTrailer,
} from './testing.js';

let srv: TestServer;
let w: World;
const owner = () => srv.client;

beforeAll(async () => {
  srv = await testServer();
  w = await buildWorld(srv);
}, 60_000);
afterAll(() => srv.close());

type Profile = 'none' | 'pseudonymize' | 'strip';
interface Hit {
  label: string;
  /** The complete HTTP body, as the client receives it. */
  raw: string;
  text: string;
  code: string | undefined;
}

async function tool(token: string, name: string, args: Record<string, unknown> = {}) {
  const r = await callTool(srv.app, token, name, args);
  // 403: the SDK's scope challenge answers before the tool runs.
  const code =
    r.status === 403 ? 'HTTP_403' : r.isError ? (errorCode(r.text) ?? 'PROTOCOL') : undefined;
  return { ...r, code };
}
const ids = (text: string) =>
  (parse<{ items: { id: string }[] }>(text).items ?? []).map((i) => i.id);

/** Every read tool, prompt and resource of the app, in every format and variant that matters. */
async function surface(token: string): Promise<Hit[]> {
  const hits: Hit[] = [];
  const t = async (name: string, args: Record<string, unknown> = {}) => {
    const r = await tool(token, name, args);
    hits.push({
      label: `${name} ${JSON.stringify(args)}`,
      raw: r.rpc.raw,
      text: r.text,
      code: r.code,
    });
  };
  await t('get_policy');
  for (const id of [w.rAlex, w.rRelated])
    await t('get_reading', {
      reading_id: id,
      include: ['interpretations', 'followups', 'facts', 'snapshots'],
    });
  await t('search_readings');
  await t('search_readings', { query: 'career' });
  await t('search_readings', { query: 'thinks maybe' });
  await t('search_readings', { tags: ['alexandra quill'] });
  await t('search_readings', { querent_entity_id: w.alex.id });
  await t('search_readings', { mentions_entity_id: w.alex.id });
  for (const format of ['markdown', 'json', 'both'])
    for (const variant of ['full', 'minimal', 'continue'])
      await t('get_context_bundle', {
        reading_id: w.rAlex,
        format,
        variant,
        ...(variant === 'continue' ? { question: 'What should I ask next?' } : {}),
      });
  await t('get_context_bundle', {
    reading_id: w.rAlex,
    toggles: { history: 10, entities: true, querent: true, astro: true, charts: true },
  });
  await t('get_context_bundle', { reading_id: w.rRelated });
  await t('list_entities');
  await t('list_entities', { query: 'migration' });
  await t('get_entity', { entity_id: w.alex.id });
  await t('get_entity', { entity_id: w.project.id });
  await t('get_entity_chart', { entity_id: w.alex.id });
  await t('get_statistics');
  await t('get_statistics', { tags: ['alexandra quill'] });
  await t('get_statistics', { querent: w.alex.id });
  await t('list_open_predictions', { until: '2027-12-31T00:00:00Z' });
  const extra = [
    ['prompts/get', { name: 'tpl.standard-tarot', arguments: { reading_id: w.rAlex } }],
    [
      'prompts/get',
      {
        name: 'tpl.standard-tarot',
        arguments: {
          reading_id: w.rAlex,
          variant: 'continue',
          question: 'And then?',
          history: '5',
        },
      },
    ],
    ['resources/read', { uri: `seshatlas://readings/${w.rAlex}` }],
    ['resources/read', { uri: `seshatlas://readings/${w.rRelated}` }],
  ] as const;
  for (const [method, params] of extra) {
    const r = await rpc(srv.app, token, method, params);
    hits.push({
      label: `${method} ${JSON.stringify(params)}`,
      raw: r.raw,
      text: r.raw,
      code: r.message?.error ? 'RPC_ERROR' : undefined,
    });
  }
  return hits;
}

const leaks = (hits: Hit[]) =>
  hits.filter((h) => leak(h.raw)).map((h) => `${h.label} -> ${leak(h.raw)}`);
const failures = (hits: Hit[], allowed: Record<string, string>) =>
  hits
    .filter((h) => h.code && allowed[h.label.split(' ')[0] as string] !== h.code)
    .map((h) => `${h.label} -> ${h.code}: ${h.text.slice(0, 120)}`);

describe('redaction on every read surface', () => {
  const profiles: [Profile, boolean][] = [
    ['pseudonymize', true],
    ['pseudonymize', false],
    ['strip', true],
    ['strip', false],
  ];
  for (const [profile, sensitive] of profiles)
    it(`${profile}${sensitive ? '' : ' without entities:read_sensitive'}: no name, alias, email or phone number anywhere`, async () => {
      const { token } = await tokenFor(srv, {
        redaction_profile: profile,
        scopes: sensitive ? ALL_SCOPES : scopesExcept('entities:read_sensitive'),
      });
      const hits = await surface(token);
      expect(hits.length).toBeGreaterThan(30);
      const found = leaks(hits);
      if (found.length) expect.fail(found.join('\n'));
      // The only refusal is the birth-derived chart: withheld by profile, or by scope.
      expect(failures(hits, { get_entity_chart: sensitive ? 'UNAVAILABLE' : 'HTTP_403' })).toEqual(
        [],
      );
      const all = hits.map((h) => h.raw).join('\n');
      if (profile === 'pseudonymize') {
        expect(all).toContain(w.alex.pseudonym);
        expect(all).toContain('[email]');
        expect(all).toContain('[phone]');
      } else {
        expect(all).toContain('[a colleague]'); // the role word of Alexandra Quill
        expect(all).not.toMatch(/\\"name\\": \\"Person [A-Z]/); // role words, not pseudonyms
      }
    });

  it('none: the real names do appear (so the scan above can see them)', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'none' });
    const hits = await surface(token);
    const all = hits.map((h) => h.raw).join('\n');
    for (const c of ['Alexandra Quill', 'Lexi', EMAIL, '345 6789', 'Alex said maybe'])
      expect(all, c).toContain(c);
    expect(leaks(hits).length).toBeGreaterThan(20);
    // Even then: no client, no trashed record, no birth detail the scope does not allow.
    expect(all).not.toContain('Clara');
    expect(all).not.toContain('Trashed question');
    expect(failures(hits, {})).toEqual([]);
  });
});

describe('the entity resource', () => {
  it('serves a redacted entity, and refuses a hidden one like get_entity does', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const ok = await rpc(srv.app, token, 'resources/read', {
      uri: `seshatlas://entities/${w.alex.id}`,
    });
    expect(ok.message?.error?.message).toBeUndefined(); // actual: "Not a Seshatlas resource URI." (server.ts compares kind with `${name}s`)
    expect(ok.raw).toContain(w.alex.pseudonym);
    expect(leak(ok.raw)).toBeUndefined();
    const hidden = await rpc(srv.app, token, 'resources/read', {
      uri: `seshatlas://entities/${w.clara.id}`,
    });
    expect(hidden.message?.error?.message).toBe('Entity not found.');
  });
});

describe('search is not an oracle for real names', () => {
  it('finds nothing for a real name or alias, but still finds the redacted text', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    for (const query of [
      'Alexandra',
      'Quill',
      'Lexi',
      'Alex',
      'Alexandra Quill',
      'alexandra.quill',
    ])
      expect(ids((await tool(token, 'search_readings', { query })).text), query).toEqual([]);
    for (const query of ['Alexandra', 'Lexi', 'Quill'])
      expect(ids((await tool(token, 'list_entities', { query })).text), query).toEqual([]);
    // Controls: words the client does see are found.
    const maybe = await tool(token, 'search_readings', { query: 'thinks maybe' });
    expect(ids(maybe.text)).toEqual([w.rAlex]);
    const mig = await tool(token, 'list_entities', { query: 'migration' });
    expect(ids(mig.text)).toEqual([w.alex.id]);
    // Attack: a combined query "real name + word that matches" must not reveal the match either.
    expect(ids((await tool(token, 'search_readings', { query: 'Alexandra maybe' })).text)).toEqual(
      [],
    );
    // Same for strip, whose placeholders are role words.
    const strip = await tokenFor(srv, { redaction_profile: 'strip' });
    for (const query of ['Alexandra', 'Lexi'])
      expect(ids((await tool(strip.token, 'search_readings', { query })).text), query).toEqual([]);
  });

  it('tag filters are no oracle for real names either', async () => {
    // Attack: guess a name as a tag; a hit (or the echoed pseudonym) confirms who "Person A" is.
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const found = await tool(token, 'search_readings', { tags: ['alexandra quill'] });
    expect(ids(found.text)).toEqual([]);
    const stats = parse<{ readings: number }>(
      (await tool(token, 'get_statistics', { tags: ['alexandra quill'] })).text,
    );
    expect(stats.readings).toBe(0);
  });

  it('with profile none the same query does find the reading (the filter, not the index, hides it)', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'none' });
    expect(ids((await tool(token, 'search_readings', { query: 'Alexandra' })).text)).toContain(
      w.rAlex,
    );
    expect(ids((await tool(token, 'list_entities', { query: 'Alexandra' })).text)).toContain(
      w.alex.id,
    );
  });
});

describe('client entities are hidden by default', () => {
  let token: string;
  beforeAll(async () => {
    token = (await tokenFor(srv, { redaction_profile: 'pseudonymize' })).token;
  });

  it('removes readings that name a client from search, get_reading, bundles, statistics and open predictions', async () => {
    const all = ids((await tool(token, 'search_readings', { limit: 50 })).text);
    expect(all).toEqual(expect.arrayContaining([w.rAlex, w.rRelated]));
    expect(all).not.toContain(w.rClara);
    for (const args of [
      { query: 'sign the lease' },
      { tags: ['clara'] },
      { mentions_entity_id: w.clara.id },
      { query: 'career' },
    ])
      expect(
        ids((await tool(token, 'search_readings', args)).text),
        JSON.stringify(args),
      ).not.toContain(w.rClara);
    const get = await tool(token, 'get_reading', {
      reading_id: w.rClara,
      include: ['interpretations'],
    });
    expect(get.code).toBe('NOT_FOUND');
    for (const variant of ['full', 'minimal', 'continue']) {
      const b = await tool(token, 'get_context_bundle', {
        reading_id: w.rClara,
        variant,
        question: 'And?',
      });
      expect(b.code, variant).toBe('NOT_FOUND');
    }
    const career = parse<{ readings: number }>(
      (await tool(token, 'get_statistics', { tags: ['career'] })).text,
    );
    expect(career.readings).toBe(2); // rAlex, rRelated: not rClara (hidden), not rTrashed (trashed)
    expect(
      parse<{ readings: number }>((await tool(token, 'get_statistics', { tags: ['clara'] })).text)
        .readings,
    ).toBe(0);
    const open = parse<{ items: { prediction: { id: string } }[] }>(
      (await tool(token, 'list_open_predictions', { until: '2027-12-31T00:00:00Z' })).text,
    );
    const openIds = open.items.map((i) => i.prediction.id);
    expect(openIds).toContain(w.pred.rRelated);
    expect(openIds).not.toContain(w.pred.rClara);
    expect(openIds).not.toContain(w.pred.rTrashed);
    // The resource goes through the same gate.
    const res = await rpc(srv.app, token, 'resources/read', {
      uri: `seshatlas://readings/${w.rClara}`,
    });
    expect(res.message?.error?.message).toBe('Reading not found.');
  });

  it('leaves them out of the related readings of another bundle', async () => {
    const b = await tool(token, 'get_context_bundle', {
      reading_id: w.rAlex,
      toggles: { history: 10 },
    });
    expect(b.text).toContain('happy at work'); // the related reading is there ...
    expect(b.text).not.toContain('sign the lease'); // ... the one that names the client is not
    expect(b.text).not.toContain('Trashed question');
  });

  it('hides the entity: list_entities, get_entity, get_entity_chart, and the links of other entities', async () => {
    const list = parse<{ items: { id: string }[] }>(
      (await tool(token, 'list_entities', { limit: 50 })).text,
    );
    expect(list.items.map((i) => i.id)).toEqual(expect.arrayContaining([w.alex.id, w.project.id]));
    expect(list.items.map((i) => i.id)).not.toContain(w.clara.id);
    expect((await tool(token, 'get_entity', { entity_id: w.clara.id })).code).toBe('NOT_FOUND');
    expect((await tool(token, 'get_entity_chart', { entity_id: w.clara.id })).code).toBe(
      'NOT_FOUND',
    );
    const alex = await tool(token, 'get_entity', { entity_id: w.alex.id });
    expect(alex.text).not.toContain(w.clara.id);
    expect(alex.text).toContain(w.project.id); // the visible link stays
  });

  it('is the same with profile none: hidden means hidden, whatever the profile', async () => {
    const none = (await tokenFor(srv, { redaction_profile: 'none' })).token;
    expect((await tool(none, 'get_reading', { reading_id: w.rClara })).code).toBe('NOT_FOUND');
    expect((await tool(none, 'get_entity', { entity_id: w.clara.id })).code).toBe('NOT_FOUND');
    const alex = await tool(none, 'get_entity', { entity_id: w.alex.id });
    expect(alex.text).not.toContain('Clara');
    const b = await tool(none, 'get_context_bundle', {
      reading_id: w.rAlex,
      toggles: { history: 10, entities: true },
    });
    expect(b.text).not.toContain('Clara');
    expect(b.text).not.toContain('sign the lease');
  });
});

describe('names the reading does not link', () => {
  it('are replaced in every tool, bundles included (question, notes, interpretation recap)', async () => {
    // Attack: a client's first name typed in plain text, with no @mention and no link to the reading.
    const r = await owner().ok<{ reading: { id: string } }>(
      owner().post('/api/readings', {
        kind: 'reading',
        method: 'tarot',
        occurred_at: '2026-10-31T20:00:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        question: 'Did Clara ever call back about Lantern?',
        context_notes: 'Clara Client said she would.',
        deck_ref: 'rws-1909@1.0.0',
        spread_ref: 'three-card@1.0.0',
        placements: [
          { role: 'position', position_key: 'p1', card_ref: 'rws-1909/pentacles-08', sequence: 1 },
          { role: 'position', position_key: 'p2', card_ref: 'rws-1909/swords-02', sequence: 2 },
          { role: 'position', position_key: 'p3', card_ref: 'rws-1909/major-18', sequence: 3 },
        ],
      }),
      201,
    );
    await pasteBack(
      owner(),
      r.reading.id,
      withTrailer('Clara should wait for Lantern.', { summary: 'Clara waits' }),
    );
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const id = r.reading.id;
    const calls: [string, Record<string, unknown>][] = [
      ['get_reading', { reading_id: id, include: ['interpretations'] }],
      ['search_readings', { query: 'call back' }],
      ['get_context_bundle', { reading_id: id }],
      ['get_context_bundle', { reading_id: id, variant: 'minimal', format: 'json' }],
      ['get_context_bundle', { reading_id: id, variant: 'continue', question: 'And then?' }],
    ];
    const bad: string[] = [];
    for (const [name, args] of calls) {
      const res = await tool(token, name, args);
      if (/clara|lantern/i.test(res.rpc.raw)) bad.push(`${name} ${JSON.stringify(args)}`);
    }
    const prompt = await rpc(srv.app, token, 'prompts/get', {
      name: 'tpl.standard-tarot',
      arguments: { reading_id: id },
    });
    if (/clara|lantern/i.test(prompt.raw)) bad.push('prompts/get');
    const resource = await rpc(srv.app, token, 'resources/read', {
      uri: `seshatlas://readings/${id}`,
    });
    if (/clara|lantern/i.test(resource.raw)) bad.push('resources/read');
    if (bad.length) expect.fail(`unlinked names leak through: ${bad.join('; ')}`);
  });
});

describe('trashed records never appear', () => {
  it('readings and entities in the trash do not exist for an app, and their names are still redacted', async () => {
    const none = (await tokenFor(srv, { redaction_profile: 'none' })).token;
    expect((await tool(none, 'get_reading', { reading_id: w.rTrashed })).code).toBe('NOT_FOUND');
    expect((await tool(none, 'get_context_bundle', { reading_id: w.rTrashed })).code).toBe(
      'NOT_FOUND',
    );
    expect((await tool(none, 'get_entity', { entity_id: w.zed.id })).code).toBe('NOT_FOUND');
    expect((await tool(none, 'get_entity_chart', { entity_id: w.zed.id })).code).toBe('NOT_FOUND');
    expect(ids((await tool(none, 'search_readings', { limit: 50 })).text)).not.toContain(
      w.rTrashed,
    );
    expect(ids((await tool(none, 'search_readings', { query: 'Trashed' })).text)).toEqual([]);
    expect(ids((await tool(none, 'list_entities', { limit: 50 })).text)).not.toContain(w.zed.id);
    expect(ids((await tool(none, 'list_entities', { query: 'Zeno' })).text)).toEqual([]);
    const openIds = parse<{ items: { prediction: { id: string } }[] }>(
      (await tool(none, 'list_open_predictions', { until: '2027-12-31T00:00:00Z' })).text,
    ).items.map((i) => i.prediction.id);
    expect(openIds).not.toContain(w.pred.rTrashed);
    const career = parse<{ readings: number }>(
      (await tool(none, 'get_statistics', { tags: ['career'] })).text,
    );
    expect(career.readings).toBe(2);
    // The redactor still knows the trashed entity: its name in another reading's text is replaced.
    const r = await owner().ok<{ reading: { id: string } }>(
      owner().post('/api/readings', {
        kind: 'reading',
        method: 'tarot',
        occurred_at: '2026-10-31T18:00:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        question: 'Did Zeno Trashed (Zed) ever write back?',
        deck_ref: 'rws-1909@1.0.0',
        spread_ref: 'three-card@1.0.0',
        placements: [
          { role: 'position', position_key: 'p1', card_ref: 'rws-1909/pentacles-08', sequence: 1 },
          { role: 'position', position_key: 'p2', card_ref: 'rws-1909/swords-02', sequence: 2 },
          { role: 'position', position_key: 'p3', card_ref: 'rws-1909/major-18', sequence: 3 },
        ],
      }),
      201,
    );
    const pseudo = (await tokenFor(srv, { redaction_profile: 'pseudonymize' })).token;
    const got = await tool(pseudo, 'get_reading', { reading_id: r.reading.id });
    expect(got.code).toBeUndefined();
    expect(got.text).not.toMatch(/zeno|trashed|\bzed\b/i);
  });
});

describe('birth data', () => {
  const entity = (token: string, id = w.alex.id) => tool(token, 'get_entity', { entity_id: id });

  it('is coarsened to year-month under pseudonymize, with the entities:read_sensitive scope', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const e = parse<{ gender: string; birth: Record<string, unknown>; stories: unknown[] }>(
      (await entity(token)).text,
    );
    expect(e.gender).toBe('female');
    expect(e.birth).toEqual({
      date: '1990-05',
      time: null,
      time_known: null,
      calendar: null,
      tz: null,
      place: null,
    });
    expect(e.stories).toHaveLength(1);
    const raw = (await entity(token)).rpc.raw;
    for (const exact of ['1990-05-17', '08:30', '17T08', 'Kuala_Lumpur'])
      expect(raw, exact).not.toContain(exact);
    expect(leak(raw)).toBeUndefined();
  });

  it('is complete only with profile none', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'none' });
    const e = parse<{ birth: { date: string; time: string }; birth_lunar: unknown }>(
      (await entity(token)).text,
    );
    expect(e.birth).toMatchObject({ date: '1990-05-17', time: '08:30' });
    expect(e.birth_lunar).toBeTruthy();
  });

  it('is absent under strip', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'strip' });
    const e = parse<Record<string, unknown>>((await entity(token)).text);
    expect(Object.keys(e).sort()).toEqual(['id', 'name', 'relationship', 'type']);
  });

  it('is not returned at all without entities:read_sensitive (no birth, gender or stories)', async () => {
    for (const profile of ['none', 'pseudonymize'] as const) {
      const { token } = await tokenFor(srv, {
        redaction_profile: profile,
        scopes: scopesExcept('entities:read_sensitive'),
      });
      const e = parse<Record<string, unknown>>((await entity(token)).text);
      for (const key of ['birth', 'birth_lunar', 'gender', 'stories'])
        expect(e, `${profile} ${key}`).not.toHaveProperty(key);
      expect(JSON.stringify(e)).not.toMatch(/1990|female|transfer/);
      const list = (await tool(token, 'list_entities')).text;
      expect(list).not.toMatch(/1990|female|transfer/);
      expect((await tool(token, 'get_entity_chart', { entity_id: w.alex.id })).code).toBe(
        'HTTP_403',
      );
    }
  });

  it('keeps the derived chart back under pseudonymize unless the owner keeps birth data', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const refused = await tool(token, 'get_entity_chart', { entity_id: w.alex.id });
    expect(refused.code).toBe('UNAVAILABLE');
    expect(refused.rpc.raw).not.toMatch(/1990|农历|月相|lunar/i);
    const settings = await owner().ok<
      Record<string, unknown> & { redaction_options: Record<string, unknown> }
    >(owner().get('/api/settings'));
    const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = settings;
    await owner().ok(
      owner().put('/api/settings', {
        ...doc,
        redaction_options: { ...settings.redaction_options, keep_birth_data: true },
      }),
    );
    try {
      const open = await tool(token, 'get_entity_chart', { entity_id: w.alex.id });
      expect(open.code).toBeUndefined();
      expect(parse<{ charts: unknown[] }>(open.text).charts.length).toBeGreaterThan(0);
      expect(leak(open.rpc.raw)).toBeUndefined();
      // With the option on, the exact date is also what get_entity shows (the owner chose that).
      const e = parse<{ birth: { date: string } }>((await entity(token)).text);
      expect(e.birth.date).toBe('1990-05-17');
    } finally {
      await owner().ok(owner().put('/api/settings', doc));
    }
    expect((await tool(token, 'get_entity_chart', { entity_id: w.alex.id })).code).toBe(
      'UNAVAILABLE',
    );
  });
});

describe('an app cannot choose its profile', () => {
  it('rejects a redaction_profile argument as unknown, and writes no export for it', async () => {
    const { token } = await tokenFor(srv, { redaction_profile: 'pseudonymize' });
    const before = sqliteClient(srv.ctx.db)
      .prepare('SELECT count(*) AS n FROM export_records')
      .get() as {
      n: number;
    };
    const flat = await tool(token, 'get_context_bundle', {
      reading_id: w.rAlex,
      redaction_profile: 'none',
    });
    expect(flat.isError).toBe(true);
    expect(flat.text).toMatch(/Unrecognized key.*redaction_profile/);
    const nested = await tool(token, 'get_context_bundle', {
      reading_id: w.rAlex,
      toggles: { redaction_profile: 'none' },
    });
    expect(nested.isError).toBe(true);
    expect(nested.text).toMatch(/Unrecognized key/);
    for (const [name, args] of [
      ['get_reading', { reading_id: w.rAlex, redaction_profile: 'none' }],
      ['search_readings', { redaction_profile: 'none' }],
      ['get_entity', { entity_id: w.alex.id, profile: 'none' }],
      ['list_entities', { redaction: 'none' }],
      ['get_statistics', { redaction_profile: 'none' }],
    ] as const) {
      const r = await tool(token, name, args);
      expect(r.isError, name).toBe(true);
      expect(leak(r.rpc.raw), name).toBeUndefined();
    }
    const after = sqliteClient(srv.ctx.db)
      .prepare('SELECT count(*) AS n FROM export_records')
      .get() as {
      n: number;
    };
    expect(after.n).toBe(before.n);
    // The profile of the same call without the argument is still the client's.
    const ok = await tool(token, 'get_context_bundle', { reading_id: w.rAlex });
    expect(ok.text).toContain('Redaction: pseudonymize');
  });

  it('a client whose setting is none sees names, and the owner can lower or raise it afterwards', async () => {
    const t = await tokenFor(srv, { redaction_profile: 'none' });
    expect((await tool(t.token, 'get_reading', { reading_id: w.rAlex })).text).toContain(
      'Alexandra Quill',
    );
    await owner().ok(owner().patch(`/api/connected-apps/${t.id}`, { redaction_profile: 'strip' }));
    const after = await tool(t.token, 'get_reading', { reading_id: w.rAlex });
    expect(leak(after.rpc.raw)).toBeUndefined();
    expect(after.text).toContain('"redaction_profile": "strip"');
  });
});

describe('client entities with can_see_clients', () => {
  let seer: string; // profile none, may see clients
  let seerPseudo: string;
  let clara: EntityView;
  const exportCount = () =>
    (
      sqliteClient(srv.ctx.db).prepare('SELECT count(*) AS n FROM export_records').get() as {
        n: number;
      }
    ).n;

  beforeAll(async () => {
    seer = (await tokenFor(srv, { redaction_profile: 'none', can_see_clients: true })).token;
    seerPseudo = (await tokenFor(srv, { redaction_profile: 'pseudonymize', can_see_clients: true }))
      .token;
    clara = w.clara;
  });

  it('without consent: CONSENT_REQUIRED for the reading, the bundle, the entity and its chart; nothing is recorded', async () => {
    for (const t of [seer, seerPseudo]) {
      const before = exportCount();
      expect((await tool(t, 'get_reading', { reading_id: w.rClara })).code).toBe(
        'CONSENT_REQUIRED',
      );
      for (const format of ['markdown', 'json', 'both'])
        expect(
          (await tool(t, 'get_context_bundle', { reading_id: w.rClara, format })).code,
          format,
        ).toBe('CONSENT_REQUIRED');
      expect((await tool(t, 'get_entity', { entity_id: clara.id })).code).toBe('CONSENT_REQUIRED');
      expect((await tool(t, 'get_entity_chart', { entity_id: clara.id })).code).toBe(
        'CONSENT_REQUIRED',
      );
      // The resource goes through the same gate.
      const res = await rpc(srv.app, t, 'resources/read', {
        uri: `seshatlas://readings/${w.rClara}`,
      });
      expect(res.message?.error?.message).toMatch(/not consented/);
      expect(exportCount()).toBe(before);
      // Silent elsewhere: the reading and the entity are simply left out.
      expect(ids((await tool(t, 'search_readings', { limit: 50 })).text)).not.toContain(w.rClara);
      expect(ids((await tool(t, 'list_entities', { limit: 50 })).text)).not.toContain(clara.id);
      const career = parse<{ readings: number }>(
        (await tool(t, 'get_statistics', { tags: ['career'] })).text,
      );
      expect(career.readings).toBe(2);
      const open = parse<{ items: { prediction: { id: string } }[] }>(
        (await tool(t, 'list_open_predictions', { until: '2027-12-31T00:00:00Z' })).text,
      );
      expect(open.items.map((i) => i.prediction.id)).not.toContain(w.pred.rClara);
      const b = await tool(t, 'get_context_bundle', {
        reading_id: w.rAlex,
        toggles: { history: 10 },
      });
      expect(b.text).not.toContain('sign the lease');
    }
  });

  it('does not name the client through another entity either', async () => {
    // Attack: the client cannot be read, but Alexandra's entity links to her ("advises Clara Client").
    for (const t of [seer, seerPseudo]) {
      const e = await tool(t, 'get_entity', { entity_id: w.alex.id });
      expect(e.rpc.raw, 'get_entity').not.toMatch(/clara/i);
      const list = await tool(t, 'list_entities', { limit: 50 });
      expect(list.rpc.raw, 'list_entities').not.toMatch(/clara/i);
      const b = await tool(t, 'get_context_bundle', {
        reading_id: w.rAlex,
        toggles: { history: 10, entities: true },
      });
      expect(b.rpc.raw, 'bundle').not.toMatch(/clara/i);
    }
  });

  it('with consent: the reading, bundle and entity appear, pseudonymized even for a profile-none app', async () => {
    await owner().ok(owner().post(`/api/entities/${clara.id}/consent`, { llm_export: true }), 201);
    const r = await tool(seer, 'get_reading', {
      reading_id: w.rClara,
      include: ['interpretations', 'followups'],
    });
    expect(r.code).toBeUndefined();
    expect(parse<{ redaction_profile: string }>(r.text).redaction_profile).toBe('pseudonymize');
    expect(leak(r.rpc.raw)).toBeUndefined();
    for (const format of ['markdown', 'json', 'both']) {
      const b = await tool(seer, 'get_context_bundle', { reading_id: w.rClara, format });
      expect(b.code, format).toBeUndefined();
      expect(b.text).toMatch(/Redaction: pseudonymize|"redaction_profile": "pseudonymize"/);
      expect(leak(b.rpc.raw), format).toBeUndefined();
    }
    const e = await tool(seer, 'get_entity', { entity_id: clara.id });
    expect(e.code).toBeUndefined();
    expect(parse<{ name: string }>(e.text).name).toMatch(/^Person /);
    expect(leak(e.rpc.raw)).toBeUndefined();
    const found = ids((await tool(seer, 'search_readings', { limit: 50 })).text);
    expect(found).toContain(w.rClara);
    const res = await rpc(srv.app, seer, 'resources/read', {
      uri: `seshatlas://readings/${w.rClara}`,
    });
    expect(res.message?.error).toBeUndefined();
    expect(leak(res.raw)).toBeUndefined();
    // Predictions of the reading are listed, redacted.
    const open = await tool(seer, 'list_open_predictions', { until: '2027-12-31T00:00:00Z' });
    expect(open.text).toContain(w.pred.rClara);
    const mine = parse<{ items: { prediction: { id: string; text: string } }[] }>(
      open.text,
    ).items.find((i) => i.prediction.id === w.pred.rClara);
    expect(mine?.prediction.text).not.toMatch(/clara/i);
  });

  it('a consented client is pseudonymized in the links of other entities too', async () => {
    // Clara consented (at least pseudonymize): the profile-none app must not read her name in Alexandra's links.
    const alex = await tool(seer, 'get_entity', { entity_id: w.alex.id });
    expect(alex.text).toContain(w.clara.id); // the link is there ...
    expect(alex.rpc.raw).not.toMatch(/clara/i); // ... without her name or the note that names her
    expect((await tool(seer, 'list_entities', { limit: 50 })).rpc.raw).not.toMatch(/clara/i);
  });

  it('redaction_min strip raises a profile-none app to strip', async () => {
    await owner().ok(
      owner().post(`/api/entities/${clara.id}/consent`, {
        llm_export: true,
        redaction_min: 'strip',
      }),
      201,
    );
    const r = await tool(seer, 'get_reading', { reading_id: w.rClara });
    expect(parse<{ redaction_profile: string }>(r.text).redaction_profile).toBe('strip');
    expect(leak(r.rpc.raw)).toBeUndefined();
    const b = await tool(seer, 'get_context_bundle', { reading_id: w.rClara });
    expect(b.text).toContain('Redaction: strip');
    expect(b.text).not.toContain('## Mentioned entities');
    const e = await tool(seer, 'get_entity', { entity_id: clara.id });
    expect(Object.keys(parse<object>(e.text)).sort()).toEqual([
      'id',
      'name',
      'relationship',
      'type',
    ]);
    expect(leak(e.rpc.raw)).toBeUndefined();
  });

  it('a later refusal blocks the client again', async () => {
    await owner().ok(owner().post(`/api/entities/${clara.id}/consent`, { llm_export: false }), 201);
    expect((await tool(seer, 'get_reading', { reading_id: w.rClara })).code).toBe(
      'CONSENT_REQUIRED',
    );
    expect((await tool(seer, 'get_entity', { entity_id: clara.id })).code).toBe('CONSENT_REQUIRED');
    // A person who is not a client but refused is blocked too, and so is a trashed client.
    const refuser = await newEntity(owner(), { type: 'person', name: 'Rae Refuse' });
    await owner().ok(
      owner().post(`/api/entities/${refuser.id}/consent`, { llm_export: false }),
      201,
    );
    const rr = await owner().ok<{ reading: { id: string } }>(
      owner().post('/api/readings', {
        kind: 'reading',
        method: 'tarot',
        occurred_at: '2026-10-31T19:00:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
        question: 'About Rae',
        deck_ref: 'rws-1909@1.0.0',
        spread_ref: 'three-card@1.0.0',
        mentions: [refuser.id],
        placements: [
          { role: 'position', position_key: 'p1', card_ref: 'rws-1909/pentacles-08', sequence: 1 },
          { role: 'position', position_key: 'p2', card_ref: 'rws-1909/swords-02', sequence: 2 },
          { role: 'position', position_key: 'p3', card_ref: 'rws-1909/major-18', sequence: 3 },
        ],
      }),
      201,
    );
    for (const t of [seer, seerPseudo])
      expect((await tool(t, 'get_reading', { reading_id: rr.reading.id })).code).toBe(
        'CONSENT_REQUIRED',
      );
  });
});
