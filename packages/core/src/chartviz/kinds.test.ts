// The guard of the kinds registry (MM.D Wave 0, ADR-0132). It pins, VERBATIM, the six picture kinds and every closed list that
// existed before the registry (`kinds.ts`): it was written and run green against the OLD hand-written lists first, and it stays
// unchanged while the lists are derived. That is the proof that no expected value moved (contract 2.3). Do not edit an expected
// value here to make a build green: a changed value is a stop. A kind added LATER is a new row at the end of `KIND_ROWS`: every
// check below is about the six old kinds (their values, and that they stay first, in this order) and lets later rows follow. The same values are pinned on the server (`chart-style.test.ts`,
// `charts-export.test.ts`) and on the web (`export.test.ts`, `registration.test.ts`), where the three other lists live.
import { describe, expect, it } from 'vitest';
import {
  CHART_EXPORT_KINDS,
  CHART_EXPORT_OPTION_KEYS,
  CHART_PROVIDER_IDS,
  ChartExportBody,
  ChartExportOptions,
} from '../api/views/context.js';
import { PackId } from '../domain/common.js';
import { ChartRef, ExportRecord } from '../domain/export.js';
import { type ExportKind, exportStrings } from './export-strings.js';
import {
  BUILTIN_KINDS,
  byKind,
  isPackKind,
  KIND_ROWS,
  kindRow,
  PACK_KIND_MAX,
  PACK_KIND_PATTERN,
} from './kinds.js';
import { CHART_TERM_KINDS, CHART_TERMS } from './terms.js';

const OLD_KINDS = [
  'western',
  'ziwei',
  'bazi-pillars',
  'bazi-sky',
  'vedic-north',
  'vedic-south',
] as const;

// Compile-time: the six old members are all still members of the `ExportKind` union (a later row adds members).
const exportKindHoldsTheSix: (typeof OLD_KINDS)[number] extends ExportKind ? true : never = true;
const first = <T>(list: readonly T[]) => list.slice(0, OLD_KINDS.length);

describe('the six old picture kinds and the closed lists derived from them', () => {
  it('ExportKind holds the six, and the header names of every language are keyed by them, in this order', () => {
    expect(exportKindHoldsTheSix).toBe(true);
    for (const language of ['en', 'zh-CN', 'zh-TW'] as const)
      expect(first(Object.keys(exportStrings(language).header.kinds)), language).toEqual([
        ...OLD_KINDS,
      ]);
  });

  it('CHART_EXPORT_KINDS starts with the six, in this order', () => {
    expect(first(CHART_EXPORT_KINDS)).toEqual([...OLD_KINDS]);
  });

  it('the options of each of the six pictures are these keys, in this order', () => {
    expect(CHART_EXPORT_OPTION_KEYS).toMatchObject({
      western: ['density', 'layers'],
      ziwei: ['density', 'period', 'layout', 'gods', 'fly_from'],
      'bazi-pillars': ['density', 'order'],
      'bazi-sky': ['density'],
      // V-3 added the option `division` to the two squares: an addition to the list, nothing removed or reordered.
      'vedic-north': ['density', 'division'],
      'vedic-south': ['density', 'division'],
    });
    expect(first(Object.keys(CHART_EXPORT_OPTION_KEYS))).toEqual([...OLD_KINDS]);
  });

  it('CHART_TERM_KINDS starts with the six, in this order, and CHART_TERMS holds a row for each', () => {
    expect(first(CHART_TERM_KINDS)).toEqual([...OLD_KINDS]);
    expect(first(Object.keys(CHART_TERMS))).toEqual([...OLD_KINDS]);
  });

  // Flipped with the phase 3 widening (ADR-0134 item 1, owner-approved 2026-11-30): the six kinds are unchanged, and a valid pack kind id is
  // now accepted too (was refused). Everything else is still refused.
  it('the export request names the six kinds or a valid pack kind id (a provider id and any other word are refused)', () => {
    const body = (chart: string) =>
      ChartExportBody.safeParse({
        chart,
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: '2026-06-15',
      });
    for (const kind of OLD_KINDS) expect(body(kind).success, kind).toBe(true);
    for (const ok of ['pack:kwongtn/demo/ring', 'pack:demo/ring', 'pack:a1/x-1'])
      expect(body(ok).success, ok).toBe(true);
    for (const wrong of [
      'vedic',
      'western-astrology',
      'bazi',
      '',
      'pack:Demo/ring',
      'pack:demo',
      'pack:demo/ring/',
      `pack:${'a'.repeat(40)}/${'b'.repeat(19)}`, // 65 characters
    ])
      expect(body(wrong).success, wrong).toBe(false);
  });

  it('a stored record names one of the six, or none (a copy), and refuses a word that is no kind', () => {
    const rec = (over: object) =>
      ChartRef.safeParse({
        kind: 'entity_chart',
        providers: ['bazi'],
        as_of: '2026-06-15',
        language: 'en',
        ...over,
      });
    expect(rec({}).success).toBe(true);
    for (const view of OLD_KINDS) expect(rec({ view, format: 'svg' }).success, view).toBe(true);
    for (const view of ['vedic', 'bazi', 'Western', 'mesoamerican-birth-nope'])
      expect(rec({ view }).success, view).toBe(false);
  });
});

// ---- The registry itself (added with `kinds.ts`; the block above was written first and has not changed) ----

/** The six rows as the closed lists held them before the registry: every field of every row, verbatim. */
const OLD_ROWS = {
  western: {
    family: 'western',
    providers: ['western-astrology'],
    options: ['density', 'layers'],
    filePrefix: 'western-wheel',
    printWord: 'western',
    tab: 'western-astrology',
  },
  ziwei: {
    family: 'ziwei',
    providers: ['ziwei'],
    options: ['density', 'period', 'layout', 'gods', 'fly_from'],
    filePrefix: 'ziwei-chart',
    printWord: 'ziwei',
    tab: 'ziwei',
  },
  'bazi-pillars': {
    family: 'bazi',
    providers: ['bazi'],
    options: ['density', 'order'],
    filePrefix: 'bazi-pillars',
    printWord: 'bazi',
    tab: 'bazi',
  },
  'bazi-sky': {
    family: 'bazi',
    providers: ['bazi', 'western-astrology'],
    options: ['density'],
    filePrefix: 'bazi-sky',
    printWord: 'bazi',
    tab: 'bazi',
  },
  'vedic-north': {
    family: 'vedic',
    providers: ['vedic'],
    // V-3 added `division` (an addition: the old key and its place are as they were).
    options: ['density', 'division'],
    filePrefix: 'vedic-north',
    printWord: 'vedic',
    tab: 'vedic',
  },
  'vedic-south': {
    family: 'vedic',
    providers: ['vedic'],
    // V-3 added `division` (an addition: the old key and its place are as they were).
    options: ['density', 'division'],
    filePrefix: 'vedic-south',
    printWord: 'vedic',
    tab: 'vedic',
  },
} as const;

describe('the registry rows (kinds.ts)', () => {
  it('start with the six old kinds, in order, and hold their per-kind values verbatim', () => {
    expect(first(KIND_ROWS.map((r) => r.id))).toEqual([...OLD_KINDS]);
    for (const row of first(KIND_ROWS)) {
      const old = OLD_ROWS[row.id as keyof typeof OLD_ROWS];
      expect(
        {
          family: row.family,
          providers: [...row.providers],
          options: [...row.options],
          filePrefix: row.filePrefix,
          printWord: row.printWord,
          tab: row.tab,
        },
        row.id,
      ).toEqual({ ...old, providers: [...old.providers], options: [...old.options] });
      expect(row.source, row.id).toBe('builtin');
      expect('termKind' in row && row.termKind, `${row.id} term kind`).toBe(true);
      expect(row.labelKey, `${row.id} label key`).toBe(`charts.export.kind.${row.id}`);
    }
  });

  it('every built-in kind has exactly one row and a typed lookup finds it (a pack kind and a stray word have none)', () => {
    expect(first(BUILTIN_KINDS)).toEqual([...OLD_KINDS]);
    expect(new Set(BUILTIN_KINDS).size).toBe(KIND_ROWS.length);
    for (const kind of BUILTIN_KINDS) expect(kindRow(kind).id).toBe(kind);
    expect(kindRow('pack:kwongtn/demo/ring')).toBeNull();
    expect(kindRow('vedic')).toBeNull();
    expect(kindRow('__proto__')).toBeNull();
    expect(Object.keys(byKind((r) => r.filePrefix))).toEqual([...BUILTIN_KINDS]);
  });

  it('each row is well formed: known providers, tab and option keys, a slug for the file, one print word per tab', () => {
    const optionKeys = Object.keys(ChartExportOptions.shape);
    const wordOfTab = new Map<string, string>();
    for (const r of KIND_ROWS) {
      expect(r.providers.length, r.id).toBeGreaterThan(0);
      for (const p of r.providers) expect(CHART_PROVIDER_IDS, `${r.id} provider`).toContain(p);
      expect(CHART_PROVIDER_IDS, `${r.id} tab`).toContain(r.tab);
      for (const o of r.options) expect(optionKeys, `${r.id} option ${o}`).toContain(o);
      expect(r.filePrefix, r.id).toMatch(/^[a-z0-9][a-z0-9-]*$/);
      expect(r.printWord, r.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(wordOfTab.get(r.tab) ?? r.printWord, `${r.id}: the print word of its tab`).toBe(
        r.printWord,
      );
      wordOfTab.set(r.tab, r.printWord);
    }
    const words = [...wordOfTab.values()];
    expect(new Set(words).size, 'two tabs share a print word').toBe(words.length);
  });

  it('the lists derived from it are the rows: the request, the options, the term kinds, the header names', () => {
    expect([...CHART_EXPORT_KINDS]).toEqual(KIND_ROWS.map((r) => r.id));
    for (const r of KIND_ROWS)
      expect([...CHART_EXPORT_OPTION_KEYS[r.id]], r.id).toEqual([...r.options]);
    expect([...CHART_TERM_KINDS]).toEqual(
      KIND_ROWS.filter((r) => 'termKind' in r).map((r) => r.id),
    );
    for (const language of ['en', 'zh-CN', 'zh-TW'] as const)
      for (const r of KIND_ROWS)
        expect(exportStrings(language).header.kinds[r.id], `${language} ${r.id}`).toBeTruthy();
  });
});

describe('a pack kind id', () => {
  const longName = 'b'.repeat(18);
  it('is `pack:<pack id>/<name>`, and the last slash splits the name off', () => {
    for (const ok of [
      'pack:demo-pack/ring',
      'pack:ab/c',
      'pack:a1/x-1',
      'pack:kwongtn/demo/ring',
      `pack:${'a'.repeat(40)}/${longName}`, // exactly 64 characters
    ]) {
      expect(isPackKind(ok), ok).toBe(true);
      expect(PACK_KIND_PATTERN.test(ok), ok).toBe(true);
    }
    expect(PACK_KIND_PATTERN.exec('pack:demo/ring')?.slice(1)).toEqual(['demo', 'ring']);
    expect(PACK_KIND_PATTERN.exec('pack:kwongtn/demo/ring')?.slice(1)).toEqual([
      'kwongtn/demo',
      'ring',
    ]);
  });

  it('refuses upper case, a wrong number of slashes, a word that is not a name, and anything over 64 characters', () => {
    expect(`pack:${'a'.repeat(40)}/${longName}`).toHaveLength(PACK_KIND_MAX);
    for (const bad of [
      'pack:Demo/ring', // upper case in the pack id
      'pack:demo/Ring', // upper case in the name
      'pack:demo', // no name
      'pack:demo/', // an empty name
      'pack:/ring', // an empty pack id
      'pack:demo//ring', // an empty segment
      'pack:a/b/c/d', // three slashes
      'pack:a/ring', // a pack id has at least two characters
      'pack:-ab/ring',
      'pack:demo/1ring', // a name starts with a letter
      'pack:demo/ring_two',
      'pack:demo/ring/',
      `pack:${'a'.repeat(40)}/${longName}b`, // 65 characters
      `pack:${'a'.repeat(63)}/${'b'.repeat(40)}`, // each part fits its own limit, the whole does not
      'pack:',
      'pack:/',
      'pack',
      '',
      ' pack:demo/ring',
      'pack:demo/ring ',
      'pack:demo/ring\n', // a trailing newline
      'PACK:demo/ring',
      'pack:../ring', // a traversal
      'pack:demo/..',
      'pack:a/../b',
      'pack:demo/ring/../x',
      'pack:%2e%2e/ring',
      'pack:demo/ring\0',
      'vedic-north',
    ]) {
      expect(isPackKind(bad), JSON.stringify(bad)).toBe(false);
      expect(PACK_KIND_PATTERN.test(bad), JSON.stringify(bad)).toBe(false);
    }
    for (const notText of [null, undefined, 7, {}, ['pack:demo/ring']])
      expect(isPackKind(notText)).toBe(false);
  });

  it('takes the pack id of a method pack (domain/common.ts PackId), so the two cannot drift apart', () => {
    for (const id of [
      'kwongtn/demo',
      'demo',
      'a',
      'ab',
      'Ab',
      '-ab',
      'ab-',
      'a-b',
      '9-9',
      'a/b/c',
      'a//b',
      '/ab',
      'ab/',
      'x'.repeat(50),
    ])
      expect(isPackKind(`pack:${id}/ring`), id).toBe(PackId.safeParse(id).success);
  });

  it('is not a built-in kind, and the request names a built-in kind or a pack kind (flipped, ADR-0134 item 1)', () => {
    expect(isPackKind('western')).toBe(false);
    const body = (chart: string) =>
      ChartExportBody.safeParse({
        chart,
        format: 'svg',
        theme: 'light',
        header: 'minimal',
        as_of: '2026-06-15',
      }).success;
    expect(body('pack:kwongtn/demo/ring')).toBe(true);
    expect(body('western')).toBe(true);
    expect(body('pack:demo')).toBe(false);
  });
});

describe('ChartRef, widened once (view and pack together)', () => {
  const base = { kind: 'entity_chart', providers: ['vedic'], as_of: '2026-06-15', language: 'en' };
  const pack = { id: 'kwongtn/demo', version: '1.2.0-rc.1+b5', hash: `sha256:${'a'.repeat(64)}` };

  it('parses a pack kind with the pack that drew it, and keeps both', () => {
    const r = ChartRef.parse({ ...base, format: 'svg', view: 'pack:kwongtn/demo/ring', pack });
    expect(r.view).toBe('pack:kwongtn/demo/ring');
    expect(r.pack).toEqual(pack);
    // The hash is optional, and so is each field on its own (no rule couples them).
    expect(
      ChartRef.safeParse({
        ...base,
        view: 'pack:demo/ring',
        pack: { id: 'demo', version: '1.0.0' },
      }).success,
    ).toBe(true);
    expect(ChartRef.safeParse({ ...base, view: 'pack:demo/ring' }).success).toBe(true);
    expect(ChartRef.safeParse({ ...base, pack }).success).toBe(true);
    expect(ChartRef.safeParse({ ...base, view: 'western', pack }).success).toBe(true);
  });

  it('is still strict: a bad pack kind, a bad pack, an extra key or a wrong hash is refused', () => {
    for (const over of [
      { view: 'pack:Demo/ring' },
      { view: 'pack:demo' },
      { view: 'mesoamerican-birth-nope' },
      { pack: { id: 'demo' } }, // a version is required
      { pack: { version: '1.0.0' } },
      { pack: { id: 'demo', version: '1.0' } }, // not SemVer
      { pack: { id: 'Demo', version: '1.0.0' } },
      { pack: { id: 'demo', version: '1.0.0', hash: 'abc' } },
      { pack: { id: 'demo', version: '1.0.0', hash: 'a'.repeat(64) } }, // no `sha256:`
      { pack: { id: 'demo', version: '1.0.0', note: 'x' } }, // an unknown key
      { pack: 'demo@1.0.0' },
      { unknown_key: 1 },
    ])
      expect(ChartRef.safeParse({ ...base, ...over }).success, JSON.stringify(over)).toBe(false);
  });

  it('still parses a record of the older shape (no pack, a built-in view, or no view at all)', () => {
    expect(ChartRef.safeParse(base).success).toBe(true);
    expect(
      ChartRef.safeParse({
        ...base,
        view: 'vedic-south',
        format: 'png',
        text_mode: 'outlined',
        theme: 'print',
        header: 'full',
        style: 'default',
      }).success,
    ).toBe(true);
  });

  it('a stored export record with a pack view parses (the listing of records must not fail)', () => {
    const rec = {
      id: '0198a2b6-7f3c-7a52-9d1e-3b6c2f4a8e10',
      reading_id: null,
      reading_revision: null,
      entity_ids: ['0198a2b6-7f3c-7a52-9d1e-3b6c2f4a8e11'],
      variant: 'minimal',
      redaction_profile: 'none',
      destination: 'file',
      bundle_hash: `sha256:${'b'.repeat(64)}`,
      bytes: 10,
      prompt_ref: null,
      chart_ref: { ...base, format: 'svg', view: 'pack:kwongtn/demo/ring', pack },
      created_at: '2026-11-29T10:00:00+08:00',
    };
    expect(ExportRecord.safeParse(rec).success).toBe(true);
  });
});
