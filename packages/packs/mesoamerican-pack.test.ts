// Structure of the built-in `mesoamerican-default` pack (MM.3a, SPEC 12.8 and 12.9): the shape the parser reads, the counts the
// calendars fix, every table and row citing a source, names only (no meaning, no name for any lord), and the P2 word lists over
// every string, and the Dreamspell file (R-3a4, ADR-0133). The pack is data: the cycle rules are code and are tested with the provider.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { p2Findings, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { methodsDir } from './index';

const dir = join(methodsDir, 'mesoamerican-default');
type Obj = Record<string, unknown>;
const load = (f: string) => parse(readFileSync(join(dir, f), 'utf8')) as Obj;
const method = load('method.yaml');
const signs = load('day-signs.yaml');
const haab = load('haab-months.yaml');
const lords = load('lords.yaml');
const schools = load('schools.yaml');
const dream = load('dreamspell.yaml');

const ID = /^[a-z][a-z0-9-]{0,39}$/;
const PLAIN = /^[^\p{C}\p{Z}|`<>]+$/u; // the parser's rule for a short name: no space, no table or tag characters
const rows = (v: unknown) => Object.entries(v as Record<string, Obj>);
const table = (doc: Obj, id: string) => (doc.tables as Record<string, Obj>)[id] as Obj;
const mayaSigns = table(signs, 'default').maya as Obj[];
const nahuatlSigns = table(signs, 'default').nahuatl as Obj[];
const months = table(haab, 'default').months as Obj[];
const lordList = table(lords, 'maya').lords as Obj[];
const hasSource = (o: Obj) =>
  typeof o.source === 'string' && o.source.length > 0 && o.source.length <= 600;

describe('mesoamerican-default pack', () => {
  it('is a built-in chart method for the mesoamerican adapter, CC0, with its five data files', () => {
    expect(method).toMatchObject({
      id: 'mesoamerican-default',
      publisher: 'builtin',
      adapter: 'mesoamerican',
      input_kind: 'chart',
      license: { spdx: 'CC0-1.0' },
    });
    expect([...(method.data as string[])].sort()).toEqual([
      './day-signs.yaml',
      './dreamspell.yaml', // ADR-0133: the file of R-3a4 joins the four
      './haab-months.yaml',
      './lords.yaml',
      './schools.yaml',
    ]);
  });

  it('has twenty day signs in each list, in the position order, with unique keys, glyph keys and lookups', () => {
    expect(mayaSigns.map((s) => s.key)).toEqual([
      ...'imix ik akbal kan chikchan kimi manik lamat muluk ok chuwen eb ben ix men kib kaban etznab kawak ajaw'.split(
        ' ',
      ),
    ]);
    expect(nahuatlSigns.map((s) => s.key)).toEqual([
      ...'cipactli ehecatl calli cuetzpalin coatl miquiztli mazatl tochtli atl itzcuintli ozomatli malinalli acatl ocelotl cuauhtli cozcacuauhtli ollin tecpatl quiyahuitl xochitl'.split(
        ' ',
      ),
    ]);
    const all = [...mayaSigns, ...nahuatlSigns];
    const keys = all.map((s) => s.key as string);
    const aka = all.flatMap((s) => (s.aka as string[] | undefined) ?? []);
    const glyphs = all.map((s) => s.glyph as string);
    for (const k of [...keys, ...aka, ...glyphs]) expect(k, k).toMatch(ID);
    expect(new Set(keys).size).toBe(40);
    expect(new Set(glyphs).size).toBe(40);
    expect(new Set(aka).size).toBe(aka.length);
    for (const a of aka) expect(keys, a).not.toContain(a);
  });

  it('keeps the owner-accepted spellings as keys and the older ones as lookups', () => {
    const find = (list: Obj[], key: string) => list.find((s) => s.key === key);
    expect(find(mayaSigns, 'chikchan')?.aka).toEqual(['chicchan']);
    expect(find(nahuatlSigns, 'quiyahuitl')?.aka).toEqual(['quiahuitl']);
    expect(find(nahuatlSigns, 'cuetzpalin')?.aka).toEqual(['cuetzpallin']);
  });

  it("gives each sign names only: a plain name, a K'iche' name for every Maya sign, and no other field", () => {
    for (const s of mayaSigns) {
      expect(
        Object.keys(s).every((k) => ['key', 'name', 'kiche', 'aka', 'glyph'].includes(k)),
      ).toBe(true);
      for (const n of [s.name, s.kiche]) {
        expect(typeof n, String(s.key)).toBe('string');
        expect(n as string, String(s.key)).toMatch(PLAIN);
        expect((n as string).length).toBeLessThanOrEqual(40);
      }
    }
    for (const s of nahuatlSigns) {
      expect(Object.keys(s).every((k) => ['key', 'name', 'aka', 'glyph'].includes(k))).toBe(true);
      expect(s.name as string, String(s.key)).toMatch(PLAIN);
    }
  });

  it('has eighteen periods of 20 days and the 5-day Wayeb, 365 days in all', () => {
    expect(months).toHaveLength(19);
    expect(months.slice(0, 18).every((m) => m.days === 20)).toBe(true);
    expect(months[18]).toMatchObject({ key: 'wayeb', days: 5 });
    expect(months.reduce((n, m) => n + (m.days as number), 0)).toBe(365);
    expect(months[0]?.key).toBe('pop');
    const keys = months.map((m) => m.key as string);
    const aka = months.flatMap((m) => (m.aka as string[] | undefined) ?? []);
    for (const k of [...keys, ...aka]) expect(k, k).toMatch(ID);
    expect(new Set(keys).size).toBe(19);
    expect(new Set(aka).size).toBe(aka.length);
    for (const m of months) expect(m.name as string, String(m.key)).toMatch(PLAIN);
  });

  it('has the nine designations G1 to G9 and stores no name for any lord', () => {
    expect(lordList).toEqual(
      [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => ({ key: `g${n}`, name: `G${n}` })),
    );
  });

  it('has the correlation, Aztec alignment and year-bearer rows the owner accepted', () => {
    const corr = Object.fromEntries(rows(schools.correlations).map(([id, r]) => [id, r.jdn]));
    expect(corr).toEqual({ c584283: 584283, c584285: 584285, c584286: 584286 });
    for (const j of Object.values(corr)) {
      expect(j as number).toBeGreaterThanOrEqual(300000);
      expect(j as number).toBeLessThanOrEqual(1000000);
    }
    const az = schools.aztec_alignments as Record<string, Obj>;
    expect(Object.keys(az)).toEqual(['caso', 'caso-1519', 'follows-tzolkin']);
    // 13 August 1521 and 8 November 1519 (Julian calendar), as day numbers: 644 days apart.
    expect(az.caso?.anchor).toEqual({ jdn: 2276828, number: 1, sign: 'coatl' });
    expect(az['caso-1519']?.anchor).toEqual({ jdn: 2276184, number: 8, sign: 'ehecatl' });
    expect(az['follows-tzolkin']).toMatchObject({ follow: 'tzolkin' });
    const nahuatl = nahuatlSigns.map((s) => s.key);
    for (const r of Object.values(az).filter((x) => x.anchor)) {
      const a = r.anchor as { number: number; sign: string };
      expect(nahuatl).toContain(a.sign);
      expect(a.number).toBeGreaterThanOrEqual(1);
      expect(a.number).toBeLessThanOrEqual(13);
    }
    const yb = Object.fromEntries(rows(schools.year_bearers).map(([id, r]) => [id, r.offset]));
    expect(yb).toEqual({ 'ik-set': 0, 'akbal-set': 1, 'kan-set': 2 });
  });

  it('has the seven schools, the common one by default, each naming all six references that exist and one Dreamspell row', () => {
    expect(schools.default).toBe('default');
    const list = schools.schools as Record<string, Obj>;
    expect(Object.keys(list)).toEqual([
      'default',
      'thompson-584285',
      'martin-skidmore-584286',
      'akbal-set',
      'kan-set',
      'occult-same-tone', // ADR-0133: the two schools of R-3a4
      'traditional-names',
    ]);
    const tables = {
      day_signs: signs.tables as Obj,
      haab_months: haab.tables as Obj,
      lords: lords.tables as Obj,
      correlation: schools.correlations as Obj,
      aztec_alignment: schools.aztec_alignments as Obj,
      year_bearer: schools.year_bearers as Obj,
    };
    for (const [id, s] of Object.entries(list)) {
      for (const [ref, have] of Object.entries(tables))
        expect(Object.hasOwn(have, s[ref] as string), `${id}.${ref}`).toBe(true);
      expect(Object.hasOwn(dream.rows as Obj, s.dreamspell as string), `${id}.dreamspell`).toBe(
        true,
      );
    }
    const pick = (id: string) =>
      [list[id]?.correlation, list[id]?.aztec_alignment, list[id]?.year_bearer].join(' ');
    expect(pick('default')).toBe('c584283 caso ik-set');
    expect(pick('thompson-584285')).toBe('c584285 caso ik-set');
    expect(pick('martin-skidmore-584286')).toBe('c584286 caso ik-set');
    expect(pick('akbal-set')).toBe('c584283 caso akbal-set');
    expect(pick('kan-set')).toBe('c584283 caso kan-set');
    // The two new schools are the common one with another Dreamspell row.
    expect(pick('occult-same-tone')).toBe('c584283 caso ik-set');
    expect(pick('traditional-names')).toBe('c584283 caso ik-set');
    expect(Object.values(list).map((x) => x.dreamspell)).toEqual([
      'default',
      'default',
      'default',
      'default',
      'default',
      'occult-same-tone',
      'traditional-names',
    ]);
  });

  it('has the Dreamspell file: twenty seals and thirteen tones in order, a draft Guide table, rows with sources, names only', () => {
    const seals = (dream.seals as Obj).list as Obj[];
    const tones = (dream.tones as Obj).list as Obj[];
    expect(seals).toHaveLength(20);
    expect(tones).toHaveLength(13);
    expect(seals[0]).toEqual({ key: 'red-dragon', name: 'Red Dragon' });
    expect(seals[19]).toEqual({ key: 'yellow-sun', name: 'Yellow Sun' });
    expect(tones[0]).toEqual({ key: 'magnetic', name: 'Magnetic' });
    expect(tones[12]).toEqual({ key: 'cosmic', name: 'Cosmic' });
    expect(new Set([...seals, ...tones].map((x) => x.key)).size).toBe(33);
    const guide = (dream.guides as Record<string, Obj>)['tone-table'] as Obj;
    expect(guide.draft).toBe(true);
    expect((guide.moves as Obj[]).map((m) => m.move)).toEqual([
      0, -8, 4, -4, 8, 0, -8, 4, -4, 8, 0, -8, 4,
    ]);
    expect(Object.keys(dream.rows as Obj)).toEqual([
      'default',
      'occult-same-tone',
      'traditional-names',
    ]);
    // A source note on the two lists and on every rule row, the position names and the rows; no other field than names, numbers and ids.
    for (const t of [dream.seals, dream.tones] as Obj[]) expect(hasSource(t)).toBe(true);
    for (const group of ['guides', 'analogs', 'antipodes', 'occults', 'position_names', 'rows'])
      for (const [id, r] of rows(dream[group])) {
        expect(id).toMatch(ID);
        expect(hasSource(r), `${group}.${id}`).toBe(true);
      }
    // The notes say the sources are secondary (no primary text was found) and the pack holds no meaning.
    expect(JSON.stringify(dream)).toMatch(/no primary text/i);
  });

  it('has a source note on every table and every row, and valid ids', () => {
    for (const doc of [signs, haab, lords])
      for (const [id, t] of rows(doc.tables)) {
        expect(id).toMatch(ID);
        expect(hasSource(t), id).toBe(true);
      }
    for (const group of ['correlations', 'aztec_alignments', 'year_bearers', 'schools'])
      for (const [id, r] of rows(schools[group])) {
        expect(id).toMatch(ID);
        expect(hasSource(r), `${group}.${id}`).toBe(true);
      }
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
    for (const [file, doc] of Object.entries({ method, signs, haab, lords, schools, dream }))
      walk(doc, file);
    expect(found).toEqual([]);
  });

  it('validates as a folder with zero errors and zero warnings (the engine validator)', async () => {
    const result = validatePack(await readPackDir(dir));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });
});
