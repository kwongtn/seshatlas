// sqlite-only: raw SQLite handle (sqliteClient)
// Differential test (ADR-0140): the shipped FTS5 search path (`ftsRowids` on `readings_fts`, built by the real
// migrations) against the shared fold that PostgreSQL search uses (`foldTokens`, then `searchDocument(...).includes`),
// on one corpus. Every row one finds and the other does not is explained by a named reason; an unexplained one fails.
import {
  foldForSearch,
  foldTokens,
  likePattern,
  matchRanges,
  searchDocument,
  searchScore,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Db } from '../db/exec.js';
import { openDb } from '../db/open.js';
import { sqliteClient } from '../db/sqlite.js';
import { ftsRowids, snippet, tokenize } from './fts.js';

const ch = (...cp: number[]) => String.fromCodePoint(...cp);
const [ZWSP, ZWNJ, ZWJ, SHY, BOM, VS16, NUL] = [
  ch(0x200b),
  ch(0x200c),
  ch(0x200d),
  ch(0xad),
  ch(0xfeff),
  ch(0xfe0f),
  ch(0),
] as const;

/** Seed phrases: the scripts and traps the fold has to handle. Documents are built from them below. */
const SEEDS: readonly string[] = [
  'Café au lait at the lighthouse',
  'Crème brûlée for the naïve fiancé',
  'Résumé of the façade in São Paulo',
  'Zoë and Ångström met in Ærø',
  'Søren Kierkegaard read in Łódź',
  'Đakovo and Ħal Far, Œuvre complète',
  'Encyclopædia of the Tarot',
  'Ñandú runs in Mañana',
  'ﬁsh and ﬂour need eﬀort',
  'Ĳsselmeer oﬃce ﬆyle',
  'Die Straße nach Weißenburg',
  'DIE STRASSE NACH WEISSENBURG',
  'ẞ is the capital of ß',
  'Fußball und Maße',
  'İstanbul ve İzmir',
  'ılık bir rüzgâr',
  'KIRMIZI ışık, Iğdır',
  'DİYARBAKIR ile ISPARTA',
  'Η ΟΔΟΣ ΤΟΥ ΣΟΦΟΥ',
  'η οδός του σοφού',
  'Ελλάδα και ψυχή',
  'ΕΛΛΆΔΑ ΚΑΙ ΨΥΧΉ',
  'ᾳ ᾠδή Ἀθῆναι',
  'Привет, ёлка!',
  'ПРИВЕТ, ЁЛКА!',
  'Йод и Київ',
  'Сербия и Ђурђевдан',
  'ＡＢＣ　ｔａｒｏｔ　１２３',
  'Ｔａｒｏｔ　ｒｅａｄｉｎｇ　２０２６年',
  'abc tarot 123',
  'ｶﾞｲﾄﾞとﾀﾛｯﾄ',
  'ガイドとタロット',
  'ﾊﾟｰﾃｨｰでカード',
  'パーティーでかーど',
  'カイトを読む',
  '我想问塔罗关于新工作的事情',
  '我想問塔羅關於新工作的事情',
  '最近压力很大',
  '最近壓力很大',
  '灯塔项目什么时候完成',
  '燈塔項目什麼時候完成',
  '星币八与圣杯三',
  '星幣八與聖杯三',
  'Tarot塔罗reading日记',
  'MBTI性格测试 INFP',
  'iPhone手机上的Seshatlas',
  '问题：Will I 找到 work?',
  `Love ❤${VS16} and luck 🍀`,
  'Love ❤ and luck',
  'Thumbs 👍🏽 up',
  `Family 👨${ZWJ}👩${ZWJ}👧 dinner`,
  `Keycap 1${VS16}${ch(0x20e3)} two`,
  'Flag 🇹🇼 and 🇯🇵',
  'Việt Nam and Hà Nội',
  `light${ZWSP}house`,
  `soft${SHY}hyphen and ${BOM}bom`,
  `ZW${ZWJ}join${ZWNJ}non`,
  `می${ZWNJ}خواهم`,
  '한국어 타로 카드',
  'हिंदी में टैरो',
  'ภาษาไทย ไพ่ทาโรต์',
  'العَرَبِيَّة والتاروت',
  'שָׁלוֹם עֲלֵיכֶם',
  'What about "NEAR" OR *stars* -minus col:question?',
  '100%_done back\\slash a_b%c',
  'O’Brien and Jean‑Luc, 3−2 – done',
  "O'Brien and Jean-Luc, 3-2 - done",
  'Ⅻ ℡ ㎒ x² ½ ⑴ ㍿',
  'xii tel mhz x2 1/2 (1) 株式会社',
  'a',
  'é',
  '塔',
  'ß',
  'Σ',
  'ı',
  'ﬁ',
  'ガ',
  `❤${VS16}`,
  'Ø Ł Đ Ħ Ŧ ø ł đ ħ ŧ',
  'Cherokee ᏣᎳᎩ ꮳꮃꭹ',
  'Georgian ქართული ᲥᲐᲠᲗᲣᲚᲘ',
  'Armenian Հայերեն հայերեն',
  'Ligature և and Ǆ ǅ ǆ',
  'Tiếng Việt có dấu',
  'Zażółć gęślą jaźń',
  'Příliš žluťoučký kůň',
  'Þórður og Ðrífa',
  '¿Qué pasó? ¡Olé!',
  'IJsland en ijs',
  'Țară și Ţară şi',
  'Ąžuolas ėjo',
  `Kelvin ${ch(0x212a)} Ohm ${ch(0x2126)} Angstrom ${ch(0x212b)}`,
  'Micro µ and mu μ',
  'long ſ and s',
  'Roman ⅰⅱⅲ Ⅰ Ⅱ',
  'Circled ⓐⓑⓒ Ⓐ',
  'Math 𝐀𝐁𝐂 𝒶𝒷𝒸',
  'Tab\tseparated\nlines',
  `NUL${NUL}inside`,
  'the moon, the moon and the sun',
];

const COLUMNS = ['question', 'context_notes', 'tags', 'cards', 'interpretations', 'entities'];
const FULL_WIDTH = (s: string) =>
  s.replace(/[!-~]/g, (c) => ch((c.codePointAt(0) ?? 0) + 0xfee0)).replace(/ /g, ch(0x3000));

/** Documents: six text columns each. Deterministic: every seed alone, upper-cased, NFD, paired, full-width; long ones. */
function corpus(): string[][] {
  const n = SEEDS.length;
  const docs: string[][] = [];
  const place = (texts: string[], at: number) => {
    const row = COLUMNS.map(() => '');
    texts.forEach((t, k) => {
      row[(at + k) % COLUMNS.length] = t;
    });
    docs.push(row);
  };
  SEEDS.forEach((s, i) => {
    place([s], i);
    place([s.toUpperCase()], i + 1);
    place([s.normalize('NFD')], i + 2);
    place([`${s} ${SEEDS[(i * 7 + 3) % n]}`], i + 3);
    if (/[!-~]/.test(s)) place([FULL_WIDTH(s)], i + 4);
    // A phrase cut across two columns: a token spanning the cut matches neither side.
    const cps = [...s];
    if (cps.length > 6) place([cps.slice(0, 4).join(''), cps.slice(4).join('')], i + 5);
  });
  const long = SEEDS.join(' · ');
  place([long, long.toUpperCase()], 0);
  place([long.repeat(4)], 4);
  place(['x'], 2);
  return docs;
}

/** Query tokens: pieces of every word (1, 2, 3 and 5 code points, the whole word) as typed, upper, NFD and folded. */
function queries(): string[] {
  const out = new Set<string>();
  for (const s of SEEDS)
    for (const w of s.split(/[\s\p{Z}]+/u).filter(Boolean)) {
      const cps = [...w];
      const mid = Math.floor(cps.length / 2);
      const pieces = [
        cps.slice(0, 1),
        cps.slice(mid, mid + 1),
        cps.slice(0, 2),
        cps.slice(mid, mid + 2),
        cps.slice(0, 3),
        cps.slice(-3),
        cps.slice(0, 5),
        cps.length <= 12 ? cps : cps.slice(0, 12),
      ].map((p) => p.join(''));
      for (const p of pieces)
        for (const v of [p, p.toUpperCase(), p.toLowerCase(), p.normalize('NFD'), foldForSearch(p)])
          if (v.trim()) out.add(v);
    }
  for (const t of [
    'strasse',
    'STRASSE',
    'ss',
    'SS',
    'ß',
    'ẞ',
    'i',
    'I',
    'İ',
    'ı',
    'σ',
    'ς',
    'Σ',
    'cafe',
    'CAFE',
    'é',
    'É',
    'e',
    'fi',
    'ﬁ',
    'abc',
    'ａｂｃ',
    '123',
    'カ',
    'ガ',
    'ｶﾞ',
    'ガイド',
    'カイト',
    '塔罗',
    '塔羅',
    '工作',
    '压力',
    '❤',
    `❤${VS16}`,
    '👍',
    '👩',
    'lighthouse',
    'softhyphen',
    'soren',
    'lodz',
    'oeuvre',
    'aero',
    'ελλαδα',
    'οδοσ',
    'елка',
    'иод',
    'xii',
    'tel',
    "o'brien",
    'jean-luc',
    '"NEAR"',
    '*stars*',
    'col:question',
    '100%',
    '%_d',
    '_',
    '%',
    '\\',
    'back\\slash',
    'a_b',
    ZWSP,
    ch(0x301),
    `${ZWSP}${ZWSP}${ZWSP}`,
    'ab',
    'xx',
    '¨',
    'moon',
  ])
    out.add(t);
  const single = [...out];
  const multi: string[] = [];
  for (let k = 0; k < 80; k++)
    multi.push(`${single[(k * 13) % single.length]} ${single[(k * 29 + 7) % single.length]}`);
  multi.push(single.slice(0, 20).join(' '), `moon ${ZWSP}`, '¨ tarot', `${ch(0x301)} lait`);
  return [...single, ...multi];
}

// Naming a difference. FTS5 promises case- and accent-insensitive substring search; the shared fold does that and
// more (compatibility forms, invisible characters, letters NFKD keeps whole). A row only the fold finds is class (b),
// FTS5 falls short of its own contract, when the query already matches under a fold of case and accents alone (or
// under NFC, or the text holds a NUL); otherwise class (a), the fold goes further on purpose, named by the first step
// that makes it match. A row only FTS5 finds is (b) when it is one of two known FTS5 artefacts; anything else is (c).
const DROP_INVISIBLE = /\p{Default_Ignorable_Code_Point}|(?!\p{White_Space})\p{Cc}/gu;
const ACCENT = /(?![\u3099\u309A])(?=\p{Mn})[\p{Script=Inherited}\p{Script=Hebrew}]/gu;
const VOICING = /[\u3099\u309A\uFF9E\uFF9F]/u;
const KANA = /[\p{Script=Katakana}\p{Script=Hiragana}]/u;
// Simple case folding, one code point for one, as FTS5 does: ß, ﬁ and the like (two letters in upper case) stay.
const simpleCase = (c: string) => {
  const u = c.toUpperCase();
  return [...u].length === 1 ? u.toLowerCase() : c.toLowerCase();
};
const caseOnly = (s: string) =>
  [...s.normalize('NFC')].map(simpleCase).join('').replaceAll('ς', 'σ');
const contract = (s: string) => caseOnly(s.normalize('NFD').replace(ACCENT, ''));
const LADDER: readonly [string, (s: string) => string][] = [
  ['b:nfd-text', (s) => s.normalize('NFC')],
  ['b:case', caseOnly],
  ['b:accent', contract],
  ['a:invisible', (s) => contract(s.replace(DROP_INVISIBLE, ''))],
  ['a:compat', (s) => contract(s.normalize('NFKD').replace(DROP_INVISIBLE, ''))],
  ['a:letter', foldForSearch],
];

const ftsTokens = (q: string) => {
  const { long, short } = tokenize(q);
  return [...long, ...short];
};
const lengthClass = (q: string) => {
  const { long, short } = tokenize(q);
  return long.length && short.length ? 'mixed' : long.length ? 'long' : 'short';
};
/** Every token of `q`, folded by `g`, inside one column of the row. */
const matchesUnder = (g: (s: string) => string, q: string, row: readonly string[]) => {
  const toks = ftsTokens(q)
    .flatMap((t) => g(t).split(/\p{White_Space}+/u))
    .filter(Boolean);
  return toks.length > 0 && toks.every((t) => row.some((c) => g(c).includes(t)));
};

function classify(q: string, row: readonly string[], onlyFts5: boolean): string {
  if (onlyFts5) {
    if (!foldTokens(q).length) return 'b:invisible-token';
    if (KANA.test(q) && row.some((c) => VOICING.test(c))) return 'b:split-voiced-kana';
    return 'c:unexplained';
  }
  if (ftsTokens(q).some((t) => !foldForSearch(t).trim())) return 'a:dropped-token';
  if (row.some((c) => c.includes(NUL)) && matchesUnder((s) => s, q, row)) return 'b:nul-ends-like';
  for (const [name, g] of LADDER) if (matchesUnder(g, q, row)) return `${name}/${lengthClass(q)}`;
  return 'c:unexplained';
}

let db: Db;
let docs: string[][];
let folded: string[];
const fts = async (q: string): Promise<Set<number>> => {
  const f = ftsRowids('readings_fts', q);
  return new Set(f ? (await db.rawRows<{ rowid: number }>(f.sql)).map((r) => r.rowid - 1) : []);
};
const byFold = (q: string): Set<number> => {
  const toks = foldTokens(q);
  const hit = new Set<number>();
  for (const [i, d] of folded.entries())
    if (toks.length && toks.every((t) => d.includes(t))) hit.add(i);
  return hit;
};

beforeAll(async () => {
  db = await openDb(':memory:');
  docs = corpus();
  const ins = sqliteClient(db).prepare(
    `INSERT INTO readings_fts(rowid, ${COLUMNS.join(', ')}) VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  docs.forEach((d, i) => {
    ins.run(i + 1, ...d);
  });
  folded = docs.map(searchDocument);
});
afterAll(() => sqliteClient(db).close());

describe('FTS5 against the shared fold (the contract for PostgreSQL search)', () => {
  it('has a corpus of 300+ documents and a few thousand queries of 1, 2 and 3+ characters', () => {
    expect(docs.length).toBeGreaterThanOrEqual(300);
    const qs = queries();
    const lengths = new Set(qs.map((q) => Math.min([...q].length, 3)));
    expect([...lengths].sort()).toEqual([1, 2, 3]);
    expect(qs.length).toBeGreaterThan(2000);
  });

  it('explains every row one side finds and the other does not, and none is a fault of the fold', async () => {
    const counts: Record<string, number> = {};
    const unexplained: string[] = [];
    for (const q of queries()) {
      const a = await fts(q);
      const b = byFold(q);
      for (const i of new Set([...a, ...b])) {
        if (a.has(i) === b.has(i)) {
          counts.same = (counts.same ?? 0) + 1;
          continue;
        }
        const row = docs[i] ?? [];
        const label = classify(q, row, a.has(i));
        counts[label] = (counts[label] ?? 0) + 1;
        if (process.env.FOLD_DIFF_SAMPLES)
          console.log(label, JSON.stringify(q), JSON.stringify(row.filter(Boolean)).slice(0, 80));
        if (label.startsWith('c:'))
          unexplained.push(`${JSON.stringify(q)} in ${JSON.stringify(row)}`);
      }
    }
    expect(unexplained).toEqual([]);
    // Per (query, document) pair. Recorded in ADR-0140 and docs/handoffs/m11-search-fold.md; a change here is a
    // change of search behaviour on one of the backends and needs the ADR updated.
    expect(counts).toEqual({
      same: 31226, // both find it, or both do not
      // (a) the fold goes further than FTS5, by design
      'a:compat/short': 12917, // NFKD: full-width, ligatures, half-width kana, superscripts, ⅻ, ℡, 𝐀
      'a:compat/long': 2645,
      'a:compat/mixed': 13,
      'a:letter/short': 3482, // ß=ss, ø ł đ ħ ŧ, æ=ae, œ=oe, typographic ' and -
      'a:letter/long': 625,
      'a:letter/mixed': 2,
      'a:invisible/short': 283, // zero-width space and joiners, soft hyphen, BOM, variation selectors
      'a:invisible/long': 68,
      'a:invisible/mixed': 5,
      'a:dropped-token': 47, // a token that folds to nothing no longer has to match
      // (b) FTS5 falls short of its own contract (case- and accent-insensitive substring search) or surprises
      'b:accent/short': 18769, // 1-2 character tokens go through LIKE, which ignores no accent at all
      'b:accent/long': 459, // remove_diacritics knows Latin letters only: not Greek tonos, ё, й, ї, Hebrew points, harakat
      'b:accent/mixed': 12,
      'b:case/short': 2700, // LIKE folds ASCII case only: É, Σ, Ж stay apart from é, σ, ж
      'b:case/long': 167, // Turkish ı/I, the lower-cased İ, Cherokee, Georgian Mtavruli, some accented capitals
      'b:case/mixed': 3,
      'b:nfd-text/short': 299, // decomposed text: LIKE compares code points, é is not e + U+0301
      'b:nfd-text/long': 75,
      'b:nul-ends-like': 60, // SQLite LIKE stops at a NUL, so the rest of that column is not searched
      'b:invisible-token': 45, // a lone accent, ZWSP or VS16 finds the rows holding it; the fold has no query left
      'b:split-voiced-kana': 18, // カ finds the decomposed ガ and half-width ｶﾞ, but never a precomposed ガ
    });
  });

  it('the snippet marks an accent-folded hit (M11.2: its ranges are matchRanges on the original text, on both backends)', async () => {
    expect((await fts('cafe')).size).toBeGreaterThan(0);
    expect(snippet('cafe', [['question', 'Café au lait']])).toEqual({
      field: 'question',
      text: 'Café au lait',
      highlights: [[0, 4]],
    });
    const text = 'Café au lait';
    expect(matchRanges(text, foldTokens('cafe')).map(([a, b]) => text.slice(a, b))).toEqual([
      'Café',
    ]);
  });

  it('ranks by occurrences over the square root of length, like bm25 at the top for a content word', async () => {
    /** Of the rows both find, how many of the first five the two rankings share. */
    const overlap = async (q: string) => {
      const f = ftsRowids('readings_fts', q);
      const bm25 = new Map(
        f
          ? (await db.rawRows<{ rowid: number; rank: number }>(f.sql)).map((r) => [
              r.rowid - 1,
              r.rank,
            ])
          : [],
      );
      const toks = foldTokens(q);
      const both = [...byFold(q)].filter((i) => bm25.has(i));
      const score = (i: number) => searchScore(folded[i] ?? '', toks);
      const ours = [...both].sort((x, y) => score(y) - score(x) || x - y).slice(0, 5);
      const theirs = [...both].sort((x, y) => (bm25.get(x) ?? 0) - (bm25.get(y) ?? 0) || x - y);
      return [ours.filter((i) => theirs.slice(0, 5).includes(i)).length, Math.min(5, both.length)];
    };
    for (const q of [
      'moon',
      'lighthouse',
      'tarot',
      'strasse',
      '塔罗关',
      'the',
      'café',
      'ガイド',
      'οδοσ',
    ]) {
      const [shared, of] = await overlap(q);
      expect(of, q).toBeGreaterThan(0);
      expect(shared, q).toBe(of);
    }
    // No saturation and no idf: for a word in nearly every row, long rows that repeat it rank with the short ones.
    expect(await overlap('and')).toEqual([0, 5]);
  });
});

// The same queries on PostgreSQL 19 (builtin C.UTF-8 database): the folded corpus in a plain table, a token as
// `doc LIKE '%' || $1 || '%' ESCAPE '\'` (or, in the ADR-0140 shape, `strpos(doc, $1) > 0` below 3 code points),
// AND-ed; the same rows as the fold in TypeScript, with and without the pg_trgm GIN index. Needs a server: skipped
// unless SESHATLAS_TEST_DATABASE_URL is set; it creates its own database there and drops it.
const pgUrl = process.env.SESHATLAS_TEST_DATABASE_URL;

describe.skipIf(!pgUrl)('PostgreSQL LIKE on the folded doc (SESHATLAS_TEST_DATABASE_URL)', () => {
  it('finds exactly the rows the fold finds, by sequential scan and by trigram index', async () => {
    // db-access-ok: the ADR-0140 differential test drives its own scratch PostgreSQL database, not the app's Db
    const { default: pg } = await import('pg');
    const admin = new pg.Client({ connectionString: pgUrl });
    await admin.connect();
    const name = `seshatlas_fold_${process.pid}`;
    try {
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.query(
        `CREATE DATABASE "${name}" TEMPLATE template0 ENCODING 'UTF8' LOCALE_PROVIDER builtin BUILTIN_LOCALE 'C.UTF-8'`,
      );
      const url = new URL(pgUrl as string);
      url.pathname = `/${name}`;
      const c = new pg.Client({ connectionString: url.toString() });
      await c.connect();
      try {
        const version = await c.query<{ v: string }>(
          `SELECT current_setting('server_version') AS v`,
        );
        expect(version.rows[0]?.v).toMatch(/^19\./);
        await c.query('CREATE EXTENSION pg_trgm');
        const trgm = await c.query<{ n: number }>(`SELECT cardinality(show_trgm('灯塔项目')) AS n`);
        expect(trgm.rows[0]?.n).toBeGreaterThan(0); // Han characters make trigrams in this locale
        await c.query('CREATE TABLE search_readings (seq bigint PRIMARY KEY, doc text NOT NULL)');
        await c.query(
          'INSERT INTO search_readings (seq, doc) SELECT * FROM unnest($1::bigint[], $2::text[])',
          [folded.map((_, i) => i), folded],
        );
        // `like`: every token as LIKE. `contract`: the ADR-0140 shape, a token of 1-2 code points as strpos (the
        // trigram index cannot serve it, so no cached plan can pick a full index scan), 3+ as LIKE.
        const pgMatch = async (q: string, shape: 'like' | 'contract') => {
          const toks = foldTokens(q);
          if (!toks.length) return new Set<number>();
          const short = (t: string) => shape === 'contract' && [...t].length < 3;
          const where = toks.map((t, k) =>
            short(t)
              ? `strpos(doc, $${k + 1}) > 0`
              : `doc LIKE '%' || $${k + 1} || '%' ESCAPE '\\'`,
          );
          const r = await c.query<{ seq: string }>(
            `SELECT seq FROM search_readings WHERE ${where.join(' AND ')}`,
            toks.map((t) => (short(t) ? t : likePattern(t))),
          );
          return new Set(r.rows.map((x) => Number(x.seq)));
        };
        const differs = async (shape: 'like' | 'contract') => {
          const bad: string[] = [];
          for (const q of queries()) {
            const [a, b] = [await pgMatch(q, shape), byFold(q)];
            if (a.size !== b.size || [...a].some((i) => !b.has(i))) bad.push(q);
          }
          return bad;
        };
        expect(await differs('like')).toEqual([]);
        expect(await differs('contract')).toEqual([]);
        await c.query(
          'CREATE INDEX search_readings_doc_trgm ON search_readings USING gin (doc gin_trgm_ops)',
        );
        await c.query('ANALYZE search_readings');
        await c.query('SET enable_seqscan = off');
        const plan = async (where: string) => {
          const r = await c.query<{ 'QUERY PLAN': string }>(
            `EXPLAIN SELECT seq FROM search_readings WHERE ${where}`,
          );
          return r.rows.map((x) => x['QUERY PLAN']).join('\n');
        };
        expect(await plan(`doc LIKE '%' || 'tarot' || '%' ESCAPE '\\'`)).toContain(
          'search_readings_doc_trgm',
        );
        expect(await plan(`strpos(doc, '塔罗') > 0`)).not.toContain('search_readings_doc_trgm');
        expect(await differs('like')).toEqual([]);
        expect(await differs('contract')).toEqual([]);
      } finally {
        await c.end();
      }
    } finally {
      await admin.query(`DROP DATABASE IF EXISTS "${name}" WITH (FORCE)`);
      await admin.end();
    }
  }, 180_000);
});
