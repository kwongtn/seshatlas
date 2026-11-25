// Chart-data packs for the Hebrew date (SPEC §12.8, §12.10): the built-in pack through the user-pack path, the 72 roots
// recomputed from Exodus 14:19-21, the hostile-input refusals, a school that names its tables, and the example of
// docs/CHART-DATA-PACKS.md.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { activeMethodPack, defaultMethodPack } from '../methods/pack-choice.js';
import { readPackDir } from '../node.js';
import { parsePack } from '../packs/pack.js';
import type { LoadedMethod } from '../packs/types.js';
import { zonedTimestamp } from '../time.js';
import { hasHebrewData, hebrewDataIssues, parseHebrewData } from './chart-data-hebrew.js';
import { BUILTIN, loadChartPack, REPO } from './chart-data-test-util.js';
import { hebrewFacts } from './hebrew.js';
import { COMMON_MONTHS, LEAP_MONTHS, MONTH_KEYS } from './hebrew-calendar.js';

// biome-ignore lint/suspicious/noExplicitAny: the tests edit arbitrary YAML documents
type Doc = Record<string, any>;
type Docs = Record<string, Record<string, unknown>>;
let base: Docs;
beforeAll(async () => {
  base = (await loadChartPack(BUILTIN('hebrew-default'))).data as Docs;
});
const clone = (): Docs => structuredClone(base);
const file = (d: Docs, name: string) => {
  const k = Object.keys(d).find((x) => x.endsWith(`${name}.yaml`)) ?? '';
  return { key: k, doc: d[k] as Doc };
};
/** Apply `edit` to one file of a copy of the built-in data and return the parser's problem messages. */
function problems(name: string, edit: (doc: Doc) => void): string[] {
  const d = clone();
  edit(file(d, name).doc);
  return parseHebrewData(d).problems.map((p) => p.message);
}
const first = (xs: string[]) => xs.join(' | ');
const table = (d: Doc) => d.tables.default;

// Exodus 14:19, 14:20 and 14:21 (Westminster Leningrad Codex, public domain, via the Open Scriptures Hebrew Bible),
// letters only, 72 each; the same strings as in the evidence file `docs/handoffs/mm-3b-status.md` section 2.3.
const V19 = 'ויסעמלאךהאלהיםההלךלפנימחנהישראלוילךמאחריהםויסעעמודהענןמפניהםויעמדמאחריהם';
const V20 = 'ויבאביןמחנהמצריםוביןמחנהישראלויהיהענןוהחשךויאראתהלילהולאקרבזהאלזהכלהלילה';
const V21 = 'ויטמשהאתידועלהיםויולךיהוהאתהיםברוחקדיםעזהכלהלילהוישםאתהיםלחרבהויבקעוהמים';
const FINAL: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' };
const medial = (c: string) => FINAL[c] ?? c;
/** Root n: letter n of the first verse, letter n of the second counted from the end, letter n of the third (Agrippa III.25). */
const derivedRoots = () => {
  const a = [...V19];
  const b = [...V20].reverse();
  const c = [...V21];
  return a.map((_, i) => medial(a[i] ?? '') + medial(b[i] ?? '') + medial(c[i] ?? ''));
};

describe('the built-in pack hebrew-default', () => {
  it('loads through the user-pack path with no error and no warning, and parses', async () => {
    const r = await loadChartPack(BUILTIN('hebrew-default'));
    expect(r.warnings).toEqual([]);
    expect(r.ref).toBe('hebrew-default@1.0.0');
    const parsed = parseHebrewData(r.data);
    expect(parsed.problems).toEqual([]);
    expect(parsed.warnings).toEqual([]);
    expect(hebrewDataIssues(r.data)).toEqual({ problems: [], warnings: [] });
    const d = parsed.data;
    expect(d?.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(Object.keys(d?.months.default?.names ?? {}).sort()).toEqual([...MONTH_KEYS].sort());
    expect(d?.omer.default?.sefirot.map((s) => s.key)).toEqual([
      'hesed',
      'gevurah',
      'tiferet',
      'netzach',
      'hod',
      'yesod',
      'malkhut',
    ]);
    expect(d?.omer.default?.weeks).toHaveLength(7);
    expect(d?.angels.default?.angels).toHaveLength(72);
    expect(d?.schools.map((s) => s.id)).toEqual(['default', 'quinaries']);
    expect(d?.default_school).toBe('default');
    expect(d?.schools[0]?.conventions).toEqual({ day_begins: 'midnight', angel_dating: 'none' });
    expect(d?.schools[1]?.conventions).toEqual({
      day_begins: 'midnight',
      angel_dating: 'quinaries',
    });
  });

  it('the 72 roots are the ones Exodus 14:19-21 gives by the rule of Agrippa III.25, row n at position n', () => {
    expect([...V19]).toHaveLength(72);
    expect([...V20]).toHaveLength(72);
    expect([...V21]).toHaveLength(72);
    const rows = parseHebrewData(base).data?.angels.default?.angels ?? [];
    const roots = derivedRoots();
    expect(rows.map((r) => r.root)).toEqual(roots);
    expect(rows.map((r) => r.n)).toEqual(Array.from({ length: 72 }, (_, i) => i + 1));
    // the ending is `יה` on 32 names and `אל` on 40, stored per row (no rule gives it)
    expect(rows.filter((r) => r.suffix === 'יה')).toHaveLength(32);
    expect(rows.filter((r) => r.suffix === 'אל')).toHaveLength(40);
    for (const r of rows) expect(r.root).toMatch(/^[א-ת]{3}$/u);
    expect(new Set(rows.map((r) => r.key)).size).toBe(72);
    expect(rows[0]).toMatchObject({
      n: 1,
      root: 'והו',
      suffix: 'יה',
      latin: 'Vehuiah',
      key: 'vehuiah',
    });
    expect(rows[71]).toMatchObject({ n: 72, root: 'מומ', suffix: 'יה', latin: 'Mumiah' });
  });

  it('the schools name tables the pack defines; every table and school has a source note', () => {
    const d = parseHebrewData(base).data;
    for (const s of d?.schools ?? []) {
      expect(d?.months).toHaveProperty(s.months);
      expect(d?.omer).toHaveProperty(s.omer);
      expect(d?.angels).toHaveProperty(s.angels);
      expect(s.source, s.id).toBeTruthy();
    }
    for (const t of [
      ...Object.values(d?.months ?? {}),
      ...Object.values(d?.omer ?? {}),
      ...Object.values(d?.angels ?? {}),
    ])
      expect(t.source, t.id).toBeTruthy();
  });

  it('the order of the months of a year is the calendar rule, stated by the pack', () => {
    const o = table(file(base, 'months').doc).order;
    expect(o.common).toEqual([...COMMON_MONTHS]);
    expect(o.leap).toEqual([...LEAP_MONTHS]);
  });

  it('the hash follows the content, not the order of the keys', () => {
    const a = parseHebrewData(base).data?.hash;
    const reordered = Object.fromEntries(
      Object.entries(clone()).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).reverse())]),
    );
    expect(parseHebrewData(reordered).data?.hash).toBe(a);
    const d = clone();
    table(file(d, 'months').doc).months.kislev.name.en = 'Chislev';
    expect(parseHebrewData(d).data?.hash).not.toBe(a);
  });

  it('is the default method pack of the adapter, and a pack of another id coexists without taking its place', () => {
    const packs = [
      { id: 'my-hebrew', version: '1.0.0', adapter: 'hebrew', enabled: true },
      { id: 'hebrew-default', version: '1.0.0', adapter: 'hebrew', enabled: true },
    ];
    expect(defaultMethodPack(packs, 'hebrew')?.id).toBe('hebrew-default');
    expect(activeMethodPack(packs, 'hebrew', { hebrew: 'my-hebrew' })?.id).toBe('my-hebrew');
  });
});

describe('hasHebrewData', () => {
  it("knows its own files and not another adapter's", () => {
    expect(hasHebrewData(base)).toBe(true);
    expect(hasHebrewData({ './angels.yaml': {} })).toBe(true);
    expect(hasHebrewData({ './schools.yaml': {}, './hidden-stems.yaml': {} })).toBe(false);
    expect(hasHebrewData({ './day-signs.yaml': {}, './lords.yaml': {} })).toBe(false);
    expect(hasHebrewData({ './aspects.yaml': {} })).toBe(false);
    expect(hasHebrewData({})).toBe(false);
  });
});

describe('hostile and invalid packs are refused with a reason', () => {
  it('a reserved key anywhere', () => {
    for (const k of ['__proto__', 'constructor', 'prototype']) {
      const d = clone();
      const f = file(d, 'omer');
      d[f.key] = JSON.parse(`{"tables":{"default":{"sefirot":{},"${k}":{"x":1}}}}`);
      expect(first(parseHebrewData(d).problems.map((p) => p.message)), k).toContain('reserved key');
      expect(parseHebrewData(d).data, k).toBeNull();
    }
  });
  it('an oversized table (more than 200,000 values)', () => {
    const d = clone();
    table(file(d, 'omer').doc).extra = Array.from({ length: 200_001 }, () => 0);
    expect(first(parseHebrewData(d).problems.map((p) => p.message))).toContain('too large');
  });
  it('more than 60 tables or 60 schools', () => {
    expect(
      first(
        problems('months', (d) => {
          for (let i = 0; i < 61; i++) d.tables[`t${i}`] = structuredClone(table(d));
        }),
      ),
    ).toContain('more than 60');
    expect(
      first(
        problems('schools', (d) => {
          for (let i = 0; i < 61; i++) d.schools[`s${i}`] = structuredClone(d.schools.default);
        }),
      ),
    ).toContain('more than 60');
  });
  it('an id that is not [a-z][a-z0-9-]{0,39}', () => {
    for (const id of ['Bad', '1x', 'a_b', 'a b', 'x'.repeat(41), '']) {
      for (const name of ['months', 'omer', 'angels'])
        expect(
          first(
            problems(name, (d) => {
              d.tables[id] = structuredClone(table(d));
            }),
          ),
          `${name} ${JSON.stringify(id)}`,
        ).toContain('not a valid id');
    }
    // a month key, a sefirah key and an angel key are ids too
    expect(
      first(
        problems('months', (d) => {
          table(d).months.Kislev = table(d).months.kislev;
          delete table(d).months.kislev;
        }),
      ),
    ).toContain('not valid');
    expect(
      first(
        problems('omer', (d) => {
          table(d).sefirot.Hesed = table(d).sefirot.hesed;
          delete table(d).sefirot.hesed;
        }),
      ),
    ).toContain('not valid');
    expect(
      first(
        problems('angels', (d) => {
          table(d).angels[0].key = 'Vehuiah';
        }),
      ),
    ).toContain('not valid');
  });
  it('a table that does not exist: each of the four files is needed', () => {
    for (const name of ['months', 'omer', 'angels', 'schools']) {
      const d = clone();
      delete d[file(d, name).key];
      expect(first(parseHebrewData(d).problems.map((p) => p.message)), name).toContain(
        `no \`${name}.yaml\``,
      );
    }
  });
  it('a school that names a table the pack lacks, or names none', () => {
    for (const k of ['months', 'omer', 'angels']) {
      expect(
        first(
          problems('schools', (d) => {
            d.schools.default[k] = 'nope';
          }),
        ),
        k,
      ).toContain('which the pack does not define');
      expect(
        first(
          problems('schools', (d) => {
            delete d.schools.default[k];
          }),
        ),
        k,
      ).toContain('must name a table');
    }
    expect(
      first(
        problems('schools', (d) => {
          d.default = 'nope';
        }),
      ),
    ).toContain('`default` must name a school');
  });
  it('a convention outside its choices, or one the format does not know', () => {
    expect(
      first(
        problems('schools', (d) => {
          d.schools.default.conventions.day_begins = 'nightfall';
        }),
      ),
    ).toContain('day_begins');
    expect(
      first(
        problems('schools', (d) => {
          d.schools.default.conventions.angel_dating = 'blocks';
        }),
      ),
    ).toContain('angel_dating');
    expect(
      first(
        problems('schools', (d) => {
          d.schools.default.conventions.nightfall = 'tzeit';
        }),
      ),
    ).toContain('a key the format does not know');
  });
  it('a school or a pack with no school', () => {
    expect(
      first(
        problems('schools', (d) => {
          d.schools = {};
          delete d.default;
        }),
      ),
    ).toContain('defines no school');
  });

  it('an angels.yaml that is not 72 rows', () => {
    for (const n of [0, 1, 71, 73]) {
      const m = problems('angels', (d) => {
        const rows = table(d).angels as Doc[];
        table(d).angels =
          n <= 72
            ? rows.slice(0, n)
            : [...rows, { n: 73, root: 'מומ', suffix: 'יה', agrippa: 'Extra' }];
      });
      expect(first(m), String(n)).toContain('exactly 72 rows');
    }
    expect(
      first(
        problems('angels', (d) => {
          table(d).angels = { 1: {} };
        }),
      ),
    ).toContain('exactly 72 rows');
  });
  it('an angel row whose n is not its position, or with a root, ending or spelling that is not allowed', () => {
    const bad = (edit: (row: Doc) => void, at = 4) =>
      first(
        problems('angels', (d) => {
          edit(table(d).angels[at]);
        }),
      );
    expect(bad((r) => (r.n = 9))).toContain('row 5 is not valid');
    expect(bad((r) => (r.n = '5'))).toContain('row 5 is not valid');
    expect(bad((r) => (r.root = 'abc'))).toContain('row 5 is not valid'); // Latin letters
    expect(bad((r) => (r.root = 'מה'))).toContain('row 5 is not valid'); // two letters
    expect(bad((r) => (r.root = 'מהשה'))).toContain('row 5 is not valid'); // four letters
    expect(bad((r) => (r.root = 'מהש1'))).toContain('row 5 is not valid');
    expect(bad((r) => (r.root = 'מהשׁ'))).toContain('row 5 is not valid'); // a point (niqqud)
    expect(bad((r) => (r.suffix = 'ia'))).toContain('row 5 is not valid');
    expect(bad((r) => (r.suffix = ''))).toContain('row 5 is not valid');
    expect(bad((r) => (r.agrippa = 'Two words'))).toContain('row 5 is not valid');
    expect(bad((r) => (r.agrippa = 'A|B'))).toContain('row 5 is not valid');
    expect(bad((r) => (r.agrippa = 'x'.repeat(41)))).toContain('row 5 is not valid');
    expect(bad((r) => (r.extra = 1))).toContain('row 5 is not valid');
    expect(bad((r) => delete r.agrippa)).toContain('row 5 is not valid');
    expect(bad((r) => (r.agrippa = 'Léo'))).toContain('row 5 is not valid'); // not a key either
    // a repeated key
    expect(
      first(
        problems('angels', (d) => {
          table(d).angels[1].key = table(d).angels[0].agrippa.toLowerCase();
        }),
      ),
    ).toContain('repeats a key');
  });
  it('an omer.yaml table that is not 7 rows of 7, or whose cell breaks the rule', () => {
    expect(
      first(
        problems('omer', (d) => {
          table(d).weeks.pop();
        }),
      ),
    ).toContain('7 rows of 7');
    expect(
      first(
        problems('omer', (d) => {
          table(d).weeks[3].pop();
        }),
      ),
    ).toContain('7 rows of 7');
    expect(
      first(
        problems('omer', (d) => {
          table(d).weeks.push(table(d).weeks[0]);
        }),
      ),
    ).toContain('7 rows of 7');
    expect(
      first(
        problems('omer', (d) => {
          table(d).weeks = 'x';
        }),
      ),
    ).toContain('7 rows of 7');
    // a cell that is not inner-she-be-outer (swapped), or not a key at all
    expect(
      first(
        problems('omer', (d) => {
          table(d).weeks[0][1] = 'hesed-she-be-gevurah';
        }),
      ),
    ).toContain('<inner>-she-be-<outer>');
    expect(
      first(
        problems('omer', (d) => {
          table(d).weeks[2][2] = 'Tiferet she-be-Tiferet';
        }),
      ),
    ).toContain('<inner>-she-be-<outer>');
  });
  it('an omer table with six sefirot, a repeated one, or a first day that is not 16 Nisan', () => {
    expect(
      first(
        problems('omer', (d) => {
          delete table(d).sefirot.malkhut;
        }),
      ),
    ).toContain('exactly 7');
    expect(
      first(
        problems('omer', (d) => {
          table(d).first = { month: 'nisan', day: 15 };
        }),
      ),
    ).toContain('16 Nisan');
    expect(
      first(
        problems('omer', (d) => {
          table(d).first = { month: 'iyar', day: 16 };
        }),
      ),
    ).toContain('16 Nisan');
    expect(
      first(
        problems('omer', (d) => {
          delete table(d).first;
        }),
      ),
    ).toContain('16 Nisan');
  });
  it('a months table with a missing or extra key, the months of a year in another order, or a name that is not one line', () => {
    expect(
      first(
        problems('months', (d) => {
          delete table(d).months['adar-ii'];
        }),
      ),
    ).toContain('14 month keys');
    expect(
      first(
        problems('months', (d) => {
          table(d).months.adar3 = { name: { en: 'Adar III' } };
        }),
      ),
    ).toContain('14 month keys');
    expect(
      first(
        problems('months', (d) => {
          table(d).order.common = [...table(d).order.common].reverse();
        }),
      ),
    ).toContain('the calendar has them');
    expect(
      first(
        problems('months', (d) => {
          table(d).order.leap.pop();
        }),
      ),
    ).toContain('the calendar has them');
    expect(
      first(
        problems('months', (d) => {
          delete table(d).order;
        }),
      ),
    ).toContain('the calendar has them');
    for (const name of ['A|B', 'A\nB', 'A`B', 'A<b>', '', ' ', 'x'.repeat(41)])
      expect(
        first(
          problems('months', (d) => {
            table(d).months.kislev.name = { en: name };
          }),
        ),
        JSON.stringify(name),
      ).toContain('not valid');
    // a space is fine ("Adar I")
    expect(
      problems('months', (d) => {
        table(d).months.kislev.name = { en: 'Kis lev', he: 'כסלו' };
      }),
    ).toEqual([]);
  });
  it('compute refuses an invalid pack with CHART_DATA_INVALID, never a guess', () => {
    const d = clone();
    d[file(d, 'schools').key] = {
      ...file(d, 'schools').doc,
      schools: { default: { months: 'nope', omer: 'default', angels: 'default' } },
      default: 'default',
    };
    expect(parseHebrewData(d).data).toBeNull();
    const input = {
      occurred_at: '2026-11-25T12:00:00+08:00',
      tz: 'UTC',
      birth: { datetime: '2026-11-18T12:00:00+00:00', tz: 'UTC', time_known: 'exact' as const },
    };
    expect(() => hebrewFacts(input, { chart_data: d })).toThrow(
      expect.objectContaining({ code: 'CHART_DATA_INVALID' }),
    );
  });
});

describe('docs/CHART-DATA-PACKS.md: the Hebrew example', () => {
  const doc = readFileSync(join(REPO, 'docs/CHART-DATA-PACKS.md'), 'utf8');
  const blocks = new Map<string, string>();
  for (const m of doc.matchAll(/```yaml\n# example-pack: hebrew \/ (\S+)\n([\s\S]*?)```/g))
    blocks.set(m[1] ?? '', m[2] ?? '');

  it('has the example blocks', () => {
    expect([...blocks.keys()].sort()).toEqual(['method.yaml', 'schools.yaml']);
  });
  it('loads like the installer reads it, with the three table files of the built-in folder, and does what the guide says', async () => {
    const built = await readPackDir(BUILTIN('hebrew-default'));
    const files = new Map<string, string | Uint8Array>(blocks);
    for (const name of ['months.yaml', 'omer.yaml', 'angels.yaml']) {
      const k = [...built.keys()].find((x) => x.endsWith(name));
      if (!k) throw new Error(`built-in ${name} is missing`);
      files.set(name, built.get(k) as string | Uint8Array);
    }
    const r = parsePack(files);
    if (!r.ok) throw new Error(r.errors.map((e) => `${e.code}: ${e.message}`).join('; '));
    expect(r.warnings).toEqual([]);
    const m = r.packs.find((p): p is LoadedMethod => p.kind === 'method');
    const input = {
      occurred_at: '2026-11-25T12:00:00+08:00',
      tz: 'Asia/Jerusalem',
      birth: {
        datetime: zonedTimestamp('2026-11-18T17:00', 'Asia/Jerusalem'),
        tz: 'Asia/Jerusalem',
        time_known: 'exact' as const,
        location: { lat: 31.7683, lon: 35.2137 },
      },
    };
    const mine = hebrewFacts(input, { chart_data: m?.data ?? {}, chart_pack: 'my-hebrew@1.0.0' });
    // the school sets `day_begins: sunset`: 17:00 is after the sunset of 8 Kislev
    expect(mine.options).toEqual({ day_begins: 'sunset', angel_dating: 'none' });
    expect(mine.pack.school).toBe('evening');
    expect(mine.date).toMatchObject({ month: 'kislev', day: 9 });
    // a value the person set beats the school's
    const person = hebrewFacts(input, {
      chart_data: m?.data ?? {},
      day_begins: 'midnight',
    });
    expect(person.date).toMatchObject({ month: 'kislev', day: 8 });
  });
});
