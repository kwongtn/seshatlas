// Structure of the built-in `hebrew-default` pack (MM.3b, SPEC 12.8 and 12.10): the shape the parser reads, the counts the calendar
// fixes, the 72 roots recomputed from Exodus 14:19-21, every table and school citing a source, names only (no meaning, virtue,
// psalm or domain for any number or name), and the P2 word lists over every string. The pack is data: the calendar rule is code.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { p2Findings, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { methodsDir } from './index';

const dir = join(methodsDir, 'hebrew-default');
type Obj = Record<string, unknown>;
const load = (f: string) => parse(readFileSync(join(dir, f), 'utf8')) as Obj;
const method = load('method.yaml');
const months = load('months.yaml');
const omer = load('omer.yaml');
const angels = load('angels.yaml');
const schools = load('schools.yaml');

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const LETTERS = /^[א-ת]+$/u; // Hebrew letters only (no points, no punctuation)
const MEDIAL = /^[^ךםןףץ]+$/u; // no final form: the roots read final letters as medial
const HEBREW_NAME = /^[א-ת׳ ]+$/u; // letters, the geresh and a space ("אדר א׳")
const rows = (v: unknown) => Object.entries(v as Record<string, Obj>);
const table = (doc: Obj) => (doc.tables as Record<string, Obj>).default as Obj;
const hasSource = (o: Obj) =>
  typeof o.source === 'string' && o.source.length > 0 && o.source.length <= 600;

// Exodus 14:19, 14:20 and 14:21 (Westminster Leningrad Codex, letters only, 72 each).
const V19 = 'ויסעמלאךהאלהיםההלךלפנימחנהישראלוילךמאחריהםויסעעמודהענןמפניהםויעמדמאחריהם';
const V20 = 'ויבאביןמחנהמצריםוביןמחנהישראלויהיהענןוהחשךויאראתהלילהולאקרבזהאלזהכלהלילה';
const V21 = 'ויטמשהאתידועלהיםויולךיהוהאתהיםברוחקדיםעזהכלהלילהוישםאתהיםלחרבהויבקעוהמים';
const FINAL: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
const medial = (c: string) => FINAL[c] ?? c;
/** Root n: letter n of the first verse, letter n of the second counted from the end, letter n of the third. */
const derivedRoots = () => {
  const a = [...V19];
  const b = [...V20].reverse();
  const c = [...V21];
  return a.map((_, i) => medial(a[i] ?? '') + medial(b[i] ?? '') + medial(c[i] ?? ''));
};

const monthTable = table(months);
const monthRows = monthTable.months as Record<string, { name: Record<string, string> }>;
const order = monthTable.order as { common: string[]; leap: string[] };
const omerTable = table(omer);
const sefirot = omerTable.sefirot as Record<string, { name: Record<string, string> }>;
const weeks = omerTable.weeks as string[][];
const angelList = table(angels).angels as {
  n: number;
  root: string;
  suffix: string;
  agrippa: string;
}[];

describe('hebrew-default pack', () => {
  it('is a built-in chart method for the hebrew adapter, CC0, with its four data files', () => {
    expect(method).toMatchObject({
      id: 'hebrew-default',
      publisher: 'builtin',
      adapter: 'hebrew',
      input_kind: 'chart',
      license: { spdx: 'CC0-1.0' },
    });
    expect([...(method.data as string[])].sort()).toEqual([
      './angels.yaml',
      './months.yaml',
      './omer.yaml',
      './schools.yaml',
    ]);
  });

  it('has the fourteen month keys with an English and a Hebrew name each', () => {
    expect(Object.keys(monthRows)).toEqual([
      ...'tishri heshvan kislev tevet shevat adar adar-i adar-ii nisan iyar sivan tammuz av elul'.split(
        ' ',
      ),
    ]);
    for (const [k, m] of Object.entries(monthRows)) {
      expect(k).toMatch(ID);
      expect(Object.keys(m.name).sort(), k).toEqual(['en', 'he']);
      expect(m.name.he, k).toMatch(HEBREW_NAME);
    }
    expect(monthRows['adar-i']?.name.en).toBe('Adar I');
    expect(monthRows['adar-ii']?.name.en).toBe('Adar II');
  });

  it('orders the 12 months of a common year (adar) and the 13 of a leap year (adar-i and adar-ii)', () => {
    expect(Object.keys(order)).toEqual(['common', 'leap']);
    expect(order.common).toHaveLength(12);
    expect(order.leap).toHaveLength(13);
    for (const list of [order.common, order.leap]) {
      expect(new Set(list).size).toBe(list.length);
      expect(list[0]).toBe('tishri');
      expect(list.at(-1)).toBe('elul');
      for (const k of list) expect(Object.hasOwn(monthRows, k), k).toBe(true);
    }
    expect(order.common).toContain('adar');
    expect(order.common).not.toContain('adar-i');
    expect(order.common).not.toContain('adar-ii');
    expect(order.leap).not.toContain('adar');
    expect(order.leap.indexOf('adar-ii')).toBe(order.leap.indexOf('adar-i') + 1);
    // The two orders differ only in the Adar months, so every other month keeps its place relative to Nisan and Shevat.
    expect(order.leap.filter((k) => !k.startsWith('adar'))).toEqual(
      order.common.filter((k) => k !== 'adar'),
    );
    // The union of the two orders is the fourteen keys.
    expect(new Set([...order.common, ...order.leap]).size).toBe(14);
  });

  it('starts the Omer count on 16 Nisan and names the seven sefirot in English and Hebrew', () => {
    expect(omerTable.first).toEqual({ month: 'nisan', day: 16 });
    expect(Object.keys(sefirot)).toEqual([
      'hesed',
      'gevurah',
      'tiferet',
      'netzach',
      'hod',
      'yesod',
      'malkhut',
    ]);
    for (const [k, s] of Object.entries(sefirot)) {
      expect(k).toMatch(ID);
      expect(Object.keys(s.name).sort(), k).toEqual(['en', 'he']);
      expect(s.name.he, k).toMatch(HEBREW_NAME);
    }
  });

  it('has a 7 by 7 table of 49 different pairings, the inner sefirah she-be the outer one', () => {
    expect(weeks).toHaveLength(7);
    const keys = Object.keys(sefirot);
    weeks.forEach((week, w) => {
      expect(week).toHaveLength(7);
      week.forEach((cell, d) => {
        expect(cell).toBe(`${keys[d]}-she-be-${keys[w]}`);
        expect(cell).toMatch(ID);
      });
    });
    expect(new Set(weeks.flat()).size).toBe(49);
  });

  it('has 72 names in order, each a three-letter root of Hebrew letters, an ending and a Latin spelling', () => {
    expect(angelList).toHaveLength(72);
    angelList.forEach((a, i) => {
      expect(Object.keys(a).sort(), `n ${i + 1}`).toEqual(['agrippa', 'n', 'root', 'suffix']);
      expect(a.n).toBe(i + 1);
      expect(a.root, `n ${a.n}`).toMatch(LETTERS);
      expect(a.root, `n ${a.n}`).toMatch(MEDIAL);
      expect([...a.root], `n ${a.n}`).toHaveLength(3);
      expect(['יה', 'אל'], `n ${a.n}`).toContain(a.suffix);
      expect(a.agrippa, `n ${a.n}`).toMatch(/^[A-Z][a-z]+$/);
      // The Latin spelling ends as the Hebrew ending does: -iah for yod-he, -el for aleph-lamed.
      expect(a.agrippa.endsWith(a.suffix === 'יה' ? 'iah' : 'el'), `n ${a.n}`).toBe(true);
    });
    expect(angelList.filter((a) => a.suffix === 'יה')).toHaveLength(32);
    expect(angelList.filter((a) => a.suffix === 'אל')).toHaveLength(40);
    expect(new Set(angelList.map((a) => a.agrippa.toLowerCase())).size).toBe(72);
  });

  it('recomputes every root from the three verses of Exodus 14:19-21', () => {
    for (const v of [V19, V20, V21]) {
      expect([...v]).toHaveLength(72);
      expect(v).toMatch(LETTERS);
    }
    const roots = derivedRoots();
    expect(roots).toHaveLength(72);
    expect(angelList.map((a) => a.root)).toEqual(roots);
  });

  it('keeps the three roots that occur twice (1 and 49, 11 and 17, 14 and 55), so no key can be made from a Hebrew name', () => {
    const at = (r: string) => angelList.filter((a) => a.root === r).map((a) => a.n);
    expect(at(angelList[0]?.root ?? '')).toEqual([1, 49]);
    expect(at(angelList[10]?.root ?? '')).toEqual([11, 17]);
    expect(at(angelList[13]?.root ?? '')).toEqual([14, 55]);
    const repeated = angelList.filter(
      (a, i) => angelList.findIndex((b) => b.root === a.root) !== i,
    );
    expect(repeated.map((a) => a.n).sort((x, y) => x - y)).toEqual([17, 49, 55]);
  });

  it('has the two schools, the common one by default, each naming the three tables and fixing both conventions', () => {
    expect(schools.default).toBe('default');
    const list = schools.schools as Record<string, Obj>;
    expect(Object.keys(list)).toEqual(['default', 'quinaries']);
    const tables = { months: months.tables, omer: omer.tables, angels: angels.tables } as Record<
      string,
      Obj
    >;
    for (const [id, s] of Object.entries(list)) {
      for (const [ref, have] of Object.entries(tables))
        expect(Object.hasOwn(have, s[ref] as string), `${id}.${ref}`).toBe(true);
      expect(Object.keys(s.conventions as Obj).sort(), id).toEqual(['angel_dating', 'day_begins']);
    }
    expect(list.default?.conventions).toEqual({ day_begins: 'midnight', angel_dating: 'none' });
    expect(list.quinaries?.conventions).toEqual({
      day_begins: 'midnight',
      angel_dating: 'quinaries',
    });
  });

  it('has a source note on every table and every school, and valid ids', () => {
    for (const doc of [months, omer, angels])
      for (const [id, t] of rows(doc.tables)) {
        expect(id).toMatch(ID);
        expect(hasSource(t), id).toBe(true);
      }
    for (const [id, s] of rows(schools.schools)) {
      expect(id).toMatch(ID);
      expect(hasSource(s), `schools.${id}`).toBe(true);
    }
  });

  it('stores names only: no meaning, virtue, psalm, domain or gloss for any number or name', () => {
    const allowed: Record<string, string[]> = {
      months: ['name', 'source', 'months', 'order'],
      omer: ['name', 'source', 'first', 'sefirot', 'weeks'],
      angels: ['name', 'source', 'angels'],
    };
    for (const [file, doc] of Object.entries({ months, omer, angels }))
      expect(Object.keys(table(doc)).sort(), file).toEqual([...(allowed[file] ?? [])].sort());
    for (const m of Object.values(monthRows)) expect(Object.keys(m)).toEqual(['name']);
    for (const s of Object.values(sefirot)) expect(Object.keys(s)).toEqual(['name']);
  });

  it('passes the P2 word lists in every string (no second person, no prediction, no judgement)', () => {
    const found: string[] = [];
    const scan = (text: string, locale: string, where: string) => {
      for (const f of p2Findings(text, locale)) found.push(`${where}: ${f.category} "${f.word}"`);
    };
    const walk = (node: unknown, where: string): void => {
      if (typeof node === 'string') scan(node, 'en', where);
      if (typeof node !== 'object' || node === null) return;
      for (const [k, v] of Object.entries(node)) {
        const here = `${where}.${k}`;
        // `name` and `description` may be a table of locale -> text: the key is the locale.
        if ((k === 'name' || k === 'description') && typeof v === 'object' && v !== null)
          for (const [loc, text] of Object.entries(v)) scan(String(text), loc, `${here}.${loc}`);
        else walk(v, here);
      }
    };
    for (const [file, doc] of Object.entries({ method, months, omer, angels, schools }))
      walk(doc, file);
    expect(found).toEqual([]);
  });

  it('validates as a folder with zero errors and zero warnings (the engine validator)', async () => {
    const result = validatePack(await readPackDir(dir));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});
