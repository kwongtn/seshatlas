// The differential smoke (M11.5, plan 6.4): one scripted HTTP session, the same requests in the same order, against ONE image booted
// twice, once on SQLite and once on PostgreSQL 19, and a comparison of every answer after what differs by design is normalised away.
// It exists because the portable test project hides gaps (it had stand-in search tables, so "saving a reading answers 500 on a real
// PostgreSQL database" was found only by the Docker smoke): here nothing is stood in, and the first request that one backend
// answers differently shows in the table. An image, not `tsx src/main.ts`: other tracks edit the working tree while this runs, an
// image is a fixed build, and it is what ships (docs/handoffs/m11-differential.md has the build commands).
//   docker build -f deploy/Dockerfile --build-arg WITH_WEB=0 -t seshatlas:m11-d1 .
//   node scripts/differential-smoke.mjs --image seshatlas:m11-d1 [--port 18801] [--pg-port 55463]
//   node scripts/differential-smoke.mjs --image seshatlas:m11-d1 --control   (both apps on SQLite: nothing may differ)
//   node scripts/differential-smoke.mjs --image seshatlas:m11-d1 --show 5,11  (also print what steps 5 and 11 were compared on, both sides)
//   node scripts/differential-smoke.mjs --self-check                         (the normaliser and the rules; no Docker)
// Exit 1 when any request is DIFFERENT. Everything it starts is named seshatlas-m11-d1-<port>-* and removed at the end, with its
// volumes and network; the secrets are throwaway values for containers that live for a minute on 127.0.0.1.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const IMAGE = opt('--image', 'seshatlas:latest');
const PORT = Number(opt('--port', 18801)); // the SQLite app; the second app is PORT + 1
const PG_PORT = Number(opt('--pg-port', 55463));
const CONTROL = args.includes('--control');
const SHOW = opt('--show', '').split(',').map(Number);
const PREFIX = `seshatlas-m11-d1-${PORT}`;
const NET = `${PREFIX}-net`;
const DB = `${PREFIX}-db`;
const DB_NAME = 'm11d1_smoke';
const SETUP_CODE = 'smoke-setup-code-0015';
const PASSPHRASE = 'a long throwaway passphrase for the smoke test';
const TZ = 'Asia/Kuala_Lumpur';

// ---- what differs by design, by rule ------------------------------------------------------------------------------------------
// A step names a rule (`known`); anything outside the rule is DIFFERENT. A status code is never by design. Both rules need both
// answers to be 200 and everything outside the matching rows to be equal (for /api/search that includes the cards and the tags).
const KNOWN = {
  fold: {
    adr: 'ADR-0140 decision 9 (a, b)',
    says: 'PostgreSQL searches the folded text (ss for ß, accents and case in 1-2 character tokens) and may find more rows than FTS5; every row FTS5 finds is found, in the same order; a snippet may differ',
  },
  order: {
    adr: 'ADR-0140 decisions 7 and 9',
    says: 'relevance order: bm25 on SQLite, a score over the folded text on PostgreSQL; the same rows, equal rows, any order',
  },
};

// ---- normalisation (pure) -----------------------------------------------------------------------------------------------------
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;
const STAMP = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})/g;
const SESSION_ID = /^[0-9a-f]{32}$/;
const MASKED_KEYS = new Map([
  ['csrf_token', '<csrf>'],
  ['next_cursor', '<cursor>'],
  ['cursor', '<cursor>'],
  // SessionInfo.storage (M11.5, ADR-0148): the backend the account's diary is stored in. It differs by design; only its presence is compared.
  ['storage', '<backend>'],
]);

/**
 * Ids and times differ by design (random UUIDv7, the clock). An id the script captured keeps its name (`reading1`), any other id is
 * `<id>`; a timestamp the script sent is kept as it is, every other one keeps only its shape (digits become `d`), so a different
 * format still shows. Tokens (csrf, cursor, session id) are masked, keys are sorted. Strings are masked inside too (URLs, paths).
 */
function normalise(v, env, key) {
  if (typeof v === 'string') {
    if (MASKED_KEYS.has(key)) return MASKED_KEYS.get(key);
    if (SESSION_ID.test(v)) return '<sid>';
    return v
      .replace(UUID, (m) => env.labels.get(m.toLowerCase()) ?? '<id>')
      .replace(STAMP, (m) => (env.sent.has(m) ? m : m.replace(/\d/g, 'd')));
  }
  if (Array.isArray(v)) return v.map((x) => normalise(x, env));
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.keys(v)
        .sort()
        .map((k) => [k, normalise(v[k], env, k)]),
    );
  return v;
}

const canon = (v) => JSON.stringify(v);
const show = (v) => (v === undefined ? '(absent)' : canon(v).slice(0, 70));
/** The first place two normalised values differ, as `$.items[0].name: "a" against "b"`; null when they are equal. */
function firstDiff(a, b, path = '$') {
  if (canon(a) === canon(b)) return null;
  if (
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    Array.isArray(a) === Array.isArray(b)
  ) {
    const keys = Array.isArray(a)
      ? [...Array(Math.max(a.length, b.length)).keys()]
      : [...new Set([...Object.keys(a), ...Object.keys(b)])].sort();
    for (const k of keys) {
      const d = firstDiff(a[k], b[k], Array.isArray(a) ? `${path}[${k}]` : `${path}.${k}`);
      if (d) return d;
    }
  }
  return `${path}: ${show(a)} against ${show(b)}`;
}

// ---- the comparison (pure) ----------------------------------------------------------------------------------------------------
const at = (o, path) => path.reduce((x, k) => x?.[k], o);
function without(o, path) {
  const copy = structuredClone(o);
  const parent = at(copy, path.slice(0, -1));
  if (parent) delete parent[path.at(-1)];
  return copy;
}
const noSnippet = ({ snippet: _, ...rest }) => rest;

/**
 * `a` is SQLite's normalised body, `b` PostgreSQL's. `path` is where the matching rows are (`['items']`, `['readings', 'items']`).
 * Returns { fail } or { notes } (empty when the answers are equal).
 */
function searchRule(rule, path, a, b) {
  const A = at(a, path);
  const B = at(b, path);
  if (!Array.isArray(A) || !Array.isArray(B)) return { fail: 'no list of matching rows' };
  if (canon(without(a, path)) !== canon(without(b, path)))
    return {
      fail: `differs outside the matching rows: ${firstDiff(without(a, path), without(b, path))}`,
    };
  const idsA = A.map((r) => r.id);
  const idsB = B.map((r) => r.id);
  const lost = idsA.filter((id) => !idsB.includes(id));
  if (lost.length) return { fail: `SQLite finds ${lost.length} row(s) that PostgreSQL does not` };
  const more = idsB.filter((id) => !idsA.includes(id));
  if (more.length && rule === 'order')
    return { fail: `PostgreSQL finds ${more.length} more row(s)` };
  const notes = [];
  if (more.length) notes.push(`PostgreSQL finds ${more.length} more row(s)`);
  const sameOrder = canon(idsB.filter((id) => idsA.includes(id))) === canon(idsA);
  if (!sameOrder && rule === 'fold') return { fail: 'the rows both find come in another order' };
  if (!sameOrder) notes.push('order differs');
  let snippets = 0;
  for (const row of A) {
    const other = B.find((r) => r.id === row.id);
    if (canon(row) === canon(other)) continue;
    if (rule === 'order' || canon(noSnippet(row)) !== canon(noSnippet(other)))
      return { fail: `row ${row.id} differs: ${firstDiff(row, other)}` };
    snippets++;
  }
  if (snippets) notes.push(`${snippets} snippet(s) differ`);
  return { notes };
}

/** One step's verdict from the two records ({ status, code, body, cookies } or { skipped }). */
function judge(step, a, b) {
  const skipped = [a, b].filter((x) => x.skipped);
  if (skipped.length) return { verdict: 'DIFFERENT', note: `not run: ${skipped[0].skipped}` };
  if (a.status !== b.status)
    return { verdict: 'DIFFERENT', note: `status ${a.status} against ${b.status}` };
  const want = step.want ?? 200;
  if (a.status !== want)
    return { verdict: 'DIFFERENT', note: `both answered ${a.status}, expected ${want}` };
  const cookies = firstDiff(a.cookies, b.cookies, 'set-cookie');
  if (cookies) return { verdict: 'DIFFERENT', note: cookies };
  const diff = firstDiff(a.body, b.body);
  if (!diff) return { verdict: 'same', note: '' };
  if (!step.known) return { verdict: 'DIFFERENT', note: diff };
  const r = searchRule(step.known, step.rows, a.body, b.body);
  if (r.fail) return { verdict: 'DIFFERENT', note: r.fail };
  const k = KNOWN[step.known];
  return { verdict: 'known', note: `${k.adr}: ${r.notes.join(', ')}`, rule: step.known };
}

// ---- the session -------------------------------------------------------------------------------------------------------------
class Missing extends Error {}
/** What a step kept from earlier answers; reading one it never got is `Missing` (the step is reported, not run). */
const keeps = () =>
  new Proxy(
    {},
    {
      get(t, k) {
        if (k in t) return t[k];
        throw new Missing(String(k));
      },
    },
  );

const card = (key, n, extra) => ({
  role: 'position',
  position_key: `p${n}`,
  card_ref: `rws-1909/${key}`,
  sequence: n,
  ...extra,
});
const tarot = (over) => ({
  kind: 'reading',
  method: 'tarot',
  tz: TZ,
  deck_ref: 'rws-1909@1.0.0',
  spread_ref: 'three-card@1.0.0',
  ...over,
});
const q = (text) => `?q=${encodeURIComponent(text)}`;
const readingId = (d) => d.reading.id;
const ownId = (d) => d.id;
const settingsToWrite = (s) => {
  const w = structuredClone(s);
  for (const k of ['ics_feed_url', 'providers', 'updated_at']) delete w[k];
  return {
    ...w,
    show_streaks: !w.show_streaks,
    beginner_mode: true,
    bundle_defaults: { ...w.bundle_defaults, max_tokens: 8000 },
  };
};

// Every reading has its own `occurred_at` and every name its own spelling, so no order falls back to the random bits of an id.
// Searches: `lighthouse`, `灯塔` and `mille` are found alike by FTS5 and by the fold; `cafe` and the two below go through the fold
// (ADR-0140 decision 9): `strasse` finds Straße only on PostgreSQL, `É` (one character) finds every row with an e there.
const steps = [
  { t: 'GET /api/session (before login)', m: 'GET', p: '/api/session' },
  {
    t: 'POST /api/setup',
    m: 'POST',
    p: '/api/setup',
    want: 201,
    b: { name: 'Smoke', passphrase: PASSPHRASE, tz: TZ, ui_locale: 'en', setup_code: SETUP_CODE },
    keep: { user: (d) => d.user.id },
  },
  { t: 'GET /api/settings', m: 'GET', p: '/api/settings', keep: { settings: (d) => d } },
  { t: 'PUT /api/settings', m: 'PUT', p: '/api/settings', b: (c) => settingsToWrite(c.settings) },
  {
    t: 'POST /api/readings: tarot, three cards, tags',
    m: 'POST',
    p: '/api/readings',
    want: 201,
    keep: { r1: readingId },
    b: tarot({
      occurred_at: '2026-10-31T17:48:00+08:00',
      question: 'Should the Lighthouse café open its doors in March? 灯塔咖啡馆',
      context_notes: 'Straße 12, Zürich. 团队很累。',
      tags: ['work', 'Lighthouse'],
      placements: [
        card('pentacles-08', 1),
        card('swords-02', 2, { rotation_deg: 180 }),
        card('major-18', 3),
      ],
    }),
  },
  { t: 'GET /api/readings/:id', m: 'GET', p: (c) => `/api/readings/${c.r1}` },
  {
    t: 'POST /api/readings: I Ching cast',
    m: 'POST',
    p: '/api/readings',
    want: 201,
    keep: { r2: readingId },
    b: {
      kind: 'reading',
      method: 'iching',
      tz: TZ,
      occurred_at: '2026-11-02T08:15:00+08:00',
      question: 'Should I wait for the lighthouse keeper? 要等吗',
      deck_ref: null,
      spread_ref: 'iching-cast@1.0.0',
      placements: [],
      cast: { technique: 'three-coin', lines: [7, 7, 7, 7, 7, 7] },
      tags: ['iching', 'work'],
    },
  },
  {
    t: 'POST /api/readings/:id/interpretations: manual',
    m: 'POST',
    p: (c) => `/api/readings/${c.r1}/interpretations`,
    want: 201,
    keep: { i1: (d) => d.interpretation.id },
    b: {
      channel: 'manual',
      language: 'en',
      body_markdown:
        'Wait until March, then open. The lighthouse keeper agrees; Straße and café close early.',
    },
  },
  {
    t: 'POST /api/readings/:id/interpretations: pasted, with an author',
    m: 'POST',
    p: (c) => `/api/readings/${c.r2}/interpretations`,
    want: 201,
    keep: { i2: (d) => d.interpretation.id },
    b: {
      channel: 'paste',
      body_markdown: 'A pasted answer: patience first, then move.',
      author: { provider: 'anthropic', model: 'claude-fable-5-1', name: 'Fable' },
    },
  },
  { t: 'GET /api/readings (the list)', m: 'GET', p: '/api/readings' },
  {
    t: 'GET /api/readings?q=lighthouse',
    m: 'GET',
    p: `/api/readings${q('lighthouse')}`,
  },
  {
    t: 'GET /api/readings?q=cafe (accent)',
    m: 'GET',
    p: `/api/readings${q('cafe')}`,
    known: 'fold',
    rows: ['items'],
  },
  { t: 'GET /api/readings?q=灯塔 (two Han characters)', m: 'GET', p: `/api/readings${q('灯塔')}` },
  {
    t: 'GET /api/readings?q=strasse (ß = ss)',
    m: 'GET',
    p: `/api/readings${q('strasse')}`,
    known: 'fold',
    rows: ['items'],
  },
  {
    t: 'GET /api/readings?q=É (one character)',
    m: 'GET',
    p: `/api/readings${q('É')}`,
    known: 'fold',
    rows: ['items'],
  },
  {
    t: 'GET /api/search?q=lighthouse (relevance)',
    m: 'GET',
    p: `/api/search${q('lighthouse')}`,
    known: 'order',
    rows: ['readings', 'items'],
  },
  { t: 'GET /api/tags', m: 'GET', p: '/api/tags' },
  {
    t: 'PATCH /api/readings/:id (a core field: revision 2)',
    m: 'PATCH',
    p: (c) => `/api/readings/${c.r1}`,
    b: {
      expected_revision: 1,
      question: 'Should the Lighthouse café open in April instead? 灯塔咖啡馆',
      reason: 'second thoughts',
    },
  },
  {
    t: 'POST /api/readings: a second tarot reading',
    m: 'POST',
    p: '/api/readings',
    want: 201,
    keep: { r3: readingId },
    b: tarot({
      occurred_at: '2026-11-05T09:00:00+08:00',
      question: 'Disposable question about durian pancakes?',
      tags: ['scratch'],
      placements: [card('cups-06', 1), card('wands-01', 2), card('major-00', 3)],
    }),
  },
  { t: 'DELETE /api/readings/:id (trash)', m: 'DELETE', p: (c) => `/api/readings/${c.r3}` },
  { t: 'GET /api/readings?deleted=only (the trash)', m: 'GET', p: '/api/readings?deleted=only' },
  { t: 'POST /api/readings/:id/restore', m: 'POST', p: (c) => `/api/readings/${c.r3}/restore` },
  { t: 'DELETE /api/readings/:id (trash again)', m: 'DELETE', p: (c) => `/api/readings/${c.r3}` },
  {
    t: 'POST /api/readings/:id/purge',
    m: 'POST',
    p: (c) => `/api/readings/${c.r3}/purge`,
    b: (c) => ({ confirm: c.r3.slice(0, 8) }),
  },
  { t: 'GET /api/readings/:id (purged)', m: 'GET', p: (c) => `/api/readings/${c.r3}`, want: 404 },
  { t: 'GET /api/readings?q=durian (purged: no hit)', m: 'GET', p: `/api/readings${q('durian')}` },
  {
    t: 'POST /api/entities: a person with aliases',
    m: 'POST',
    p: '/api/entities',
    want: 201,
    keep: { e1: ownId },
    b: {
      type: 'person',
      name: 'Émile Zhang 张',
      aliases: ['Mille', '小张'],
      relationship: 'friend',
      summary: 'Runs the lighthouse café.',
    },
  },
  {
    t: 'POST /api/entities: a project',
    m: 'POST',
    p: '/api/entities',
    want: 201,
    keep: { e2: ownId },
    b: { type: 'project', name: 'Lantern Project', aliases: ['LP'], summary: 'A shared notebook.' },
  },
  {
    t: 'PUT /api/entities/:id/links',
    m: 'PUT',
    p: (c) => `/api/entities/${c.e1}/links`,
    b: (c) => ({ links: [{ entity_id: c.e2, relation: 'works on', note: 'since March' }] }),
  },
  {
    t: 'POST /api/entities/:id/stories',
    m: 'POST',
    p: (c) => `/api/entities/${c.e1}/stories`,
    want: 201,
    b: {
      date: '2026-11-03',
      text: 'Opened the café at dawn; Straße closed early.',
      tags: ['dawn'],
    },
  },
  { t: 'GET /api/entities/:id (the page)', m: 'GET', p: (c) => `/api/entities/${c.e1}` },
  { t: 'GET /api/entities (the list)', m: 'GET', p: '/api/entities' },
  {
    t: 'GET /api/entities?q=emile (accent)',
    m: 'GET',
    p: `/api/entities${q('emile')}`,
    known: 'fold',
    rows: ['items'],
  },
  {
    t: 'GET /api/entities?q=张 (one Han character)',
    m: 'GET',
    p: `/api/entities${q('张')}`,
  },
  {
    t: 'POST /api/readings: querent and mentions are entities',
    m: 'POST',
    p: '/api/readings',
    want: 201,
    keep: { r4: readingId },
    b: (c) =>
      tarot({
        occurred_at: '2026-11-09T20:30:00+08:00',
        question: 'Is the partnership with the Lantern Project sound?',
        tags: ['work'],
        placements: [card('cups-07', 1), card('wands-02', 2), card('major-01', 3)],
        querent: { type: 'entity', id: c.e1 },
        mentions: [c.e1, c.e2],
      }),
  },
  { t: 'GET /api/readings?q=mille (an alias)', m: 'GET', p: `/api/readings${q('mille')}` },
  { t: 'GET /api/stats', m: 'GET', p: '/api/stats' },
  { t: 'POST /api/mirror/export', m: 'POST', p: '/api/mirror/export' },
  { t: 'POST /api/login', m: 'POST', p: '/api/login', b: { passphrase: PASSPHRASE } },
  { t: 'GET /api/sessions', m: 'GET', p: '/api/sessions' },
];

// ---- self-check (no Docker) --------------------------------------------------------------------------------------------------
function selfCheck() {
  const labels = new Map([['11111111-1111-4111-8111-111111111111', 'reading1']]);
  const env = { labels, sent: new Set(['2026-10-31T17:48:00+08:00']) };
  const uuid = '22222222-2222-4222-8222-222222222222';
  const n = normalise(
    {
      z: 1,
      id: '11111111-1111-4111-8111-111111111111',
      other: uuid.toUpperCase(),
      url: `/api/attachments/${uuid}/thumb?x=1`,
      occurred_at: '2026-10-31T17:48:00+08:00',
      created_at: '2026-12-10T05:11:22.123Z',
      csrf_token: 'abc',
      next_cursor: 'eyJvIjoxfQ',
      session: '0123456789abcdef0123456789abcdef',
      note: null,
    },
    env,
  );
  assert.deepEqual(Object.keys(n), [
    'created_at',
    'csrf_token',
    'id',
    'next_cursor',
    'note',
    'occurred_at',
    'other',
    'session',
    'url',
    'z',
  ]);
  assert.equal(n.id, 'reading1');
  assert.equal(n.other, '<id>');
  assert.equal(n.url, '/api/attachments/<id>/thumb?x=1');
  assert.equal(n.occurred_at, '2026-10-31T17:48:00+08:00');
  assert.equal(n.created_at, 'dddd-dd-ddTdd:dd:dd.dddZ');
  assert.equal(n.csrf_token, '<csrf>');
  assert.equal(n.next_cursor, '<cursor>');
  assert.equal(n.session, '<sid>');
  assert.equal(normalise({ storage: 'postgres' }, env).storage, '<backend>');
  assert.equal(normalise({ next_cursor: null }, env).next_cursor, null);
  assert.equal(
    canon(normalise({ a: 1, b: 2 }, env)),
    canon(normalise({ b: 2, a: 1 }, env)),
    'key order does not matter',
  );

  const row = (id, snippet = null) => ({ id, name: id, snippet });
  const list = (...rows) => ({ items: rows, next_cursor: null });
  const rec = (body, status = 200) => ({ status, body, cookies: [] });
  const step = (known) => ({ known, rows: ['items'] });
  const j = (known, a, b) => judge(step(known), rec(a), rec(b));
  // fold: PostgreSQL finds more rows
  assert.equal(j('fold', list(row('a')), list(row('a'), row('b'))).verdict, 'known');
  assert.equal(j('fold', list(), list(row('b'))).verdict, 'known');
  assert.equal(j('fold', list(row('a')), list(row('b'), row('a'))).verdict, 'known');
  assert.equal(j('fold', list(row('a'), row('b')), list(row('b'), row('a'))).verdict, 'DIFFERENT');
  assert.match(
    j('order', list(row('a'), row('b')), list(row('a'))).note,
    /SQLite finds 1 row\(s\) that PostgreSQL does not/,
  );
  assert.equal(j('fold', list(row('a'), row('b')), list(row('a'))).verdict, 'DIFFERENT');
  assert.equal(j('fold', list(row('a')), list(row('b'))).verdict, 'DIFFERENT');
  // fold: a snippet may differ, another field may not
  assert.equal(j('fold', list(row('a')), list(row('a', { text: 'x' }))).verdict, 'known');
  assert.equal(j('fold', list(row('a')), list({ ...row('a'), name: 'z' })).verdict, 'DIFFERENT');
  // order: the same rows in any order, and nothing else may differ
  assert.equal(j('order', list(row('a'), row('b')), list(row('b'), row('a'))).verdict, 'known');
  assert.equal(j('order', list(row('a')), list(row('a'), row('b'))).verdict, 'DIFFERENT');
  assert.equal(j('order', list(row('a')), list(row('a', { text: 'x' }))).verdict, 'DIFFERENT');
  // equal answers are plain `same`, with or without a rule
  assert.equal(j('fold', list(row('a')), list(row('a'))).verdict, 'same');
  assert.equal(j(undefined, list(row('a')), list(row('a'))).verdict, 'same');
  // a rule never covers anything outside the rows, a status, a missing run or an answer that is not the expected one
  assert.equal(
    j('fold', { ...list(row('a')), next_cursor: '<cursor>' }, list(row('a'), row('b'))).verdict,
    'DIFFERENT',
  );
  assert.equal(j(undefined, list(row('a')), list(row('a'), row('b'))).verdict, 'DIFFERENT');
  const refused = judge(step('fold'), rec(list(row('a'))), rec({ code: 'INTERNAL' }, 500));
  assert.equal(refused.verdict, 'DIFFERENT');
  assert.match(refused.note, /^status 200 against 500$/);
  assert.equal(judge(step('fold'), rec({}, 500), rec({}, 500)).verdict, 'DIFFERENT');
  assert.equal(judge({ want: 201 }, rec({}, 201), rec({}, 201)).verdict, 'same');
  assert.equal(judge({}, rec({}), { skipped: 'needs r1' }).verdict, 'DIFFERENT');
  assert.equal(
    judge({}, { ...rec({}), cookies: ['a=<v>; HttpOnly'] }, rec({})).verdict,
    'DIFFERENT',
  );
  // /api/search: the cards and the tags outside the rows must be equal
  const search = (rows, tags) => ({
    readings: { items: rows, next_cursor: null },
    cards: [],
    tags,
  });
  const s = { known: 'order', rows: ['readings', 'items'] };
  assert.equal(
    judge(s, rec(search([row('a'), row('b')], [])), rec(search([row('b'), row('a')], []))).verdict,
    'known',
  );
  assert.equal(
    judge(s, rec(search([row('a')], [])), rec(search([row('a')], [{ name: 'x' }]))).verdict,
    'DIFFERENT',
  );
  console.log(`self-check OK`);
}
if (args.includes('--self-check')) {
  selfCheck();
  process.exit(0);
}

// ---- Docker ------------------------------------------------------------------------------------------------------------------
const docker = (...a) => spawnSync('docker', a, { encoding: 'utf8' });
const fail = (m) => {
  throw new Error(m);
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// four minutes: eight agents share this Mac and a booting image can take a minute under load
async function until(what, ok, tries = 480) {
  for (let i = 0; ; i++) {
    if (i > tries) fail(`timed out waiting for ${what}`);
    try {
      if (await ok()) return;
    } catch {
      // not up yet
    }
    await sleep(500);
  }
}
const dir = mkdtempSync(join(tmpdir(), 'seshatlas-differential-'));
const secret = join(dir, 'session_secret');
const password = join(dir, 'database_password');
writeFileSync(secret, 'smoke-session-secret-'.padEnd(64, 'x'), { mode: 0o444 });
writeFileSync(password, 'smoke-database-password-0123456789abcdef', { mode: 0o444 });

const backend = (name, port) => ({
  name,
  postgres: name === 'postgres',
  port,
  base: `http://127.0.0.1:${port}`,
  container: `${PREFIX}-${name}`,
  cookies: '',
  csrf: '',
  labels: new Map(),
  kept: keeps(),
});
const [A, B] = [backend('sqlite', PORT), backend(CONTROL ? 'sqlite-2' : 'postgres', PORT + 1)];

/** The flags the compose file gives the app (read-only root, no capabilities), plus the PostgreSQL settings of its override. */
const appFlags = (b) => [
  'run',
  '-d',
  '--name',
  b.container,
  '--network',
  NET,
  '--read-only',
  '--tmpfs',
  '/tmp',
  '--cap-drop',
  'ALL',
  '--security-opt',
  'no-new-privileges:true',
  '-p',
  `127.0.0.1:${b.port}:8787`,
  '-v',
  `${b.container}-data:/data`,
  '-v',
  `${secret}:/run/secrets/session_secret:ro`,
  '-e',
  'SESHATLAS_SESSION_SECRET_FILE=/run/secrets/session_secret',
  '-e',
  `SESHATLAS_PUBLIC_URL=${b.base}`,
  '-e',
  `SESHATLAS_SETUP_TOKEN=${SETUP_CODE}`,
  ...(b.postgres
    ? [
        '-v',
        `${password}:/run/secrets/database_password:ro`,
        '-e',
        `SESHATLAS_DATABASE_URL=postgres://seshatlas@${DB}:5432/${DB_NAME}`,
        '-e',
        'SESHATLAS_DATABASE_PASSWORD_FILE=/run/secrets/database_password',
        '-e',
        'SESHATLAS_DATABASE_SSL=off',
      ]
    : []),
  IMAGE,
];

const cleanup = () => {
  for (const n of [A.container, B.container, DB]) docker('rm', '-f', '-v', n);
  docker('volume', 'rm', '-f', `${A.container}-data`, `${B.container}-data`);
  docker('network', 'rm', NET);
};

// ---- HTTP --------------------------------------------------------------------------------------------------------------------
/** The cookie as a person's browser keeps it, minus what changes every time: the value and the date. */
const cookieShape = (line) =>
  line.replace(/^([^=]+)=[^;]*/, '$1=<v>').replace(/(expires=)[^;]+/i, '$1<date>');

/** One request with the backend's own cookie jar. Never throws on a status. */
async function send(b, method, path, body) {
  let res;
  try {
    res = await fetch(`${b.base}${path}`, {
      method,
      headers: {
        origin: b.base,
        ...(b.cookies ? { cookie: b.cookies } : {}),
        ...(b.csrf && method !== 'GET' ? { 'x-csrf-token': b.csrf } : {}),
        ...(body ? { 'content-type': 'application/json' } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
      signal: AbortSignal.timeout(60_000),
    });
  } catch (e) {
    // a server that died or hangs is an answer too (status 0): the row says so, the run goes on
    return { status: 0, data: { code: String(e.cause?.code ?? e.name) }, cookies: [] };
  }
  const jar = new Map(
    b.cookies
      .split('; ')
      .filter(Boolean)
      .map((c) => [c.split('=')[0], c]),
  );
  const lines = res.headers.getSetCookie();
  for (const line of lines) {
    const pair = line.split(';')[0];
    jar.set(pair.split('=')[0], pair);
  }
  b.cookies = [...jar.values()].join('; ');
  const text = await res.text();
  let data = text;
  try {
    data = JSON.parse(text);
  } catch {
    // not JSON: kept as text
  }
  if (data?.csrf_token) b.csrf = data.csrf_token;
  return { status: res.status, data, cookies: lines.map(cookieShape) };
}

const sent = new Set(); // the timestamps the script itself sent: they come back as they are
async function run(step, b) {
  let path;
  let body;
  try {
    path = typeof step.p === 'function' ? step.p(b.kept) : step.p;
    body = typeof step.b === 'function' ? step.b(b.kept) : step.b;
  } catch (e) {
    if (e instanceof Missing) return { skipped: `needs ${e.message}, which ${b.name} never got` };
    throw e;
  }
  for (const s of canon(body ?? '').match(STAMP) ?? []) sent.add(s);
  const res = await send(b, step.m, path, body);
  if (res.status === (step.want ?? 200))
    for (const [name, pick] of Object.entries(step.keep ?? {})) {
      try {
        const v = pick(res.data);
        b.kept[name] = v;
        if (typeof v === 'string' && /^[0-9a-f-]{36}$/i.test(v))
          b.labels.set(v.toLowerCase(), name);
      } catch {
        // the answer has no such field: the steps that need it are reported as not run
      }
    }
  return { status: res.status, data: res.data, cookies: res.cookies };
}

/** The server's own account of its 500s, from the log: SQLSTATE, table, route; nothing the person wrote. */
function serverErrors(b) {
  const r = docker('logs', b.container);
  const seen = new Map();
  for (const line of `${r.stdout}\n${r.stderr}`.split('\n')) {
    let e;
    try {
      e = JSON.parse(line);
    } catch {
      continue;
    }
    if (!(e.level >= 50)) continue;
    const err = e.err ?? {};
    const what = [e.msg, err.code ?? err.type, err.table, e.method, e.path]
      .filter(Boolean)
      .join(' ')
      .replace(UUID, '<id>');
    seen.set(what, (seen.get(what) ?? 0) + 1);
  }
  return seen;
}

// ---- main --------------------------------------------------------------------------------------------------------------------
const cell = (r) => (r.skipped ? 'not run' : `${r.status}${r.data?.code ? ` ${r.data.code}` : ''}`);
try {
  cleanup(); // a run that was killed leaves its names behind
  let r = docker('network', 'create', NET);
  if (r.status !== 0) fail(`docker network create: ${r.stderr}`);
  if (!CONTROL) {
    r = docker(
      'run',
      '-d',
      '--name',
      DB,
      '--network',
      NET,
      '-p',
      `127.0.0.1:${PG_PORT}:5432`,
      '--shm-size',
      '256m',
      '-e',
      'POSTGRES_USER=seshatlas',
      '-e',
      `POSTGRES_DB=${DB_NAME}`,
      '-e',
      'POSTGRES_PASSWORD_FILE=/run/secrets/database_password',
      '-e',
      'POSTGRES_INITDB_ARGS=--locale-provider=builtin --builtin-locale=C.UTF-8 --encoding=UTF8',
      '-v',
      `${password}:/run/secrets/database_password:ro`,
      'postgres:19',
    );
    if (r.status !== 0) fail(`docker run postgres failed: ${r.stderr}`);
    // over TCP on purpose: while the image sets up an empty volume, a temporary server answers on the socket only
    await until(
      'postgres',
      () =>
        docker('exec', DB, 'pg_isready', '-h', '127.0.0.1', '-U', 'seshatlas', '-d', DB_NAME)
          .status === 0,
    );
  }
  for (const b of [A, B]) {
    r = docker(...appFlags(b));
    if (r.status !== 0) fail(`docker run (${b.name}) failed: ${r.stderr}`);
  }
  for (const b of [A, B])
    await until(
      `${b.name} to be ready`,
      async () =>
        (await fetch(`${b.base}/readyz`, { signal: AbortSignal.timeout(5000) })).status === 200,
    );
  console.log(`image ${IMAGE}: ${A.name} on ${A.port}, ${B.name} on ${B.port}\n`);

  const width = Math.max(...steps.map((s) => s.t.length)) + 4;
  console.log(
    `${'#'.padStart(2)}  ${'request'.padEnd(width)}${A.name.padEnd(22)}${B.name.padEnd(22)}result`,
  );
  const tally = { same: 0, known: 0, DIFFERENT: 0 };
  const rules = new Set();
  let first;
  for (const [i, step] of steps.entries()) {
    const [ra, rb] = [await run(step, A), await run(step, B)];
    const norm = (x, b) =>
      x.skipped
        ? x
        : { ...x, code: x.data?.code, body: normalise(x.data, { labels: b.labels, sent }) };
    const [na, nb] = [norm(ra, A), norm(rb, B)];
    const { verdict, note, rule } = judge(step, na, nb);
    if (SHOW.includes(i + 1))
      for (const [b, n] of [
        [A, na],
        [B, nb],
      ])
        console.log(`--- ${b.name}\n${JSON.stringify(n.body ?? n, null, 1)}`);
    tally[verdict]++;
    if (rule) rules.add(rule);
    const row = `${String(i + 1).padStart(2)}  ${step.t.padEnd(width)}${cell(ra).padEnd(22)}${cell(rb).padEnd(22)}${verdict}${note ? `  ${note}` : ''}`;
    console.log(row);
    if (verdict === 'DIFFERENT') first ??= row;
  }
  console.log(
    `\n${steps.length} requests: ${tally.same} same, ${tally.known} known difference, ${tally.DIFFERENT} DIFFERENT`,
  );
  if (first) console.log(`first DIFFERENT:\n${first}`);
  for (const k of rules) console.log(`known (${KNOWN[k].adr}): ${KNOWN[k].says}`);
  if (!CONTROL) {
    // the server logs a SQLSTATE, not the table: the catalog says which search tables the database has
    const search = docker(
      'exec',
      DB,
      'psql',
      '-U',
      'seshatlas',
      '-d',
      DB_NAME,
      '-Atc',
      "select string_agg(tablename, ', ' order by tablename) from pg_tables where schemaname = 'public' and (tablename like '%fts%' or tablename like '%search%')",
    );
    console.log(`\nsearch tables in the PostgreSQL database: ${search.stdout.trim() || '(none)'}`);
  }
  for (const b of [A, B]) {
    const errors = serverErrors(b);
    if (errors.size) console.log(`\nerrors in the log of ${b.name}:`);
    for (const [what, n] of errors) console.log(`  ${n} x ${what}`);
  }
  process.exitCode = tally.DIFFERENT ? 1 : 0;
} catch (e) {
  // the container's own log is the evidence of why a request failed; it is gone once the finally block has run
  for (const b of [A, B]) {
    const logs = docker('logs', '--tail', '20', b.container);
    console.error(`--- last lines of ${b.container}\n${logs.stdout}${logs.stderr}`);
  }
  throw e;
} finally {
  cleanup();
  rmSync(dir, { recursive: true, force: true });
}
