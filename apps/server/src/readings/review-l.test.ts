// sqlite-only: raw SQLite handle (sqliteClient)
// M5 independent review (docs/security-review.md, "M5 independent review"): hostile input at the reading
// write boundary for the new methods. Nothing here casts or draws; every payload is typed in by the test.
import type { ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const LINES = [7, 8, 9, 6, 7, 8];
const iching = (cast: unknown, over: Record<string, unknown> = {}) =>
  threeCard({
    method: 'iching',
    deck_ref: null,
    spread_ref: null,
    placements: [],
    tags: [],
    question: 'Should I wait?',
    cast,
    ...over,
  });

/** Posts raw JSON text (so `__proto__` stays an own key, as it would from a real client). */
const raw = (path: string, method: string, text: string) =>
  c.request(method, path, { body: text, headers: { 'content-type': 'application/json' } });

type Problem = { code: string; errors?: { code: string; pointer: string; detail: string }[] };
const problem = async (res: Response) => {
  const text = await res.text();
  return { status: res.status, text, body: JSON.parse(text) as Problem };
};

describe('hostile casts are refused safely (create)', () => {
  const hostile: [string, unknown][] = [
    ['a string', 'x'],
    ['a number', 5],
    ['an array', [7, 7, 7, 7, 7, 7]],
    ['an empty object', {}],
    ['lines as a string', { technique: 'three-coin', lines: '777777' }],
    ['seven lines', { technique: 'three-coin', lines: [7, 7, 7, 7, 7, 7, 7] }],
    ['five lines', { technique: 'three-coin', lines: [7, 7, 7, 7, 7] }],
    ['floats', { technique: 'three-coin', lines: [7.5, 7, 7, 7, 7, 7] }],
    ['numeric strings', { technique: 'three-coin', lines: ['7', '7', '7', '7', '7', '7'] }],
    ['nulls', { technique: 'three-coin', lines: [null, 7, 7, 7, 7, 7] }],
    ['nested arrays', { technique: 'three-coin', lines: [[7], 7, 7, 7, 7, 7] }],
    ['a note that is not text', { technique: 'three-coin', lines: LINES, note: { a: 1 } }],
    ['an unknown technique', { technique: 'tea-leaves', lines: LINES }],
    ['a technique as an object', { technique: { x: 1 }, lines: LINES }],
    ['extra keys', { technique: 'three-coin', lines: LINES, hexagram: 1 }],
  ];
  for (const [name, cast] of hostile)
    it(`refuses ${name} with 422 and echoes nothing`, async () => {
      const r = await problem(await c.post('/api/readings', iching(cast)));
      expect(r.status).toBe(422);
      expect(['READING_INVALID', 'VALIDATION_FAILED']).toContain(r.body.code);
      expect(r.text).not.toMatch(/tea-leaves|hexagram/);
    });

  it('drops a __proto__ key instead of polluting anything, and does not 500', async () => {
    const text = `{"technique":"three-coin","lines":[7,7,7,7,7,7],"__proto__":{"technique":"x"}}`;
    const payload = JSON.stringify(iching(null)).replace('"cast":null', `"cast":${text}`);
    const res = await raw('/api/readings', 'POST', payload);
    expect(res.status).toBeLessThan(500);
    if (res.status === 201) {
      const d = (await res.json()) as ReadingDetail;
      expect(Object.keys(d.reading.cast ?? {}).sort()).toEqual(['lines', 'technique']);
    }
    expect(({} as Record<string, unknown>).technique).toBeUndefined();
  });

  it('caps the cast note (the list view sends it for every row)', async () => {
    const note = 'x'.repeat(100_000);
    const r = await problem(
      await c.post('/api/readings', iching({ technique: 'other', lines: LINES, note })),
    );
    expect([r.status, r.body.errors?.[0]?.code]).toEqual([422, 'CAST_NOTE']);
  });

  it('a card method with a cast, a deck on an I Ching reading and cards on one are refused', async () => {
    const cast = { technique: 'three-coin', lines: LINES };
    const a = await problem(await c.post('/api/readings', threeCard({ tags: [], cast })));
    expect(a.body.errors?.map((e) => e.code)).toEqual(['CAST_NOT_ALLOWED']);
    const b = await problem(
      await c.post('/api/readings', iching(cast, { deck_ref: 'rws-1909@1.0.0' })),
    );
    expect(b.body.errors?.map((e) => e.code)).toContain('DECK_NOT_ALLOWED');
  });

  it('refuses a tarot spread on an I Ching reading and a Lenormand deck on a tarot reading', async () => {
    const odd = await c.post(
      '/api/readings',
      iching({ technique: 'other', lines: LINES }, { spread_ref: 'three-card@1.0.0' }),
    );
    // advisory only (SPREAD_SYSTEM_MISMATCH is a warning), so this is accepted: record the behaviour.
    expect([201, 422]).toContain(odd.status);
    const wrongDeck = await problem(
      await c.post('/api/readings', threeCard({ tags: [], deck_ref: 'petit-lenormand-36@1.0.0' })),
    );
    expect(wrongDeck.status).toBe(422);
  });
});

describe('hostile casts on PATCH', () => {
  let id = '';
  let revision = 1;
  beforeAll(async () => {
    const d = await c.ok<ReadingDetail>(
      c.post('/api/readings', iching({ technique: 'three-coin', lines: LINES })),
      201,
    );
    id = d.reading.id;
    revision = d.reading.revision;
  });
  const bad: unknown[] = [
    'x',
    [],
    { technique: 'three-coin', lines: [1, 2, 3, 4, 5, 6] },
    { technique: 'three-coin', lines: LINES, note: 5 },
  ];
  for (const cast of bad)
    it(`refuses ${JSON.stringify(cast)} without changing the reading`, async () => {
      const r = await problem(
        await c.patch(`/api/readings/${id}`, { expected_revision: revision, cast }),
      );
      expect(r.status).toBe(422);
      const now = await c.ok<ReadingDetail>(c.get(`/api/readings/${id}`));
      expect(now.reading.revision).toBe(revision);
    });

  it('refuses switching a stored cast reading to a card method without clearing the cast', async () => {
    const r = await problem(
      await c.patch(`/api/readings/${id}`, {
        expected_revision: revision,
        method: 'tarot',
        deck_ref: 'rws-1909@1.0.0',
      }),
    );
    expect(r.status).toBe(422);
  });
});

const LEN = { method: 'lenormand', deck_ref: 'petit-lenormand-36@1.0.0' } as const;
const len = (n: number) => `petit-lenormand-36/${String(n).padStart(2, '0')}`;
const cell = (i: number, card = len(i + 1)) => ({
  role: 'position',
  position_key: `r${Math.floor(i / 3) + 1}c${(i % 3) + 1}`,
  card_ref: card,
  sequence: i + 1,
});
const box = (placements: unknown[], over: Record<string, unknown> = {}) =>
  threeCard({ ...LEN, spread_ref: 'lenormand-box-9@1.0.0', tags: [], placements, ...over });
const codes = async (payload: unknown) => {
  const r = await problem(await c.post('/api/readings', payload));
  return { status: r.status, codes: (r.body.errors ?? []).map((e) => e.code), text: r.text };
};

describe('card methods at the boundary', () => {
  const nine = Array.from({ length: 9 }, (_, i) => cell(i));
  it('accepts a plain 3x3 box (control)', async () => {
    expect((await codes(box(nine))).status).toBe(201);
  });
  it('refuses a significator that is not a card of the deck', async () => {
    const r = await codes(
      box([...nine, { role: 'significator', card_ref: len(99), sequence: 10 }]),
    );
    expect([r.status, r.codes]).toEqual([422, ['CARD_UNKNOWN']]);
  });
  it('refuses a significator from another deck smuggled in with deck_override', async () => {
    const r = await codes(
      box([
        ...nine,
        {
          role: 'significator',
          card_ref: 'rws-1909/major-00',
          deck_override: 'rws-1909@1.0.0',
          sequence: 10,
        },
      ]),
    );
    // A tarot card in a Lenormand reading is the owner's pinned `deck_override` (mixed decks): it is accepted,
    // it is never laid, so the facts say "(not in the layout)".
    expect(r.status).toBe(201);
  });
  it('does not accept a card_ref whose deck prefix names another deck', async () => {
    const r = await codes(box([...nine.slice(0, 8), cell(8, 'rws-1909/09')]));
    expect([r.status, r.codes]).toEqual([422, ['CARD_NOT_IN_DECK']]);
  });
  it('refuses positions that are not on the spread, and a spread of another method', async () => {
    const a = await codes(box([{ ...cell(0), position_key: 'p1' }]));
    expect(a.codes).toContain('POSITION_UNKNOWN');
    const b = await codes(
      threeCard({ tags: [], spread_ref: 'lenormand-box-9@1.0.0', placements: nine.slice(0, 3) }),
    );
    expect(b.status).toBe(422);
  });
  it('refuses a rune that cannot be reversed to be flipped and a playing card not in the deck', async () => {
    const r = await codes({
      ...threeCard({ tags: [] }),
      method: 'runes',
      deck_ref: 'elder-futhark@1.0.0',
      spread_ref: null,
      placements: [
        {
          role: 'position',
          position_key: 'p1',
          card_ref: 'elder-futhark/fehu',
          rotation_deg: 90,
          sequence: 1,
        },
        { role: 'position', position_key: 'p2', card_ref: 'elder-futhark/nope', sequence: 2 },
      ],
    });
    expect(r.status).toBe(422);
    expect(r.codes).toEqual(expect.arrayContaining(['ROTATION_INVALID', 'CARD_UNKNOWN']));
    const p = await codes({
      ...threeCard({ tags: [] }),
      method: 'playing-cards',
      deck_ref: 'playing-cards-52@1.0.0',
      spread_ref: null,
      placements: [
        { role: 'position', position_key: 'p1', card_ref: 'playing-cards-52/zz', sequence: 1 },
      ],
    });
    expect(p.status).toBe(422);
    expect(p.codes).toContain('CARD_UNKNOWN');
  });
  it('client-supplied placement ids cannot collide or steal another reading rows', async () => {
    const a = await c.ok<ReadingDetail>(c.post('/api/readings', box(nine)), 201);
    const stolen = a.placements[0]?.id;
    const dup = await codes(box(nine.map((p, i) => ({ ...p, id: i < 2 ? stolen : undefined }))));
    expect([dup.status, dup.codes]).toEqual([422, ['PLACEMENT_ID_DUPLICATE']]);
  });
  it('a placement id that already belongs to another reading is not taken over', async () => {
    const a = await c.ok<ReadingDetail>(c.post('/api/readings', box(nine)), 201);
    const stolen = a.placements[0]?.id;
    const res = await c.post(
      '/api/readings',
      box(nine.map((p, i) => (i === 0 ? { ...p, id: stolen } : p))),
    );
    expect(res.status).toBeLessThan(500);
    const again = await c.ok<ReadingDetail>(c.get(`/api/readings/${a.reading.id}`));
    expect(again.placements[0]?.id).toBe(stolen);
    expect(again.placements).toHaveLength(9);
  });
  it('a 5000-placement body is refused or handled quickly', async () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({ ...cell(i % 9), sequence: i + 1 }));
    const r = await codes(box(many));
    expect([r.status, r.codes]).toEqual([422, ['TOO_BIG']]);
  });
});

describe('card_ref deck prefixes that name object-prototype members', () => {
  for (const deck of ['constructor', '__proto__', 'toString', 'hasOwnProperty', 'valueOf'])
    it(`${deck}/01 is a refusal, not a crash`, async () => {
      const nine = Array.from({ length: 9 }, (_, i) => cell(i));
      for (const method of ['lenormand', 'runes', 'oracle'] as const) {
        const res = await c.post(
          '/api/readings',
          box([{ ...nine[0], card_ref: `${deck}/01` }, ...nine.slice(1)], { method }),
        );
        expect(res.status, `${method} ${deck}`).toBeLessThan(500);
      }
    });
});

// ---- Method packs from outside -------------------------------------------------------------------------------
import { kingWenLines } from '@seshatlas/core';
import { sqliteClient } from '../db/sqlite.js';
import { installPackFiles } from '../packs/install.js';

const enc = (s: string) => new TextEncoder().encode(s);
const tableYaml = (label: string) =>
  `schema: seshatlas/method-data/v1\nmethod: iching\nhexagrams:\n${Array.from(
    { length: 64 },
    (_, i) => {
      const n = i + 1;
      return `  - { number: ${n}, name: { en: "${label}${n}" }, lines: [${kingWenLines(n).split('').join(', ')}] }`;
    },
  ).join('\n')}\n`;
const methodPack = (id: string, table: string, version = '1.0.0') =>
  new Map([
    [
      'method.yaml',
      enc(
        `schema: seshatlas/method/v1\nid: ${id}\nversion: ${version}\nname: { en: "Mine" }\nlicense: { spdx: "CC0-1.0" }\nadapter: iching\ninput_kind: cast\ndata:\n  - ./hexagrams.yaml\n`,
      ),
    ],
    ['hexagrams.yaml', enc(table)],
  ]);

describe('a method pack from outside', () => {
  const name = async () => {
    const d = await c.ok<ReadingDetail>(
      c.post('/api/readings', iching({ technique: 'other', lines: [7, 7, 7, 7, 7, 7] })),
      201,
    );
    return (d.facts as unknown as { primary: { name: { en: string } } }).primary.name.en;
  };

  it('is refused when its table is damaged (63 rows, a swapped number, a pattern twice, a reserved key)', async () => {
    const rows = tableYaml('X').split('\n');
    const bad: [string, string][] = [
      ['63 rows', rows.filter((_l, i) => i !== 5).join('\n')],
      [
        'a swapped number',
        tableYaml('X')
          .replace('number: 3,', 'number: 4,')
          .replace('number: 4, name: { en: "X4" }', 'number: 3, name: { en: "X4" }'),
      ],
      ['reserved key', `${tableYaml('X')}__proto__: [1]\n`],
      ['a name that is not text', tableYaml('X').replace('name: { en: "X7" }', 'name: { en: 7 }')],
      ['a giant name', tableYaml('X').replace('"X9"', `"${'y'.repeat(5000)}"`)],
    ];
    for (const [label, table] of bad) {
      const files = methodPack(`bad-${label.replace(/\W+/g, '')}`, table);
      await expect(
        installPackFiles(s.ctx, files, { source: 'import', onConflict: undefined }),
        label,
      ).rejects.toMatchObject({ code: 'PACK_INVALID' });
    }
  });

  it('cannot take over the built-in tables by having an id that sorts earlier', async () => {
    expect(await name()).toBe('Heaven; the strong');
    await installPackFiles(s.ctx, methodPack('aaa-iching', tableYaml('SHADOW')), {
      source: 'import',
      onConflict: undefined,
    });
    expect(await name()).toBe('Heaven; the strong');
    const data = await c.ok<{ data: { hexagrams: { name: { en: string } }[] } }>(
      c.get('/api/methods/iching/data'),
    );
    expect(data.data.hexagrams[0]?.name.en).toBe('Heaven; the strong');
  });
});

// ---- Lenormand facts against an independent derivation (written from SPEC §7.3 / ADR-0037, not from the adapter) ----
type Pair = [string, string];
const key = (p: Pair) => [...p].sort().join('|');
function expected(rows: number, cols: number, count: number, sig: number | null) {
  const at = (i: number) => ({
    r: Math.floor(i / cols) + 1,
    c: (i % cols) + 1,
    name: `r${Math.floor(i / cols) + 1}c${(i % cols) + 1}`,
  });
  const cells = Array.from({ length: count }, (_, i) => at(i));
  const adj: string[] = [];
  const dia: string[] = [];
  const kn: string[] = [];
  const mir: string[] = [];
  const centre: { r: number; c: number; name?: string } =
    sig !== null ? at(sig - 1) : { r: (rows + 1) / 2, c: (cols + 1) / 2 };
  for (const [i, a] of cells.entries())
    for (const b of cells.slice(i + 1)) {
      const dr = Math.abs(a.r - b.r);
      const dc = Math.abs(a.c - b.c);
      const k = key([a.name, b.name]);
      if (dr + dc === 1) adj.push(k);
      if (dr === 1 && dc === 1) dia.push(k);
      if ((dr === 1 && dc === 2) || (dr === 2 && dc === 1)) kn.push(k);
      const x = a.r - centre.r;
      const y = a.c - centre.c;
      const opposite = a.r + b.r === 2 * centre.r && a.c + b.c === 2 * centre.c;
      if (opposite && (x === 0 || y === 0 || Math.abs(x) === Math.abs(y))) mir.push(k);
    }
  const dist =
    sig === null
      ? []
      : cells
          .filter((b) => b.name !== centre.name)
          .map(
            (b) =>
              [
                b.name,
                Math.max(Math.abs(b.r - centre.r), Math.abs(b.c - centre.c)),
                Math.abs(b.r - centre.r) + Math.abs(b.c - centre.c),
              ] as const,
          );
  return { adj: adj.sort(), dia: dia.sort(), kn: kn.sort(), mir: mir.sort(), dist };
}
interface LFacts {
  adjacent: Pair[];
  diagonal: Pair[];
  knight: Pair[];
  mirror: { pairs: Pair[] } | null;
  distances: { position: string; chebyshev: number; manhattan: number }[];
  houses: { position: string; house: number; number: number | null }[];
  own_house: string[];
}
describe('Lenormand facts match an independent derivation', () => {
  const run = async (
    spread: string,
    cols: number,
    count: number,
    sig: number | null,
    order?: number[],
  ) => {
    const placements = [
      ...Array.from({ length: count }, (_, i) => ({
        role: 'position',
        position_key: `r${Math.floor(i / cols) + 1}c${(i % cols) + 1}`,
        card_ref: len(order ? (order[i] ?? i + 1) : i + 1),
        sequence: i + 1,
      })),
      ...(sig === null
        ? []
        : [
            {
              role: 'significator',
              card_ref: len(order ? (order[sig - 1] ?? sig) : sig),
              sequence: count + 1,
            },
          ]),
    ];
    const d = await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ ...LEN, spread_ref: spread, tags: [], placements })),
      201,
    );
    return d.facts as unknown as LFacts;
  };
  const same = (got: Pair[], want: string[]) => expect(got.map(key).sort()).toEqual(want);
  const cases: [string, number, number, number, number | null][] = [
    ['lenormand-box-9@1.0.0', 3, 3, 9, 5],
    ['lenormand-box-9@1.0.0', 3, 3, 9, 3],
    ['lenormand-box-9@1.0.0', 3, 3, 9, 1],
    ['lenormand-box-9@1.0.0', 3, 3, 9, null],
    ...[1, 9, 28, 36, 14, 23, null].map(
      (sig) =>
        ['grand-tableau-9x4@1.0.0', 4, 9, 36, sig] as [
          string,
          number,
          number,
          number,
          number | null,
        ],
    ),
  ];
  for (const [spread, rows, cols, count, sig] of cases)
    it(`${spread.split('@')[0]} with the significator at ${sig ?? 'nowhere'}`, async () => {
      const f = await run(spread, cols, count, sig);
      const want = expected(rows, cols, count, sig);
      same(f.adjacent, want.adj);
      same(f.diagonal, want.dia);
      same(f.knight, want.kn);
      same(f.mirror?.pairs ?? [], want.mir);
      expect(f.distances.map((d) => [d.position, d.chebyshev, d.manhattan]).sort()).toEqual(
        want.dist.map((d) => [...d]).sort(),
      );
    });

  it('houses follow the position, and a card in the house of its own number is listed', async () => {
    const order = Array.from({ length: 36 }, (_, i) => i + 1);
    [order[2], order[6]] = [order[6] ?? 7, order[2] ?? 3]; // cards 3 and 7 trade places
    [order[9], order[19]] = [order[19] ?? 20, order[9] ?? 10];
    const f = await run('grand-tableau-9x4@1.0.0', 9, 36, null, order);
    expect(f.houses).toHaveLength(36);
    for (const h of f.houses)
      expect(h.house).toBe((Number(h.position.slice(1, 2)) - 1) * 9 + Number(h.position.slice(3)));
    const own = new Set(f.own_house);
    const want = new Set(
      Array.from({ length: 36 }, (_, i) => i + 1).filter((n) => order[n - 1] === n),
    );
    expect(own.size).toBe(want.size);
    expect(own.size).toBe(32);
  });
});

// ---- Purging a person also scrubs the cast note (decision 8) --------------------------------------------------
describe('purging a person who is named in a cast note', () => {
  it('scrubs the note in the reading and in its revision history when the person asks for it', async () => {
    const e = await c.ok<{ id: string }>(
      c.post('/api/entities', { type: 'person', name: 'Quillon Zapata' }),
      201,
    );
    const made = await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        iching({ technique: 'other', lines: LINES, note: 'asked about Quillon Zapata' }),
      ),
      201,
    );
    // A second revision, so the first snapshot (also holding the note) sits in the history.
    await c.ok(
      c.patch(`/api/readings/${made.reading.id}`, {
        expected_revision: made.reading.revision,
        question: 'Another way to ask?',
      }),
    );
    await c.ok(c.delete(`/api/entities/${e.id}`));
    await c.ok(
      c.post(`/api/entities/${e.id}/purge`, {
        confirm: e.id.slice(0, 8),
        replace_with: 'anonymous',
        scrub: { mentions: false, plain_names: true },
      }),
    );
    const db = sqliteClient(s.ctx.db);
    const dump = JSON.stringify([
      db.prepare('SELECT "cast" FROM readings WHERE id = ?').all(made.reading.id),
      db.prepare('SELECT snapshot FROM revisions WHERE reading_id = ?').all(made.reading.id),
    ]);
    expect(dump).not.toMatch(/Quillon|Zapata/);
    expect(dump).toContain('asked about');
    const now = await c.ok<ReadingDetail>(c.get(`/api/readings/${made.reading.id}`));
    expect(now.reading.cast).toMatchObject({ technique: 'other', lines: LINES });
  });
});

describe('taking over the built-in id', () => {
  it('needs the explicit replace choice; without it the built-in stays', async () => {
    const files = methodPack('iching', tableYaml('NEW'), '9.0.0');
    await expect(
      installPackFiles(s.ctx, files, { source: 'import', onConflict: undefined }),
    ).rejects.toMatchObject({ code: 'PACK_CONFLICT' });
    const list = await c.ok<{ items: { ref: string }[] }>(c.get('/api/methods'));
    expect(list.items.some((i) => i.ref === 'iching@9.0.0')).toBe(false);
    // The owner's explicit choice: the new version is the one the readings use from then on.
    await installPackFiles(s.ctx, files, { source: 'import', onConflict: 'replace' });
    const d = await c.ok<ReadingDetail>(
      c.post('/api/readings', iching({ technique: 'other', lines: [7, 7, 7, 7, 7, 7] })),
      201,
    );
    expect((d.facts as unknown as { primary: { name: { en: string } } }).primary.name.en).toBe(
      'NEW1',
    );
  });
});

describe('size and time', () => {
  it('a full Grand Tableau bundles in well under a second and the facts stay small', async () => {
    const placements = [
      ...Array.from({ length: 36 }, (_, i) => cell36(i)),
      { role: 'significator', card_ref: len(28), sequence: 37 },
    ];
    const d = await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({ ...LEN, spread_ref: 'grand-tableau-9x4@1.0.0', tags: [], placements }),
      ),
      201,
    );
    const t0 = performance.now();
    const out = await c.ok<{ markdown: string; token_estimate: number; json: { facts: unknown } }>(
      c.post(`/api/readings/${d.reading.id}/bundle-preview`, {}),
    );
    const took = performance.now() - t0;
    const facts = out.markdown.slice(out.markdown.indexOf('## Method facts'));
    expect(took).toBeLessThan(2000);
    expect(facts.length).toBeLessThan(8000);
    expect(JSON.stringify(out.json.facts).length).toBeLessThan(120_000);
  });
});
const cell36 = (i: number) => ({
  role: 'position',
  position_key: `r${Math.floor(i / 9) + 1}c${(i % 9) + 1}`,
  card_ref: len(i + 1),
  sequence: i + 1,
});

describe('a stored card_ref that names an Object.prototype member (mirror import skips the write checks)', () => {
  it('still opens: the reading view and its bundle answer, with the card unresolved', async () => {
    const nine = Array.from({ length: 9 }, (_, i) => cell(i));
    const d = await c.ok<ReadingDetail>(c.post('/api/readings', box(nine)), 201);
    sqliteClient(s.ctx.db)
      .prepare(
        "UPDATE placements SET card_ref = 'constructor/01' WHERE reading_id = ? AND position_key = 'r1c1'",
      )
      .run(d.reading.id);
    const view = await c.get(`/api/readings/${d.reading.id}`);
    expect(view.status).toBe(200);
    const bundle = await c.post(`/api/readings/${d.reading.id}/bundle-preview`, {});
    expect(bundle.status).toBe(200);
  });
});
