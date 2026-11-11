// The MRE boundary rules as executable checks (docs/handoffs/mre-contracts.md section 11, brief X1): P7 the isomorphic core,
// P1 nothing random, P2 the app computes and never interprets, P10 no agent path to a case. Plain text scans on purpose:
// a rule that lives only in a review is not a rule. This file reads the source tree with node:fs, so it is the one exemption.
import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { mcpRoutes } from '../api/routes-mcp.js';
import { rectifyRoutes } from '../api/routes-rectify.js';
import { p2Findings } from '../guides/p2.js';

const HERE = new URL('.', import.meta.url);
const THIS_FILE = 'boundary.test.ts';

/** Every .ts file under rectify/ except this one, relative paths, sorted. */
const SRC = readdirSync(HERE, { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.ts') && f !== THIS_FILE)
  .sort()
  .map((file) => ({ file, text: readFileSync(new URL(file, HERE), 'utf8') }));

const RULES = {
  // P7: the same files run in a Web Worker, a worker_threads worker and the web app.
  node: /['"](?:node:[\w/]+|@seshatlas\/core\/node|fs|crypto|worker_threads|child_process|perf_hooks)['"]/,
  // P7: time is an argument. A wall-clock read is Date.now(), new Date() with no argument, or performance.now().
  clock: /\bDate\.now\s*\(|\bnew\s+Date\s*\(\s*\)|\bperformance\.now\s*\(/,
  // P7: Intl only in civil/, the one place that owns zone rules.
  intl: /\bIntl\s*\./,
  // P1: nothing draws, shuffles or picks. Hashing is @noble/hashes. (The randomness guard scans the whole repo; this is the rectify/ copy.)
  random:
    /\bMath\.random\s*\(|\.random\s*\(|\bcrypto\s*\.|\bgetRandomValues\b|\brandomUUID\b|\bexport\s+(?:const|function)\s+(?:draw|shuffle|pick|random)\b/,
};

/** Files allowed to read the clock: the injected-clock sites, and kernel timing budgets in tests (no production code reads it). */
const CLOCK_SITES = [
  'estimate/benchmark.test.ts', // hands `() => performance.now()` to runBenchmark and measureChartMs
  'estimate/reference.test.ts', // hands the same clock to the reference runs
  'angles/angles.test.ts', // times one kernel against a budget
  'pillars/segment.test.ts', // times one kernel against a budget
];

const files = (rule: RegExp, allowed: readonly string[] = []) =>
  SRC.filter((s) => rule.test(s.text) && !allowed.includes(s.file)).map((s) => s.file);

describe('P7 the isomorphic core', () => {
  it('reads the whole rectify/ tree', () => {
    expect(SRC.length).toBeGreaterThan(40);
    expect(SRC.map((s) => s.file)).toContain('civil/civil.ts');
  });

  it('imports no node: module and nothing from @seshatlas/core/node', () => {
    expect(files(RULES.node)).toEqual([]);
  });

  it('reads no wall clock outside the listed sites, and each listed site still does', () => {
    expect(files(RULES.clock, CLOCK_SITES)).toEqual([]);
    for (const site of CLOCK_SITES) {
      const s = SRC.find((x) => x.file === site);
      expect(s && RULES.clock.test(s.text), `${site} no longer reads the clock`).toBe(true);
    }
  });

  it('uses Intl only in civil/', () => {
    expect(files(RULES.intl).filter((f) => !f.startsWith('civil/'))).toEqual([]);
  });
});

describe('P1 nothing draws, shuffles or picks', () => {
  it('uses no random source under rectify/', () => {
    expect(files(RULES.random)).toEqual([]);
  });
});

describe('the rules catch what they name and pass their neighbours', () => {
  it('clock, Intl and node patterns, and a seeded generator is not randomness', () => {
    expect(RULES.clock.test('const t = Date.now();')).toBe(true);
    expect(RULES.clock.test('const d = new Date();')).toBe(true);
    expect(RULES.clock.test('const d = new Date(ms);')).toBe(false);
    expect(RULES.intl.test('new Intl.DateTimeFormat()')).toBe(true);
    expect(RULES.intl.test('// Intl belongs in civil/')).toBe(false);
    expect(RULES.node.test("import { readFileSync } from 'node:fs';")).toBe(true);
    expect(RULES.node.test("import { x } from '@seshatlas/core/node';")).toBe(true);
    expect(RULES.node.test("import { x } from './node-ish.js';")).toBe(false);
    expect(RULES.random.test('const x = mulberry32(seed)();')).toBe(false);
  });
});

// P10: a case is written by a person in a cookie session. Nothing an agent can call reaches it.
const CASE_WORD = /rectif|reverse.?engineer|\bcases?\b/i;

describe('P10 no agent path to a case', () => {
  it('every rectify route is cookie-session only (no bearer token reaches it)', () => {
    for (const [key, spec] of Object.entries(rectifyRoutes)) expect(spec.auth, key).toBe('session');
  });

  it('no MCP route is about a case or rectification', () => {
    expect(Object.keys(mcpRoutes).filter((k) => CASE_WORD.test(k))).toEqual([]);
  });

  it('no MCP tool or resource is named for a case or rectification', () => {
    const names = ['tools.ts', 'resources.ts'].flatMap((f) =>
      [
        ...readFileSync(new URL(`../../../mcp/src/${f}`, import.meta.url), 'utf8').matchAll(
          /\bname:\s*'([^']+)'/g,
        ),
      ].map((m) => m[1] ?? ''),
    );
    expect(names.length).toBeGreaterThan(5);
    expect(names.filter((n) => CASE_WORD.test(n))).toEqual([]);
  });
});

// P2: the app computes and never says what an event, a house, a palace or a 十神 means (contract section 11.2).
type Prose = { where: string; locale: string; text: string };
const LOCALES = ['en', 'zh-CN', 'zh-TW'];
const PROSE_KEYS = new Set(['text', 'why', 'help']);

/** Event or house words, and the verbs that would turn a sentence with one of them into a meaning. */
const DENY = {
  en: {
    subject:
      /\b(?:houses?|palaces?|marriage|married|divorce|career|child|children|illness|death|accidents?|travel|spouse|parents?|father|mother|siblings?|wealth)\b/i,
    verb: /\b(?:means?|signif(?:y|ies)|indicates?|stands? for|represents?|governs?|implies|suggests?|symboli[sz]es?|denotes?|reveals?|predicts?|foretells?|points? to)\b/i,
  },
  zh: {
    subject:
      /宫|宮|迁移|遷移|官禄|官祿|夫妻|子女|财帛|財帛|疾厄|田宅|兄弟|父母|福德|奴仆|僕役|交友|事业|事業|婚姻|结婚|結婚|十神|比肩|劫财|劫財|食神|伤官|傷官|正财|正財|偏财|偏財|正官|七杀|七殺|正印|偏印/,
    verb: /代表|象征|象徵|意味|预示|預示|暗示|显示|顯示|表示/,
  },
};

/** P2 problems in one string: the word lint (`p2Findings`) and a sentence pairing a subject with a meaning verb. */
function p2Problems(p: Prose): string[] {
  const deny = p.locale.startsWith('zh') ? DENY.zh : DENY.en;
  const lint = p2Findings(p.text, p.locale).map((f) => `${f.category}: ${f.word}`);
  const pairs = p.text
    .split(/[.!?;\n。！？；]/)
    .filter((s) => deny.subject.test(s) && deny.verb.test(s))
    .map((s) => `event or house with a meaning verb: "${s.trim()}"`);
  return [...lint, ...pairs].map((x) => `${p.where} [${p.locale}] ${x}`);
}

/**
 * The string values of one catalog file, read as text: `'key': 'value',` entries (a value may sit on the line after its key).
 * The key count must match the entries read, so a value this reader cannot read fails the test instead of being skipped.
 */
function catalogEntries(src: string, file: string): [string, string][] {
  const keys = src.match(/^\s*'[\w.-]+':/gm)?.length ?? 0;
  const entries = [...src.matchAll(/^\s*'([\w.-]+)':\s*'((?:[^'\\\n]|\\.)*)',?\s*$/gm)].map(
    (m): [string, string] => [m[1] ?? '', m[2] ?? ''],
  );
  if (entries.length !== keys) throw new Error(`${file}: a value this reader cannot read`);
  return entries;
}

/** Every string a person reads in the rectify areas: the web catalogs (each rectify* file that exists) and the built-in packs. */
function prose(): Prose[] {
  const out: Prose[] = [];
  const i18n = new URL('../../../../apps/web/src/lib/i18n/', import.meta.url);
  for (const locale of LOCALES) {
    for (const file of readdirSync(new URL(`${locale}/`, i18n), { encoding: 'utf8' })) {
      if (!file.startsWith('rectify') || !file.endsWith('.ts')) continue;
      const src = readFileSync(new URL(`${locale}/${file}`, i18n), 'utf8');
      for (const [key, text] of catalogEntries(src, file))
        out.push({ where: `catalog ${file} ${key}`, locale, text });
    }
  }
  const packs = new URL('../../../packs/methods/', import.meta.url);
  for (const dir of readdirSync(packs, { encoding: 'utf8' })) {
    if (!dir.startsWith('rectification')) continue;
    for (const file of readdirSync(new URL(`${dir}/`, packs), { encoding: 'utf8' }))
      if (file.endsWith('.yaml'))
        collect(
          parse(readFileSync(new URL(`${dir}/${file}`, packs), 'utf8')),
          `${dir}/${file}`,
          out,
        );
  }
  return out;
}

/** Collects the locale strings under the keys `text`, `why` and `help` of a parsed pack file. */
function collect(node: unknown, where: string, out: Prose[]): void {
  if (Array.isArray(node)) {
    for (const [i, n] of node.entries()) collect(n, `${where}[${i}]`, out);
    return;
  }
  if (!node || typeof node !== 'object') return;
  for (const [key, value] of Object.entries(node)) {
    if (PROSE_KEYS.has(key) && value && typeof value === 'object') {
      for (const [locale, text] of Object.entries(value))
        if (typeof text === 'string') out.push({ where: `${where}.${key}`, locale, text });
    } else collect(value, `${where}.${key}`, out);
  }
}

describe('P2 the app computes and never interprets', () => {
  it('no string a person reads says what a house, a palace or an event means', async () => {
    const all = prose();
    expect(all.length).toBeGreaterThan(0);
    expect(all.flatMap(p2Problems)).toEqual([]);
  });

  it('the deny-list catches a meaning and passes arithmetic', () => {
    const en = (text: string) => p2Problems({ where: 'x', locale: 'en', text });
    const zh = (text: string) => p2Problems({ where: 'x', locale: 'zh-CN', text });
    expect(en('The seventh house means marriage.')).toHaveLength(1);
    expect(en('The seventh house is shown on the clock.')).toEqual([]);
    expect(zh('命宫代表性格。')).toHaveLength(1);
    expect(zh('一年为 365 天，十年约 3,650 天。')).toEqual([]);
  });
});
