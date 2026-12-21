// sqlite-only: raw SQLite handle (sqliteClient)
// M5 methods on the server (ADR-0039): the method catalog, reading writes checked by the adapters, facts in the
// reading view and in bundles, search, mirror and stats for Lenormand, runes, playing cards and the I Ching.
// Nothing draws or casts: every test types in what was laid or cast (P1, P2).
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type {
  BundleRender,
  EntityView,
  ExportResult,
  ReadingDetail,
  StatsResult,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { addPending, tokenFor } from '../mcp/fixtures-b.js';
import { exportMirror } from '../mirror/export.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const LENORMAND = { method: 'lenormand', deck_ref: 'petit-lenormand-36@1.0.0' } as const;
const lenormand = (n: number) => `petit-lenormand-36/${String(n).padStart(2, '0')}`;
/** Cards 1..count laid row by row on a grid `cols` wide; `significator` marks a laid card (no position). */
const lay = (cols: number, count: number, significator?: number) => [
  ...Array.from({ length: count }, (_, i) => ({
    role: 'position',
    position_key: `r${Math.floor(i / cols) + 1}c${(i % cols) + 1}`,
    card_ref: lenormand(i + 1),
    sequence: i + 1,
  })),
  ...(significator
    ? [{ role: 'significator', card_ref: lenormand(significator), sequence: count + 1 }]
    : []),
];
const rune = (key: string, position: string, rotation: number, sequence: number) => ({
  role: 'position',
  position_key: position,
  card_ref: `elder-futhark/${key}`,
  rotation_deg: rotation,
  sequence,
});
const playing = (key: string, position: string, sequence: number) => ({
  role: 'position',
  position_key: position,
  card_ref: `playing-cards-52/${key}`,
  sequence,
});
const cast = (lines: unknown[], extra: Record<string, unknown> = {}) => ({
  technique: 'three-coin',
  lines,
  ...extra,
});
const iching = (castValue: unknown, over: Record<string, unknown> = {}) =>
  threeCard({
    method: 'iching',
    deck_ref: null,
    spread_ref: 'iching-cast@1.0.0',
    placements: [],
    tags: [],
    question: 'Should I wait?',
    cast: castValue,
    ...over,
  });
const body = (over: Record<string, unknown>) => threeCard({ tags: [], ...over });

const make = (over: Record<string, unknown>) =>
  c.ok<ReadingDetail>(c.post('/api/readings', over.method === 'iching' ? over : body(over)), 201);
const refused = async (payload: unknown, path = '/api/readings') => {
  const res = await c.post(path, payload);
  const problem = (await res.json()) as {
    code: string;
    errors?: { code: string; pointer: string; detail: string }[];
  };
  expect([res.status, problem.code]).toEqual([422, 'READING_INVALID']);
  return (problem.errors ?? []).map((e) => `${e.code}@${e.pointer}`);
};
const bundle = (id: string, extra: Record<string, unknown> = {}) =>
  c.ok<BundleRender>(c.post(`/api/readings/${id}/bundle-preview`, extra));
/** The "## Method facts" body of a bundle. */
const methodFacts = (md: string) => {
  const start = md.indexOf('## Method facts\n');
  expect(start).toBeGreaterThan(-1);
  const end = md.indexOf('\n## ', start + 4);
  return md.slice(start, end);
};
const found = async (q: string) =>
  (
    await c.ok<{
      items: { id: string; cast: unknown; snippet: { field: string; text: string } | null }[];
    }>(c.get(`/api/readings?q=${encodeURIComponent(q)}`))
  ).items;

describe('method packs', () => {
  it('lists the installed method packs and serves the data tables with an ETag', async () => {
    const list = await c.ok<{ items: Record<string, unknown>[] }>(c.get('/api/methods'));
    expect(list.items.find((m) => m.id === 'western-astrology')).toMatchObject({
      adapter: 'western-astrology',
      input_kind: 'chart',
      source: 'builtin',
    });
    expect(list.items.filter((m) => m.adapter === 'iching')).toEqual([
      {
        id: 'iching',
        name: 'I Ching',
        version: '1.0.0',
        ref: 'iching@1.0.0',
        adapter: 'iching',
        input_kind: 'cast',
        source: 'builtin',
        description: expect.stringContaining('Hexagram'),
        license_spdx: 'CC0-1.0',
        publisher: 'builtin',
        locales: ['en', 'zh', 'zh-CN'],
        active: true,
        default: true,
      },
    ]);
    const res = await c.get('/api/methods/iching/data');
    expect(res.status).toBe(200);
    const etag = res.headers.get('etag') ?? '';
    expect(etag).toMatch(/^"iching@1\.0\.0:sha256:[0-9a-f]{64}"$/);
    expect(res.headers.get('cache-control')).toBe('private, max-age=300');
    const data = (await res.json()) as {
      ref: string;
      adapter: string;
      data: { hexagrams: { number: number; lines: number[] }[]; trigrams: { key: string }[] };
    };
    expect([data.ref, data.adapter]).toEqual(['iching@1.0.0', 'iching']);
    expect(data.data.hexagrams).toHaveLength(64);
    expect(data.data.trigrams.map((t) => t.key).sort()).toEqual(
      ['dui', 'gen', 'kan', 'kun', 'li', 'qian', 'xun', 'zhen'].sort(),
    );
    expect(data.data.hexagrams.find((h) => h.number === 1)?.lines).toEqual([1, 1, 1, 1, 1, 1]);
    // Revalidation: same tag -> 304 without a body; a pinned ref is the same pack.
    const again = await c.get('/api/methods/iching/data', { headers: { 'if-none-match': etag } });
    expect([again.status, await again.text()]).toEqual([304, '']);
    expect((await c.get('/api/methods/iching@1.0.0/data')).status).toBe(200);
  });

  it('answers 404 for an unknown method and 401 without a session', async () => {
    expect((await c.get('/api/methods/no-such-method/data')).status).toBe(404);
    expect((await s.newClient().get('/api/methods')).status).toBe(401);
    expect((await s.newClient().get('/api/methods/iching/data')).status).toBe(401);
  });
});

describe('I Ching', () => {
  const lines = [7, 8, 9, 6, 7, 8]; // 63, lines 3 and 4 change, relating 17, nuclear 64
  let id: string;
  let detail: ReadingDetail;

  it('creates a cast reading and returns the cast, its facts and no warnings', async () => {
    detail = await make(iching(cast(lines, { note: 'zorbnote' })));
    id = detail.reading.id;
    expect(detail.reading.cast).toEqual({ technique: 'three-coin', lines, note: 'zorbnote' });
    expect(detail.reading.method).toBe('iching');
    expect(detail.warnings).toEqual([]);
    expect(detail.facts).toMatchObject({
      adapter: 'iching',
      lines,
      changing: [3, 4],
      primary: { number: 63, lines: [1, 0, 1, 0, 1, 0] },
      relating: { number: 17 },
      nuclear: { number: 64 },
      changing_texts: [
        { line: 3, text: expect.stringContaining('高宗') },
        { line: 4, text: expect.stringContaining('繻有衣袽') },
      ],
    });
    // The view of a stored reading is the same.
    expect((await c.ok<ReadingDetail>(c.get(`/api/readings/${id}`))).facts).toEqual(detail.facts);
    // The note is the person's text: facts never carry it.
    expect(JSON.stringify(detail.facts)).not.toContain('zorbnote');
  });

  it('puts the cast into the bundle as a golden "Method facts" section', async () => {
    const b = await bundle(id);
    expect(methodFacts(b.markdown)).toBe(
      [
        '## Method facts',
        '',
        '- Cast (three-coin), lines from bottom to top: 7 8 9 6 7 8 (6 and 9 are changing).',
        '- Primary hexagram: 63 Already across; completed; lower trigram ☲ Fire, upper trigram ☵ Water.',
        '- Changing lines: 3 (3rd), 4 (4th).',
        '- Relating hexagram: 17 Following; lower trigram ☳ Thunder, upper trigram ☱ Lake.',
        '- Nuclear hexagram: 64 Not yet across; unfinished; lower trigram ☵ Water, upper trigram ☲ Fire.',
        '- Changing line texts: 3: 九三：高宗伐鬼方，三年克之，小人勿用。 4: 六四：繻有衣袽，終日戒。',
        '',
        'Derived from the recorded cast; facts only, no interpretation.',
        '',
      ].join('\n'),
    );
    expect(b.markdown).not.toContain('zorbnote');
    expect(JSON.stringify(b.json)).not.toContain('zorbnote');
    expect(b.json).toMatchObject({ facts: { adapter: 'iching', changing: [3, 4] } });
    // The export record path renders the same section.
    const out = await c.ok<ExportResult>(
      c.post(`/api/readings/${id}/exports`, {
        destination: 'clipboard',
        format: 'markdown',
        redaction_profile: 'none',
      }),
      201,
    );
    expect(out.content).toContain('- Primary hexagram: 63 Already across; completed;');
  });

  it('finds the reading by hexagram number, name and changing line, and follows a cast edit', async () => {
    const other = (await make(iching(cast([7, 7, 7, 7, 7, 7])))).reading.id; // hexagram 1, nothing changes
    expect((await found('hexagram 63')).map((r) => r.id)).toEqual([id]);
    expect((await found('既济')).map((r) => r.id)).toEqual([id]);
    expect((await found('既济'))[0]?.cast).toEqual({
      technique: 'three-coin',
      lines,
      note: 'zorbnote',
    }); // list rows carry the cast
    expect((await found('Following')).map((r) => r.id)).toEqual([id]); // the relating hexagram
    expect((await found('Not yet across')).map((r) => r.id)).toEqual([id]); // the nuclear hexagram, 64
    expect((await found('hexagram 64')).map((r) => r.id)).toEqual([id]);
    expect((await found('乾')).map((r) => r.id)).toEqual([other]);
    const hit = (await found('Already across'))[0];
    expect(hit?.snippet?.field).toBe('card');
    expect(hit?.snippet?.text).toContain('Already across');
    expect((await found('zorbnote')).map((r) => r.id)).toEqual([]); // the note is not indexed

    const patched = await c.ok<ReadingDetail>(
      c.patch(`/api/readings/${id}`, {
        expected_revision: 1,
        cast: cast([8, 8, 8, 8, 8, 8]),
        reason: 'mistyped',
      }),
    );
    expect(patched.reading.revision).toBe(2);
    expect(patched.facts).toMatchObject({ primary: { number: 2 }, changing: [] });
    expect((await found('hexagram 63')).map((r) => r.id)).toEqual([]);
    expect((await found('hexagram 2')).map((r) => r.id)).toEqual([id]);
    const revisions = await c.ok<{ revision: number; snapshot: { cast: unknown } }[]>(
      c.get(`/api/readings/${id}/revisions`),
    );
    expect(revisions.map((r) => r.revision)).toEqual([1, 2]);
    expect(revisions[0]?.snapshot.cast).toEqual({
      technique: 'three-coin',
      lines,
      note: 'zorbnote',
    });
  });

  it('accepts a cast without a spread and refuses bad casts with pointers and safe messages', async () => {
    await make(iching(cast([6, 6, 6, 6, 6, 6]), { spread_ref: null })); // 2 -> 1, every line changes
    expect(await refused(iching(cast([7, 8, 5, 6, 7, 8])))).toEqual([
      'CAST_LINE_VALUE@/body/cast/lines/2',
    ]);
    expect(await refused(iching(cast([7, 8])))).toEqual(['CAST_LINES@/body/cast/lines']);
    expect(await refused(iching(cast(['9', 7, 7, 7, 7, 7])))).toEqual([
      'CAST_LINE_VALUE@/body/cast/lines/0',
    ]);
    expect(await refused(iching(null))).toEqual(['CAST_REQUIRED@/body/cast']);
    expect(await refused(iching({ technique: 'tarot-ish', lines }))).toEqual([
      'CAST_TECHNIQUE@/body/cast/technique',
    ]);
    expect(await refused(iching(cast(lines, { extra: 1 })))).toEqual([
      'CAST_FIELD_UNKNOWN@/body/cast',
    ]);
    // An I Ching reading has no cards and no deck; a card method has no cast.
    expect(
      await refused(
        iching(cast(lines), { placements: body({}).placements, deck_ref: 'rws-1909@1.0.0' }),
      ),
    ).toEqual(expect.arrayContaining(['PLACEMENTS_NOT_ALLOWED@/body/placements']));
    expect(await refused(body({ cast: cast(lines) }))).toEqual(['CAST_NOT_ALLOWED@/body/cast']);
    // No refusal repeats what the person typed.
    const res = await c.post(
      '/api/readings',
      iching(cast([7, 8, 5, 6, 7, 8], { note: 'privatewords' }), { question: 'privatequestion?' }),
    );
    expect(await res.text()).not.toMatch(/privatewords|privatequestion/);
  });

  it('refuses a bad cast on PATCH without changing the reading', async () => {
    const res = await c.patch(`/api/readings/${id}`, {
      expected_revision: 2,
      cast: cast([1, 2, 3, 4, 5, 6]),
    });
    expect([res.status, ((await res.json()) as { code: string }).code]).toEqual([
      422,
      'READING_INVALID',
    ]);
    expect((await c.ok<ReadingDetail>(c.get(`/api/readings/${id}`))).reading.revision).toBe(2);
  });
});

describe('Lenormand', () => {
  it('creates a 3x3 box with a marked significator and bundles the grid facts (golden)', async () => {
    const d = await make({
      ...LENORMAND,
      spread_ref: 'lenormand-box-9@1.0.0',
      placements: lay(3, 9, 5),
    });
    expect(d.warnings).toEqual([]);
    expect(d.placements.find((p) => p.role === 'significator')).toMatchObject({
      card_ref: lenormand(5),
      position_key: null,
      position: null,
    });
    expect(d.facts).toMatchObject({
      adapter: 'lenormand',
      significator: { position: 'r2c2' },
    });
    const b = await bundle(d.reading.id);
    expect(methodFacts(b.markdown)).toBe(
      [
        '## Method facts',
        '',
        '- Layout: 3×3 grid; 9 cards.',
        '- Significator: Tree [r2c2].',
        '- Side by side (left – right): Rider [r1c1] – Clover [r1c2]; Clover [r1c2] – Ship [r1c3]; House [r2c1] – Tree [r2c2]; Tree [r2c2] – Clouds [r2c3]; Snake [r3c1] – Coffin [r3c2]; Coffin [r3c2] – Bouquet [r3c3].',
        '- Above and below: Rider [r1c1] above House [r2c1]; Clover [r1c2] above Tree [r2c2]; Ship [r1c3] above Clouds [r2c3]; House [r2c1] above Snake [r3c1]; Tree [r2c2] above Coffin [r3c2]; Clouds [r2c3] above Bouquet [r3c3].',
        '- Diagonal neighbours: Rider [r1c1] – Tree [r2c2]; Clover [r1c2] – House [r2c1]; Clover [r1c2] – Clouds [r2c3]; Ship [r1c3] – Tree [r2c2]; House [r2c1] – Coffin [r3c2]; Tree [r2c2] – Snake [r3c1]; Tree [r2c2] – Bouquet [r3c3]; Clouds [r2c3] – Coffin [r3c2].',
        "- Knight's move (L-shape): Rider [r1c1] – Clouds [r2c3]; Rider [r1c1] – Coffin [r3c2]; Clover [r1c2] – Snake [r3c1]; Clover [r1c2] – Bouquet [r3c3]; Ship [r1c3] – House [r2c1]; Ship [r1c3] – Coffin [r3c2]; House [r2c1] – Bouquet [r3c3]; Clouds [r2c3] – Snake [r3c1].",
        '- Mirrored around the significator Tree [r2c2]: Rider [r1c1] ↔ Bouquet [r3c3]; Clover [r1c2] ↔ Coffin [r3c2]; Ship [r1c3] ↔ Snake [r3c1]; House [r2c1] ↔ Clouds [r2c3].',
        '- Distance from the significator (Chebyshev / Manhattan): Rider [r1c1] 1/2; Clover [r1c2] 1/1; Ship [r1c3] 1/2; House [r2c1] 1/1; Clouds [r2c3] 1/1; Snake [r3c1] 1/2; Coffin [r3c2] 1/1; Bouquet [r3c3] 1/2.',
        '',
        'Derived from the recorded draw; facts only, no interpretation.',
        '',
      ].join('\n'),
    );
    expect(b.json).toMatchObject({ facts: { adapter: 'lenormand' } });
  });

  it('creates a full 36-card Grand Tableau on the real spread; houses follow the card numbers', async () => {
    const d = await make({
      ...LENORMAND,
      spread_ref: 'grand-tableau-9x4@1.0.0',
      placements: lay(9, 36, 28),
    });
    expect(d.placements).toHaveLength(37);
    const text = methodFacts((await bundle(d.reading.id)).markdown);
    expect(text).toContain('- Layout: 9×4 grid; 36 cards.');
    expect(text).toContain('- Significator: Man [r4c1].');
    expect(text).toContain(
      "- Knight's move (L-shape): 74 in all; with the significator: Whip [r2c2] – Man [r4c1]; Mountain [r3c3] – Man [r4c1].",
    );
    expect(text).toContain('28: Man [r4c1]; 29: Woman [r4c2];');
    expect(text).toContain('Cross [r4c9]');
    expect(text.length).toBeLessThan(6000); // about 1,000 tokens (ADR-0037), not a page per pair
  });

  it('refuses a second card at a taken position, accepts a repeated card with a warning', async () => {
    expect(
      await refused(
        body({
          ...LENORMAND,
          spread_ref: 'lenormand-box-9@1.0.0',
          placements: [
            ...lay(3, 9),
            { role: 'position', position_key: 'r1c1', card_ref: lenormand(20), sequence: 11 },
          ],
        }),
      ),
    ).toEqual(['POSITION_TAKEN@/body/placements/9/position_key']);
    // Unknown position, and a card that is not in the deck.
    expect(
      await refused(
        body({
          ...LENORMAND,
          spread_ref: 'lenormand-box-9@1.0.0',
          placements: [
            { role: 'position', position_key: 'r9c9', card_ref: lenormand(1), sequence: 1 },
            {
              role: 'position',
              position_key: 'r1c1',
              card_ref: 'petit-lenormand-36/99',
              sequence: 2,
            },
          ],
        }),
      ),
    ).toEqual([
      'POSITION_UNKNOWN@/body/placements/0/position_key',
      'CARD_UNKNOWN@/body/placements/1/card_ref',
    ]);
    // The same card at two positions is the person's record, so it is kept and flagged.
    const twice = await make({
      ...LENORMAND,
      spread_ref: 'lenormand-box-9@1.0.0',
      placements: [...lay(3, 8), { ...lay(3, 9)[8], card_ref: lenormand(1), sequence: 9 }],
    });
    expect(twice.warnings).toEqual([
      expect.objectContaining({ code: 'CARD_DUPLICATE', pointer: '/placements/8/card_ref' }),
    ]);
  });

  it('refuses an extra card on a spread that forbids extras, but not the significator mark', async () => {
    const extra = {
      role: 'extra',
      card_ref: lenormand(30),
      sequence: 10,
    };
    expect(
      await refused(
        body({
          ...LENORMAND,
          spread_ref: 'lenormand-box-9@1.0.0',
          placements: [...lay(3, 9), extra],
        }),
      ),
    ).toEqual(['EXTRA_NOT_ALLOWED@/body/placements/9/role']);
  });

  it('keeps the Lenormand statistics working with the new deck', async () => {
    const { lenormand } = await c.ok<StatsResult>(c.get('/api/stats?method=lenormand'));
    expect(lenormand.grid_readings).toBeGreaterThanOrEqual(3);
    expect(lenormand.adjacent_pairs).toContainEqual({
      a: 'lenormand:01',
      b: 'lenormand:02',
      count: expect.any(Number),
    });
    // The Grand Tableau puts the Man (28) in his own house.
    expect(lenormand.houses).toContainEqual({ key: 'lenormand:28', house: 28, count: 1 });
  });
});

describe('runes and playing cards', () => {
  it('refuses a rune that cannot be reversed to be reversed, with a pointer', async () => {
    // Gebo is `reversible: false`; Fehu is reversible (Merkstave).
    expect(
      await refused(
        body({
          method: 'runes',
          deck_ref: 'elder-futhark@1.0.0',
          placements: [rune('fehu', 'p1', 180, 1), rune('gebo', 'p2', 180, 2)],
        }),
      ),
    ).toEqual(['ROTATION_INVALID@/body/placements/1/rotation_deg']);
  });

  it('creates a rune spread and bundles the aett and reversal facts', async () => {
    const d = await make({
      method: 'runes',
      deck_ref: 'elder-futhark@1.0.0',
      placements: [
        rune('fehu', 'p1', 180, 1),
        rune('gebo', 'p2', 0, 2),
        rune('othala', 'p3', 0, 3),
      ],
    });
    expect(d.placements[0]).toMatchObject({
      orientation_key: 'reversed',
      orientation_label: 'Merkstave',
    });
    expect(d.facts).toMatchObject({ adapter: 'runes' });
    expect(methodFacts((await bundle(d.reading.id)).markdown)).toBe(
      [
        '## Method facts',
        '',
        'Runes: 3. Aetts: freyr 2, tyr 1. Reversed: 1 of 2. Cannot be reversed: 1 of 3. Derived from the recorded draw; facts only, no interpretation.',
        '',
      ].join('\n'),
    );
  });

  it('creates a three-card playing-card reading and bundles suit facts', async () => {
    const d = await make({
      method: 'playing-cards',
      deck_ref: 'playing-cards-52@1.0.0',
      placements: [
        playing('hearts-a', 'p1', 1),
        playing('spades-k', 'p2', 2),
        playing('hearts-9', 'p3', 3),
      ],
    });
    expect(d.facts).toMatchObject({ adapter: 'playing-cards' });
    expect(methodFacts((await bundle(d.reading.id)).markdown)).toBe(
      [
        '## Method facts',
        '',
        'Suits: hearts 2, spades 1; 3 cards. Colours: red 2, black 1. Courts: 1. Derived from the recorded draw; facts only, no interpretation.',
        '',
      ].join('\n'),
    );
    // A rune deck does not fit a playing-card reading.
    expect(
      await refused(
        body({
          method: 'playing-cards',
          deck_ref: 'elder-futhark@1.0.0',
          placements: [rune('fehu', 'p1', 0, 1)],
        }),
      ),
    ).toContain('METHOD_MISMATCH@/body/method');
  });
});

describe('privacy and P10', () => {
  let person: EntityView;

  beforeAll(async () => {
    person = await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name: 'Mira Okafor', aliases: ['Mira'] }),
      201,
    );
  });

  it('redacts @Name under pseudonymize while the method section is present', async () => {
    const cases = [
      iching(cast([7, 8, 9, 6, 7, 8]), { question: 'Should @Mira Okafor wait for Mira?' }),
      body({
        ...LENORMAND,
        spread_ref: 'lenormand-box-9@1.0.0',
        placements: lay(3, 9, 5),
        question: 'Does @Mira Okafor stay? Mira asked.',
      }),
    ];
    for (const payload of cases) {
      const d = await c.ok<ReadingDetail>(c.post('/api/readings', payload), 201);
      expect(d.reading.mentions).toEqual([person.id]);
      const out = await c.ok<ExportResult>(
        c.post(`/api/readings/${d.reading.id}/exports`, {
          destination: 'clipboard',
          format: 'markdown',
          redaction_profile: 'pseudonymize',
        }),
        201,
      );
      expect(out.content).toContain('## Method facts');
      expect(out.content).not.toMatch(/Okafor|Mira/);
      expect(out.content).toContain(person.pseudonym);
    }
  });

  it('never lets a pending interpretation into facts, bundles, search or the view', async () => {
    const mark = 'quuxpendingmark';
    const { token } = await tokenFor(s, { scopes: ['readings:read', 'interpretations:write'] });
    const id = (await make(iching(cast([9, 9, 9, 9, 9, 9])))).reading.id; // 1 -> 2
    const pending = await addPending(s, token, id, `The ${mark} line speaks of waiting.`);
    expect(pending.reply?.status).toBe('pending');
    const view = await c.ok<ReadingDetail>(c.get(`/api/readings/${id}`));
    expect(view.interpretations).toEqual([]);
    expect(JSON.stringify(view)).not.toContain(mark);
    expect(view.facts).toMatchObject({ primary: { number: 1 }, relating: { number: 2 } });
    const full = await bundle(id);
    expect(full.markdown).not.toContain(mark);
    expect(JSON.stringify(full.json)).not.toContain(mark);
    expect(
      (await bundle(id, { variant: 'continue', question: 'And now?' })).markdown,
    ).not.toContain(mark);
    expect(await found(mark)).toEqual([]);
    // A reading of another method is just as closed.
    const len = (
      await make({ ...LENORMAND, spread_ref: 'lenormand-box-9@1.0.0', placements: lay(3, 9) })
    ).reading.id;
    await addPending(s, token, len, `The ${mark} house is quiet.`);
    expect(JSON.stringify(await c.ok(c.get(`/api/readings/${len}`)))).not.toContain(mark);
    expect((await bundle(len)).markdown).not.toContain(mark);
  });
});

describe('mirror', () => {
  it('round-trips the cast through the plain-file mirror', async () => {
    const original = (await make(iching(cast([6, 7, 8, 9, 7, 7], { note: 'mirror note' }))))
      .reading;
    const dir = await mkdtemp(join(tmpdir(), 'seshatlas-m5-mirror-'));
    const t = await testServer();
    try {
      await exportMirror(s.ctx, dir);
      const result = await importMirror(t.ctx, dir);
      expect(result.readings).toBeGreaterThan(0);
      const row = sqliteClient(t.ctx.db)
        .prepare('SELECT method, "cast", deck_ref FROM readings WHERE id = ?')
        .get(original.id) as { method: string; cast: string; deck_ref: string | null };
      expect(row.method).toBe('iching');
      expect(row.deck_ref).toBeNull();
      expect(JSON.parse(row.cast)).toEqual(original.cast);
    } finally {
      await t.close();
      await rm(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
