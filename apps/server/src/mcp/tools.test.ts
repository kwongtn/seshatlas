// The 16 tools, the resources and the prompts of /mcp over real HTTP (SPEC §11.3 to §11.5): the published
// surface matches packages/mcp, every input schema compiles and is closed, both protocol eras answer, a
// reading goes get_reading -> get_context_bundle -> add_interpretation (pending, with provenance), search
// pages without gaps, and open predictions come from accepted interpretations only.
import { POLICY_TEXT, RESOURCE_TEMPLATES, SERVER_INSTRUCTIONS, TOOLS } from '@seshatlas/mcp';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import {
  ALL_GRANTABLE,
  AUTHOR,
  bundleHash,
  count,
  failure,
  footprint,
  modern,
  modernTool,
  newReading,
  okJson,
  pinClock,
  result,
  sql,
  tokenWith,
  withTrailer,
} from './fixtures-a.js';
import { callTool, rpc } from './testing.js';

interface Listed {
  name: string;
  title: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: { readOnlyHint?: boolean };
}
interface Page {
  items: { id: string }[];
  next_cursor: string | null;
}

let srv: TestServer;
let owner: TestClient;
let tok: string;
let clientId: string;
// Readings: r1 and r2 share an instant (the cursor must break the tie), r3 is older, r4 holds the open loops.
let r1: string;
let r2: string;
let r3: string;
let r4: string;
const loopAnswer = withTrailer('## Loop\n\nSomething will land.', {
  predictions: [
    {
      text: 'OPEN-ACCEPTED lands',
      horizon: { kind: 'relative', relative: '2-3 weeks' },
      confidence: 0.5,
    },
  ],
});

const call = (name: string, args: Record<string, unknown> = {}) =>
  callTool(srv.app, tok, name, args);
const placements = (...refs: string[]) =>
  refs.map((card_ref, i) => ({
    role: 'position',
    position_key: `p${i + 1}`,
    card_ref,
    sequence: i + 1,
  }));

beforeAll(async () => {
  pinClock();
  srv = await testServer();
  owner = srv.client;
  await owner.setup();
  const t = await tokenWith(owner, ALL_GRANTABLE);
  tok = t.token;
  clientId = t.id;
  // Default is 60 calls a minute; this file makes more (access.test.ts covers the limit itself).
  await owner.ok(owner.patch(`/api/connected-apps/${clientId}`, { rate_limit_per_min: 6000 }));
  r1 = await newReading(owner, { tags: ['work', 'Lighthouse', 'paging'] });
  r2 = await newReading(owner, {
    question: 'Will the garden bloom this spring?',
    tags: ['garden', 'paging'],
    placements: placements('rws-1909/cups-03', 'rws-1909/swords-02', 'rws-1909/major-18'),
  });
  r3 = await newReading(owner, {
    occurred_at: '2026-10-29T09:00:00+08:00',
    question: 'Is the old lighthouse safe to visit?',
    tags: ['paging'],
    placements: placements('rws-1909/wands-01', 'rws-1909/swords-02', 'rws-1909/major-18'),
  });
  r4 = await newReading(owner, {
    occurred_at: '2026-10-20T09:00:00+08:00',
    question: 'Which loops are still open?',
    tags: ['loops'],
  });
  // r2 gets an accepted interpretation and a follow-up (has_followup); r4 an accepted prediction.
  const paste = (id: string, body: string) =>
    owner.ok(
      owner.post(`/api/readings/${id}/interpretations`, {
        channel: 'paste',
        body_markdown: body,
        author: AUTHOR,
      }),
      201,
    );
  await paste(r2, withTrailer('## Garden\n\nIt will bloom.'));
  await owner.ok(
    owner.post(`/api/readings/${r2}/followups`, { outcome: 'happened', text: 'It bloomed.' }),
    201,
  );
  await paste(r4, loopAnswer);
}, 60_000);
afterAll(async () => {
  vi.useRealTimers();
  await srv.close();
});

/** Valid arguments per tool: the schema check and the unknown-argument check share them. */
const SAMPLE = (): Record<string, Record<string, unknown>> => ({
  get_policy: {},
  list_decks: {},
  get_deck: { deck_id: 'rws-1909' },
  get_card: { canonical: 'tarot:cups:03' },
  list_spreads: {},
  get_spread: { spread_id: 'three-card' },
  search_readings: { limit: 5 },
  get_reading: { reading_id: r1 },
  get_context_bundle: { reading_id: r1 },
  list_entities: {},
  get_entity: { entity_id: r1 },
  get_astro_context: { datetime: '2026-10-31T17:48:00+08:00', tz: 'Asia/Kuala_Lumpur' },
  get_entity_chart: { entity_id: r1 },
  get_statistics: {},
  list_open_predictions: {},
  add_interpretation: { reading_id: r1, body_markdown: 'x', author: AUTHOR },
});

describe('tools/list', () => {
  const listed = async () => {
    const r = await rpc(srv.app, tok, 'tools/list');
    expect(r.status).toBe(200);
    return result<{ tools: Listed[] }>(r).tools;
  };

  it('returns exactly the 16 tools of packages/mcp, with their titles and descriptions', async () => {
    const tools = await listed();
    expect(tools).toHaveLength(16);
    expect(tools.map((t) => t.name)).toEqual(TOOLS.map((t) => t.name));
    for (const [i, t] of tools.entries()) {
      expect(t.title).toBe(TOOLS[i]?.title);
      expect(t.description).toBe(TOOLS[i]?.description);
      // Read-only everywhere except the one write, which is the pending proposal.
      expect(t.annotations.readOnlyHint).toBe(!TOOLS[i]?.writes);
    }
    expect(tools.filter((t) => !t.annotations.readOnlyHint).map((t) => t.name)).toEqual([
      'add_interpretation',
    ]);
  });

  it('serves the same list in the 2026-07-28 era', async () => {
    const r = await modern(srv, tok, 'tools/list');
    expect(r.status).toBe(200);
    expect(result<{ tools: Listed[] }>(r).tools.map((t) => t.name)).toEqual(
      TOOLS.map((t) => t.name),
    );
  });

  it('gives every tool a closed input schema that compiles under JSON Schema 2020-12', async () => {
    const ajv = new Ajv2020({ strict: true, allErrors: true });
    addFormats(ajv);
    const samples = SAMPLE();
    for (const t of await listed()) {
      const validate = ajv.compile(t.inputSchema);
      expect(t.inputSchema.type, t.name).toBe('object');
      // No tool takes an argument it did not declare.
      expect(t.inputSchema.additionalProperties, t.name).toBe(false);
      expect(validate(samples[t.name]), `${t.name}: ${ajv.errorsText(validate.errors)}`).toBe(true);
      expect(validate({ ...samples[t.name], bogus: 1 }), `${t.name} accepted an unknown key`).toBe(
        false,
      );
    }
  });

  it('rejects an unknown argument on every tool before the body runs', async () => {
    const before = await footprint(srv);
    for (const spec of TOOLS) {
      const r = await call(spec.name, { ...SAMPLE()[spec.name], bogus: 1 });
      // The SDK's validation error: a normal result with isError, not a protocol error.
      expect(r.status, spec.name).toBe(200);
      expect(r.isError, spec.name).toBe(true);
      expect(r.text, spec.name).toMatch(/Input validation error.*Unrecognized key.*bogus/);
    }
    expect(await footprint(srv)).toEqual(before);
  });

  it('rejects get_card with both or neither of card_ref and canonical', async () => {
    for (const args of [{ card_ref: 'rws-1909/cups-03', canonical: 'tarot:cups:03' }, {}]) {
      const r = await call('get_card', args);
      expect(r.isError).toBe(true);
      expect(r.text).toContain('Give exactly one of card_ref and canonical');
    }
  });
});

describe('policy and instructions', () => {
  it('get_policy returns POLICY_TEXT in both eras, without recording an export', async () => {
    const before = await count(srv, 'export_records');
    const legacy = await call('get_policy');
    expect(legacy.isError).toBe(false);
    expect(legacy.text).toBe(POLICY_TEXT);
    expect((await modernTool(srv, tok, 'get_policy')).text).toBe(POLICY_TEXT);
    expect(await count(srv, 'export_records')).toBe(before);
  });

  it('initialize carries SERVER_INSTRUCTIONS (2025-06-18 handshake)', async () => {
    const r = await rpc(srv.app, tok, 'initialize', {
      protocolVersion: '2025-06-18',
      capabilities: {},
      clientInfo: { name: 't', version: '1' },
    });
    expect(r.status).toBe(200);
    const res = r.message?.result as {
      protocolVersion: string;
      instructions: string;
      serverInfo: { name: string };
    };
    expect(res.protocolVersion).toBe('2025-06-18');
    expect(res.instructions).toBe(SERVER_INSTRUCTIONS);
    expect(res.serverInfo.name).toBe('seshatlas');
  });

  it('server/discover carries SERVER_INSTRUCTIONS (2026-07-28 has no initialize)', async () => {
    const r = await modern(srv, tok, 'server/discover');
    expect(r.status).toBe(200);
    const res = r.message?.result as { supportedVersions: string[]; instructions: string };
    expect(res.supportedVersions).toContain('2026-07-28');
    expect(res.instructions).toBe(SERVER_INSTRUCTIONS);
  });
});

describe('reading round trip', () => {
  it('get_reading -> get_context_bundle -> add_interpretation stores a pending row with provenance', async () => {
    const reading = okJson<{
      id: string;
      placements: { card_ref: string }[];
      interpretations: unknown[];
    }>(await call('get_reading', { reading_id: r1, include: ['interpretations', 'followups'] }));
    expect(reading.id).toBe(r1);
    expect(reading.placements.map((p) => p.card_ref)).toEqual([
      'rws-1909/pentacles-08',
      'rws-1909/swords-02',
      'rws-1909/major-18',
    ]);
    expect(reading.interpretations).toEqual([]);

    const bundle = await call('get_context_bundle', { reading_id: r1 });
    expect(bundle.isError).toBe(false);
    expect(bundle.text).toContain('## Draw');
    const hash = bundleHash(bundle.text);
    const exportRow = await sql<{
      id: string;
      variant: string;
      prompt_ref: string;
      reading_revision: number;
    }>(
      srv,
      'SELECT * FROM export_records WHERE bundle_hash = ? AND destination = ?',
      hash,
      `mcp:${clientId}`,
    );
    expect(exportRow).toHaveLength(1);
    const exp = exportRow[0] as (typeof exportRow)[number];
    expect(exp.variant).toBe('full');
    expect(JSON.parse(exp.prompt_ref).bundle_hash).toBe(hash);

    const before = await footprint(srv);
    const stored = okJson<{ id: string; status: string; message: string }>(
      await call('add_interpretation', {
        reading_id: r1,
        body_markdown: withTrailer('## Reading\n\nA staged beta.', {
          summary: 'Stage it.',
          predictions: [{ text: 'PENDING-NOPREDICTION', horizon: { kind: 'open' } }],
        }),
        author: { ...AUTHOR, name: 'Claude Test' },
        bundle_hash: hash,
      }),
    );
    expect(stored.status).toBe('pending');
    expect(stored.message).toContain('you cannot accept it');
    expect(await count(srv, 'interpretations')).toBe(before.interpretations + 1);

    const row = (
      await sql<{
        status: string;
        channel: string;
        author_type: string;
        author: string;
        export_record_id: string;
        prompt_ref: string;
        reading_revision: number;
        body_markdown: string;
        structured: string;
        status_changed_at: string | null;
      }>(srv, 'SELECT * FROM interpretations WHERE id = ?', stored.id)
    )[0];
    expect(row).toMatchObject({
      status: 'pending',
      channel: 'mcp',
      author_type: 'llm',
      export_record_id: exp.id, // the client's own ExportRecord of that bundle
      prompt_ref: exp.prompt_ref,
      reading_revision: exp.reading_revision,
      status_changed_at: null,
    });
    expect(JSON.parse(row?.author ?? '{}')).toMatchObject({
      type: 'llm',
      name: 'Claude Test',
      provider: 'anthropic',
      model: 'claude-test-1',
      client_id: clientId,
    });
    expect(row?.body_markdown).toBe('## Reading\n\nA staged beta.');
    expect(JSON.parse(row?.structured ?? '{}').summary).toBe('Stage it.');

    // Pending text is invisible to every read surface and creates no prediction.
    const after = okJson<{ interpretations: unknown[]; predictions: unknown[] }>(
      await call('get_reading', { reading_id: r1, include: ['interpretations'] }),
    );
    expect(after.interpretations).toEqual([]);
    expect(after.predictions).toEqual([]);
    expect(await count(srv, 'predictions')).toBe(1); // only r4's accepted one
    const found = okJson<Page & { items: { accepted_interpretations: number }[] }>(
      await call('search_readings', { tags: ['work'] }),
    );
    expect(found.items.map((i) => i.id)).toEqual([r1]);
    expect(found.items[0]?.accepted_interpretations).toBe(0);
  });

  it('keeps no export link for a hash it never served', async () => {
    const r = okJson<{ id: string }>(
      await call('add_interpretation', {
        reading_id: r3,
        body_markdown: 'No provenance.',
        author: AUTHOR,
        bundle_hash: `sha256:${'0'.repeat(64)}`,
      }),
    );
    const row = (
      await sql<{ export_record_id: string | null; prompt_ref: string | null; status: string }>(
        srv,
        'SELECT export_record_id, prompt_ref, status FROM interpretations WHERE id = ?',
        r.id,
      )
    )[0];
    expect(row).toEqual({ export_record_id: null, prompt_ref: null, status: 'pending' });
  });

  it('answers NOT_FOUND for an unknown reading and writes nothing', async () => {
    const before = await footprint(srv);
    const missing = '01a1915b-e080-7257-b9b2-4b8f561d0000';
    for (const [tool, args] of [
      ['get_reading', { reading_id: missing }],
      ['get_context_bundle', { reading_id: missing }],
      ['add_interpretation', { reading_id: missing, body_markdown: 'x', author: AUTHOR }],
    ] as const) {
      const r = await call(tool, args);
      expect(failure(r), tool).toEqual({ error: 'NOT_FOUND', message: 'Reading not found.' });
    }
    const after = await footprint(srv);
    expect(after.exports).toBe(before.exports);
    expect(after.interpretations).toBe(before.interpretations);
  });

  it('refuses the history variant of a bundle with INVALID_ARGUMENT', async () => {
    const r = await call('get_context_bundle', { reading_id: r1, variant: 'history' });
    expect(failure(r).error).toBe('INVALID_ARGUMENT');
  });

  it('records a minimal export for get_reading and audits every call under the client', async () => {
    const minimal = await sql<{ bundle_hash: string; bytes: number; prompt_ref: string | null }>(
      srv,
      "SELECT bundle_hash, bytes, prompt_ref FROM export_records WHERE reading_id = ? AND variant = 'minimal' AND destination = ?",
      r1,
      `mcp:${clientId}`,
    );
    expect(minimal.length).toBeGreaterThan(0); // the get_reading call of the first test
    expect(minimal[0]?.bundle_hash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(minimal[0]?.bytes).toBeGreaterThan(0);
    expect(minimal[0]?.prompt_ref).toBeNull();
    const audits = await sql<{ actor: string; details: string }>(
      srv,
      "SELECT actor, details FROM audit_events WHERE action = 'mcp.tool_call' ORDER BY rowid",
    );
    expect(audits.length).toBeGreaterThan(0);
    for (const a of audits) expect(a.actor).toBe(`mcp:${clientId}`);
    expect(audits.some((a) => JSON.parse(a.details).tool === 'add_interpretation')).toBe(true);
    // The audit event names the tool and its outcome, never the text of the interpretation.
    expect(audits.map((a) => a.details).join('\n')).not.toContain('A staged beta');
  });
});

describe('decks, cards and spreads', () => {
  it('list_decks, get_deck (by id and by pinned ref) and get_spread', async () => {
    const decks = okJson<{ id: string; ref: string; card_count: number }[]>(
      await call('list_decks'),
    );
    expect(decks.map((d) => d.id).sort()).toEqual([
      'elder-futhark',
      'petit-lenormand-36',
      'playing-cards-52',
      'round-tarot-78',
      'rws-1909',
    ]);
    expect(decks).toContainEqual(
      expect.objectContaining({ id: 'rws-1909', ref: 'rws-1909@1.0.0', card_count: 78 }),
    );
    for (const deck_id of ['rws-1909', 'rws-1909@1.0.0']) {
      const d = okJson<{
        id: string;
        orientation_model: { type: string };
        cards: { card_ref: string }[];
      }>(await call('get_deck', { deck_id }));
      expect(d.id).toBe('rws-1909');
      expect(d.orientation_model.type).toBe('binary');
      expect(d.cards).toHaveLength(78);
      expect(d.cards.map((c) => c.card_ref)).toContain('rws-1909/cups-03');
    }
    // Meanings are not in the deck listing.
    expect((await call('get_deck', { deck_id: 'rws-1909' })).text).not.toContain('"keywords"');
    expect(failure(await call('get_deck', { deck_id: 'no-such-deck' })).error).toBe('NOT_FOUND');

    const spreads = okJson<{ id: string }[]>(await call('list_spreads'));
    expect(spreads.map((s) => s.id)).toContain('three-card');
    const spread = okJson<{ id: string; ref: string; positions: { key: string; label: string }[] }>(
      await call('get_spread', { spread_id: 'three-card' }),
    );
    expect(spread.ref).toBe('three-card@1.0.0');
    expect(spread.positions.map((p) => [p.key, p.label])).toEqual([
      ['p1', 'Past'],
      ['p2', 'Present'],
      ['p3', 'Future'],
    ]);
    expect(failure(await call('get_spread', { spread_id: 'no-such-spread' })).error).toBe(
      'NOT_FOUND',
    );
  });

  it('get_card by card_ref and by canonical agree; orientation and overlays follow the arguments', async () => {
    await owner.ok(
      owner.put('/api/overlays/personal/rws-1909', {
        locale: 'en',
        cards: { 'cups-03': { notes: 'PERSONAL-OVERLAY-NOTE' } },
        position_meanings: {},
      }),
    );
    try {
      type Card = {
        card_ref: string;
        canonical: string;
        meanings: Record<
          string,
          { orientation_key: string; notes: { text: string; layer: { kind: string } }[] }
        >;
      };
      const byRef = okJson<Card>(await call('get_card', { card_ref: 'rws-1909/cups-03' }));
      const byKey = okJson<Card>(await call('get_card', { canonical: 'tarot:cups:03' }));
      expect(byKey).toEqual(byRef);
      expect(byRef.card_ref).toBe('rws-1909/cups-03');
      expect(byRef.canonical).toBe('tarot:cups:03');
      // No orientation given: both orientations of a binary deck.
      expect(Object.keys(byRef.meanings)).toEqual(['upright', 'reversed']);
      expect(byRef.meanings.upright?.notes).toEqual([
        expect.objectContaining({
          text: 'PERSONAL-OVERLAY-NOTE',
          layer: expect.objectContaining({ kind: 'personal' }),
        }),
      ]);

      const plain = await call('get_card', {
        card_ref: 'rws-1909/cups-03',
        include_overlays: false,
      });
      expect(plain.text).not.toContain('PERSONAL-OVERLAY-NOTE');
      expect(okJson<Card>(plain).meanings.upright?.notes).toEqual([]);

      const reversed = okJson<Card>(
        await call('get_card', { card_ref: 'rws-1909/cups-03', orientation_key: 'reversed' }),
      );
      expect(Object.keys(reversed.meanings)).toEqual(['reversed']);
      expect(failure(await call('get_card', { card_ref: 'rws-1909/no-such-03' })).error).toBe(
        'NOT_FOUND',
      );
      expect(failure(await call('get_card', { canonical: 'tarot:cups:99' })).error).toBe(
        'NOT_FOUND',
      );
    } finally {
      await owner.ok(
        owner.put('/api/overlays/personal/rws-1909', {
          locale: 'en',
          cards: {},
          position_meanings: {},
        }),
      );
    }
  });
});

describe('search_readings', () => {
  const search = async (args: Record<string, unknown>) =>
    okJson<Page>(await call('search_readings', args));
  const ids = (p: Page) => p.items.map((i) => i.id);

  it('finds by text and filters by method, deck, spread, tag, canonical card and follow-up', async () => {
    expect(ids(await search({ query: 'garden' }))).toEqual([r2]);
    expect(ids(await search({ query: 'lighthouse' })).sort()).toEqual([r1, r3].sort()); // r1 by tag, r3 by question
    expect(ids(await search({ query: 'nothingmatchesthis' }))).toEqual([]);
    expect(ids(await search({ method: 'tarot', tags: ['paging'] }))).toHaveLength(3);
    expect(ids(await search({ deck_id: 'rws-1909', tags: ['paging'] }))).toHaveLength(3);
    expect(ids(await search({ deck_id: 'other-deck' }))).toEqual([]);
    expect(ids(await search({ spread_id: 'three-card', tags: ['paging'] }))).toHaveLength(3);
    expect(ids(await search({ spread_id: 'celtic-cross-10' }))).toEqual([]);
    expect(ids(await search({ tags: ['garden'] }))).toEqual([r2]);
    expect(ids(await search({ canonical: ['tarot:cups:03'] }))).toEqual([r2]);
    expect(ids(await search({ canonical: ['tarot:cups:03', 'tarot:wands:01'] }))).toEqual([]); // all of them
    expect(ids(await search({ has_followup: true }))).toEqual([r2]);
    expect(ids(await search({ has_followup: false, tags: ['paging'] })).sort()).toEqual(
      [r1, r3].sort(),
    );
    expect(ids(await search({ to: '2026-10-25T00:00:00+08:00' }))).toEqual([r4]);
    const item = (await search({ tags: ['garden'] })).items[0] as unknown as {
      accepted_interpretations: number;
      cards: unknown[];
    };
    expect(item.accepted_interpretations).toBe(1);
    expect(item.cards).toHaveLength(3);
  });

  it('pages three readings with limit 1: newest first, no duplicates, no skips, a tie across a page break', async () => {
    const full = ids(await search({ tags: ['paging'], limit: 10 }));
    expect(full).toHaveLength(3);
    expect(full[2]).toBe(r3); // the older instant last
    expect(new Set(full)).toEqual(new Set([r1, r2, r3]));
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    for (; pages < 6; pages++) {
      const p = await search({ tags: ['paging'], limit: 1, ...(cursor ? { cursor } : {}) });
      expect(p.items.length).toBeLessThanOrEqual(1);
      seen.push(...ids(p));
      if (!p.next_cursor) break;
      cursor = p.next_cursor;
    }
    expect(seen).toEqual(full);
    expect(new Set(seen).size).toBe(3);
    // The last page has no cursor: three pages, not a fourth empty one.
    expect(pages + 1).toBe(3);
    // A page that is exactly full and last carries no cursor either.
    expect((await search({ tags: ['paging'], limit: 3 })).next_cursor).toBeNull();
  });

  it('rejects a cursor it did not issue and an out-of-range limit', async () => {
    expect(failure(await call('search_readings', { cursor: 'garbage' })).error).toBe(
      'INVALID_ARGUMENT',
    );
    for (const limit of [0, 51]) {
      const r = await call('search_readings', { limit });
      expect(r.isError).toBe(true);
      expect(r.text).toContain('Input validation error');
    }
  });
});

describe('open predictions, statistics and astro', () => {
  it('lists predictions of accepted interpretations only', async () => {
    const pending = okJson<{ id: string }>(
      await call('add_interpretation', {
        reading_id: r4,
        body_markdown: withTrailer('Proposal.', {
          predictions: [
            { text: 'PENDING-ONE lands', horizon: { kind: 'relative', relative: '1-2 weeks' } },
          ],
        }),
        author: AUTHOR,
      }),
    );
    const predictionsBefore = await count(srv, 'predictions');
    const open = okJson<{
      items: { prediction: { text: string; status: string }; reading: { id: string } }[];
    }>(await call('list_open_predictions', { until: '2027-06-01T00:00:00Z' }));
    expect(open.items.map((i) => i.prediction.text)).toEqual(['OPEN-ACCEPTED lands']);
    expect(open.items[0]?.prediction.status).toBe('open');
    expect(open.items[0]?.reading.id).toBe(r4);
    expect(
      (await call('list_open_predictions', { until: '2027-06-01T00:00:00Z' })).text,
    ).not.toContain('PENDING-ONE');
    expect(await count(srv, 'predictions')).toBe(predictionsBefore); // the pending trailer made none
    expect(await sql(srv, 'SELECT status FROM interpretations WHERE id = ?', pending.id)).toEqual([
      { status: 'pending' },
    ]);
    // Before the check-in is due nothing is listed.
    const early = okJson<{ items: unknown[] }>(
      await call('list_open_predictions', { until: '2026-11-01T00:00:00Z' }),
    );
    expect(early.items).toEqual([]);
  });

  it('get_statistics counts the readings of its filter, accepted records only', async () => {
    const all = okJson<{ readings: number; placements: number }>(await call('get_statistics'));
    expect(all.readings).toBe(4);
    expect(all.placements).toBe(12);
    expect(
      okJson<{ readings: number }>(await call('get_statistics', { tags: ['garden'] })).readings,
    ).toBe(1);
    expect(
      okJson<{ readings: number }>(
        await call('get_statistics', { to: '2026-10-01T00:00:00+08:00' }),
      ).readings,
    ).toBe(0);
  });

  it('get_astro_context returns lunar, moon and the western sky, and refuses an offset that is not the zone offset', async () => {
    const ok = okJson<{
      providers: string[];
      snapshots: { provider_id: string; text: { text: string } }[];
    }>(
      await call('get_astro_context', {
        datetime: '2026-10-31T17:48:00+08:00',
        tz: 'Asia/Kuala_Lumpur',
      }),
    );
    expect(ok.providers).toEqual(['lunar', 'moon', 'western-astrology']);
    expect(ok.snapshots.map((s) => s.provider_id)).toEqual(['lunar', 'moon', 'western-astrology']);
    expect(ok.snapshots[0]?.text.text).toContain('农历');
    expect(ok.snapshots[2]?.text.text).toContain('天蝎'); // the Sun on 31 October (the locale chain is zh-CN first)
    const bad = await call('get_astro_context', {
      datetime: '2026-10-31T17:48:00+00:00',
      tz: 'Asia/Kuala_Lumpur',
    });
    expect(failure(bad).error).toBe('INVALID_ARGUMENT');
    const unknownZone = await call('get_astro_context', {
      datetime: '2026-10-31T17:48:00+08:00',
      tz: 'Mars/Olympus',
    });
    expect(unknownZone.isError).toBe(true);
  });
});

describe('resources', () => {
  const read = (uri: string) => rpc(srv.app, tok, 'resources/read', { uri });
  type Contents = { contents: { uri: string; mimeType: string; text: string }[] };

  it('lists the four templates', async () => {
    const r = await rpc(srv.app, tok, 'resources/templates/list');
    expect(r.status).toBe(200);
    const templates = result<{
      resourceTemplates: { name: string; uriTemplate: string; mimeType: string }[];
    }>(r).resourceTemplates;
    expect(templates.map((t) => [t.name, t.uriTemplate, t.mimeType])).toEqual(
      RESOURCE_TEMPLATES.map((t) => [t.name, t.uriTemplate, t.mimeType]),
    );
    expect(templates).toHaveLength(4);
  });

  it('reads a reading as Markdown, a pinned deck and a spread', async () => {
    const reading = (await read(`seshatlas://readings/${r1}`)).message?.result as Contents;
    expect(reading.contents[0]?.mimeType).toBe('text/markdown');
    expect(reading.contents[0]?.text).toContain('## Draw');
    const deck = (await read('seshatlas://decks/rws-1909%401.0.0')).message?.result as Contents;
    expect(JSON.parse(deck.contents[0]?.text ?? '{}')).toMatchObject({
      id: 'rws-1909',
      ref: 'rws-1909@1.0.0',
    });
    const spread = (await read('seshatlas://spreads/three-card')).message?.result as Contents;
    expect(spread.contents[0]?.mimeType).toBe('application/json');
    expect(JSON.parse(spread.contents[0]?.text ?? '{}').positions).toHaveLength(3);
    // A resource read is an export like a tool call.
    expect(
      (
        await sql(
          srv,
          "SELECT 1 FROM export_records WHERE reading_id = ? AND destination = ? AND variant = 'full'",
          r1,
          `mcp:${clientId}`,
        )
      ).length,
    ).toBeGreaterThan(0);
  });

  it('answers an error for a URI that is not a Seshatlas resource, and for a missing reading', async () => {
    for (const uri of [
      'seshatlas://nope/x',
      'http://evil.example/x',
      'seshatlas://decks/',
      'file:///etc/passwd',
    ]) {
      const r = await read(uri);
      expect(r.message?.result, uri).toBeUndefined();
      expect(r.message?.error?.code, uri).toBe(-32602);
    }
    const missing = await read('seshatlas://readings/01a1915b-e080-7257-b9b2-4b8f561d0000');
    expect(missing.message?.result).toBeUndefined();
    // The tool failure surfaces as a JSON-RPC internal error with the plain sentence, and nothing else.
    expect(missing.message?.error).toMatchObject({ code: -32602, message: 'Reading not found.' });
  });

  it('serves resources/read in the 2026-07-28 era too', async () => {
    const uri = 'seshatlas://spreads/three-card';
    const r = await modern(srv, tok, 'resources/read', { uri }, { name: uri });
    expect(r.status).toBe(200);
    expect(result<Contents>(r).contents[0]?.uri).toBe(uri);
  });
});

describe('prompts', () => {
  it('lists the installed templates as prompts', async () => {
    const catalog = await owner.ok<{ templates: { id: string }[] }>(owner.get('/api/prompts'));
    const r = await rpc(srv.app, tok, 'prompts/list');
    expect(r.status).toBe(200);
    const names = result<{ prompts: { name: string }[] }>(r).prompts.map((p) => p.name);
    expect(names).toEqual(expect.arrayContaining(['tpl.standard-tarot', 'tpl.concise-tarot']));
    expect([...names].sort()).toEqual([...new Set(catalog.templates.map((t) => t.id))].sort());
  });

  it('prompts/get with a reading_id returns the bundle and records the export', async () => {
    const before = await count(srv, 'export_records', 'destination = ?', `mcp:${clientId}`);
    const r = await rpc(srv.app, tok, 'prompts/get', {
      name: 'tpl.concise-tarot',
      arguments: { reading_id: r1, variant: 'minimal' },
    });
    expect(r.status).toBe(200);
    const msgs = result<{ messages: { role: string; content: { type: string; text: string } }[] }>(
      r,
    ).messages;
    expect(msgs).toHaveLength(1);
    expect(msgs[0]?.role).toBe('user');
    expect(msgs[0]?.content.text).toContain('## Draw');
    expect(await count(srv, 'export_records', 'destination = ?', `mcp:${clientId}`)).toBe(
      before + 1,
    );
    const last = (
      await sql<{ prompt_ref: string; variant: string }>(
        srv,
        'SELECT * FROM export_records ORDER BY rowid DESC LIMIT 1',
      )
    )[0];
    expect(last?.variant).toBe('minimal');
    expect(JSON.parse(last?.prompt_ref ?? '{}').template_id).toBe('tpl.concise-tarot');
  });

  it('answers an error for a missing reading and for an unknown prompt', async () => {
    const missing = await rpc(srv.app, tok, 'prompts/get', {
      name: 'tpl.standard-tarot',
      arguments: { reading_id: '01a1915b-e080-7257-b9b2-4b8f561d0000' },
    });
    expect(missing.message?.result).toBeUndefined();
    expect(missing.message?.error).toMatchObject({ code: -32602, message: 'Reading not found.' });
    const unknown = await rpc(srv.app, tok, 'prompts/get', {
      name: 'tpl.nope',
      arguments: { reading_id: r1 },
    });
    expect(unknown.message?.result).toBeUndefined();
    expect(unknown.message?.error?.code).toBeLessThan(0);
    const noArg = await rpc(srv.app, tok, 'prompts/get', {
      name: 'tpl.standard-tarot',
      arguments: {},
    });
    expect(noArg.message?.result).toBeUndefined();
    expect(noArg.message?.error?.code).toBe(-32602);
  });
});

describe('HTTP methods', () => {
  it('GET and DELETE on /mcp are 405 with a valid token (no SSE stream, no session to close)', async () => {
    for (const method of ['GET', 'DELETE']) {
      const res = await srv.app.request('/mcp', {
        method,
        headers: { host: 'localhost', accept: 'text/event-stream', authorization: `Bearer ${tok}` },
      });
      expect(res.status, method).toBe(405);
      expect(res.headers.get('allow'), method).toBe('POST');
      expect(((await res.json()) as { error: { code: number } }).error.code).toBe(-32000);
    }
  });
});
