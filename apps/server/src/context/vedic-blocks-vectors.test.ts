// MM.5b and MM.5d pins of the probe chart (1990-01-15 06:30 UT, Lahiri, true node, Ayodhya) through the server's own path: the settings
// route for the options, the owner-page route for the chart. Every value is computed on the Swiss backend in the evidence step and is NOT
// a published value: the label is in the NAME of each test (the status files 5b 7.6 and 5d 7.2 and 7.3 are the source; nothing here is
// adjusted to pass). Second paths: the absolute rule `floor(n L / 30)` for the divisions where it equals the BPHS rule (D7, D9, D16,
// D20, D27), the counting rule of each table written out again, and the column sums of the points table. The wording lists of P2 and
// of the owner's decision (no name of a tradition's pattern) are checked on every render in the three languages.
import type { VedicPayload } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ALL_ON,
  BLOCK_KEYS,
  blocksOff,
  type Fixture,
  FOOTER,
  openFixture,
  PAYLOAD_KEYS,
  setVedic,
  vedicEntry,
} from './vedic-blocks-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture();
}, 90_000);
afterAll(() => f.close());

/** The chart of the owner page with the blocks as set, and its three texts. */
async function chart(over: Record<string, unknown> = {}) {
  // every key is set again, so one test never leaks its table or set into the next
  await setVedic(f.c, {
    ...Object.fromEntries(BLOCK_KEYS.map((k) => [k, null])),
    ...ALL_ON,
    ...over,
  });
  const e = await vedicEntry(f.c, f.entityId);
  if (e?.status !== 'ok') throw new Error(`the chart is ${e?.status}`);
  return {
    payload: e.payload as VedicPayload,
    text: e.rendered_text as Record<'en' | 'zh-CN' | 'zh-TW', string>,
  };
}
const rashiName = (p: VedicPayload, id: string | null) => (id === null ? '-' : p.labels.rashi[id]);
/** The divisional table as the render prints it, line by line (the sign names are the pack's Latin names). */
const varga = (p: VedicPayload) => {
  if (p.vargas?.status !== 'ok') throw new Error('vargas');
  const v = p.vargas;
  return v.rows.map((r) => [
    `D${r.varga}`,
    p.labels.vargas?.[String(r.varga)],
    rashiName(p, r.lagna),
    ...p.grahas.map((g) => rashiName(p, r.grahas[g.body])),
  ]);
};
const line = (cells: unknown[]) => `| ${cells.join(' | ')} |`;

/** Status 5b 7.6: the probe through the sixteen divisions of the default set and table (Ascendant, then Sun to Ketu). */
const SHODASAVARGA = `
| D1 | Rashi | Mesha | Makara | Simha | Vrischika | Dhanu | Mithuna | Makara | Dhanu | Makara | Karka |
| D2 | Hora | Simha | Karka | Karka | Simha | Karka | Simha | Karka | Karka | Simha | Simha |
| D3 | Drekkana | Mesha | Makara | Mesha | Karka | Mesha | Mithuna | Makara | Simha | Kanya | Meena |
| D4 | Chaturthamsa | Karka | Makara | Kumbha | Simha | Mithuna | Kanya | Makara | Kanya | Tula | Mesha |
| D7 | Saptamsa | Mithuna | Karka | Dhanu | Vrischika | Mesha | Simha | Simha | Vrishabha | Dhanu | Mithuna |
| D9 | Navamsa | Mithuna | Makara | Tula | Kumbha | Kanya | Dhanu | Meena | Vrischika | Karka | Makara |
| D10 | Dashamsa | Karka | Kanya | Kumbha | Meena | Vrishabha | Kanya | Vrischika | Karka | Mesha | Tula |
| D12 | Dwadashamsa | Karka | Makara | Mesha | Kanya | Karka | Kanya | Meena | Kanya | Tula | Mesha |
| D16 | Shodashamsa | Simha | Mesha | Karka | Kanya | Kanya | Vrishabha | Karka | Dhanu | Mesha | Mesha |
| D20 | Vimshamsa | Tula | Mesha | Makara | Vrishabha | Karka | Kumbha | Simha | Vrischika | Karka | Karka |
| D24 | Chaturvimshamsa | Meena | Karka | Dhanu | Meena | Tula | Meena | Dhanu | Kumbha | Makara | Makara |
| D27 | Saptavimshamsa | Dhanu | Simha | Tula | Dhanu | Simha | Mithuna | Makara | Makara | Meena | Kanya |
| D30 | Trimshamsa | Kumbha | Vrishabha | Mithuna | Vrischika | Dhanu | Kumbha | Kanya | Mithuna | Makara | Makara |
| D40 | Khavedamsa | Mesha | Vrischika | Karka | Simha | Meena | Mesha | Karka | Vrischika | Mesha | Mesha |
| D45 | Akshavedamsa | Vrishabha | Vrishabha | Meena | Vrischika | Kumbha | Kumbha | Kumbha | Vrischika | Kumbha | Kumbha |
| D60 | Shashtiamsa | Tula | Meena | Makara | Meena | Vrischika | Makara | Meena | Vrischika | Tula | Mesha |`
  .trim()
  .split('\n');

/** Status 5d 7.2, `pvr-form`: Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, Lagna, then the seven added; Mesha first. */
const POINTS = `
| Mesha | 3 | 6 | 3 | 4 | 6 | 7 | 5 | 4 | 34 |
| Vrishabha | 3 | 3 | 4 | 7 | 5 | 3 | 3 | 4 | 28 |
| Mithuna | 5 | 5 | 6 | 4 | 4 | 2 | 3 | 4 | 29 |
| Karka | 5 | 4 | 1 | 3 | 3 | 4 | 3 | 3 | 23 |
| Simha | 4 | 3 | 3 | 4 | 5 | 6 | 3 | 2 | 28 |
| Kanya | 5 | 5 | 3 | 7 | 7 | 4 | 3 | 6 | 34 |
| Tula | 5 | 5 | 4 | 2 | 4 | 6 | 6 | 5 | 32 |
| Vrischika | 4 | 2 | 4 | 7 | 4 | 4 | 4 | 3 | 29 |
| Dhanu | 3 | 3 | 3 | 4 | 5 | 3 | 1 | 4 | 22 |
| Makara | 4 | 4 | 2 | 5 | 4 | 3 | 4 | 5 | 26 |
| Kumbha | 5 | 4 | 3 | 4 | 6 | 6 | 3 | 4 | 31 |
| Meena | 2 | 5 | 3 | 3 | 3 | 4 | 1 | 5 | 21 |`
  .trim()
  .split('\n');
const SEVEN_ADDED = [34, 28, 29, 23, 28, 34, 32, 29, 22, 26, 31, 21];
/** `libraries-form`: it differs in Mesha, Vrishabha, Kumbha and Meena only (the Moon and Venus rows). */
const SEVEN_ADDED_LIBRARIES = [33, 29, 29, 23, 28, 34, 32, 29, 22, 26, 30, 22];
const TOTALS = [48, 49, 39, 54, 56, 52, 39]; // Sun to Saturn

/** What no render may carry: the tradition's own names for the placements, and the words of the P2 lists (status 5b 9 and 5d 9). */
const REFUSED =
  /manglik|mangal|kuja ?dosha|kala ?sarp|kaal ?sarp|sade ?sati|sadhe|dosha|dosh\b|bindu|rekha|vargottama|benefic|malefic|auspicious|inauspicious|lucky|favourable|fortunate|afflict|cancell?ed|severity|remedy/i;
const REFUSED_ZH = /曼加利克|火星煞|卡拉|沙尼|七年半|吉星|凶星|吉祥|不吉|幸运|补救/;

describe('the divisional charts of the probe (D1 to D60, default set and table)', () => {
  let p: VedicPayload;
  let text: Record<'en' | 'zh-CN' | 'zh-TW', string>;
  beforeAll(async () => {
    ({ payload: p, text } = await chart());
  });

  it('the sixteen rows of the Shodasavarga, Ascendant and nine grahas (status 5b 7.6; computed, not a published value)', () => {
    expect(varga(p).map(line)).toEqual(SHODASAVARGA);
  });

  it('the render prints the same sixteen lines under its heading (computed, not a published value)', () => {
    expect(text.en).toContain('### Divisional charts\n\nSet Shodasavarga, rules bphs\n');
    expect(text.en).toContain(
      '| Varga | Division | Lagna | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Rahu | Ketu |',
    );
    for (const l of SHODASAVARGA) expect(text.en, l).toContain(l);
  });

  it('the Navamsa row (Mithuna, Makara, Tula, Kumbha, Kanya, Dhanu, Meena, Vrischika, Karka, Makara) and D1 equal the chart (computed, not a published value)', () => {
    const d9 = varga(p).find((r) => r[0] === 'D9');
    expect(d9?.slice(2)).toEqual([
      'Mithuna',
      'Makara',
      'Tula',
      'Kumbha',
      'Kanya',
      'Dhanu',
      'Meena',
      'Vrischika',
      'Karka',
      'Makara',
    ]);
    const d1 = varga(p).find((r) => r[0] === 'D1');
    expect(d1?.slice(3)).toEqual(p.grahas.map((g) => rashiName(p, g.rashi)));
  });

  it('D7, D9, D16, D20 and D27 equal the absolute rule floor(n L / 30) for the nine grahas (a second path, computed, not a published value)', () => {
    if (p.vargas?.status !== 'ok') throw new Error('vargas');
    const keys = Object.keys(p.labels.rashi);
    for (const n of [7, 9, 16, 20, 27]) {
      const row = p.vargas.rows.find((r) => r.varga === n);
      for (const g of p.grahas)
        expect(row?.grahas[g.body], `D${n} ${g.body}`).toBe(
          keys[Math.floor((n * g.longitude) / 30) % 12],
        );
    }
  });

  it('the same inputs give a byte-identical payload and text (computed, not a published value)', async () => {
    const again = await chart();
    expect(JSON.stringify(again.payload)).toBe(JSON.stringify(p));
    expect(again.text).toEqual(text);
  });

  it('the Ascendant column is the Ascendant of D1 (Mesha) and holds in every row (computed, not a published value)', () => {
    expect(p.vargas).toMatchObject({ status: 'ok', lagna: { status: 'ok' } });
    expect(varga(p).every((r) => r[2] !== '-')).toBe(true);
    expect(varga(p)[0]?.[2]).toBe('Mesha');
  });

  it('the Dashavarga set has its ten rows in the set order, and the labels name each number (computed, not a published value)', async () => {
    const d = await chart({ varga_set: 'dashavarga' });
    if (d.payload.vargas?.status !== 'ok') throw new Error('vargas');
    expect(d.payload.vargas.set).toBe('dashavarga');
    expect(d.payload.vargas.rows.map((r) => r.varga)).toEqual([1, 2, 3, 7, 9, 10, 12, 16, 30, 60]);
    expect(d.payload.options).toMatchObject({ varga_set: 'dashavarga', varga_rules: 'bphs' });
    expect(d.text.en).toContain('Set Dashavarga, rules bphs');
    // each row is the same row as in the full set
    const full = varga(p).map(line);
    for (const l of varga(d.payload).map(line)) expect(full).toContain(l);
  });

  it('`d60-from-aries` counts the sixty parts from Aries: its D60 equals k mod 12 on the unrounded degree, every other row is bphs (computed, not a published value)', async () => {
    const a = await chart({ varga_rules: 'd60-from-aries' });
    if (a.payload.vargas?.status !== 'ok') throw new Error('vargas');
    const keys = Object.keys(a.payload.labels.rashi);
    const d60 = a.payload.vargas.rows.find((r) => r.varga === 60);
    for (const g of a.payload.grahas) {
      const k = Math.floor(2 * (g.longitude - 30 * Math.floor(g.longitude / 30)));
      expect(d60?.grahas[g.body], g.body).toBe(keys[k % 12]);
    }
    // count B (the default) differs from count A for every natal sign but Aries: the two tables disagree on the probe
    expect(varga(a.payload).find((r) => r[0] === 'D60')).not.toEqual(
      varga(p).find((r) => r[0] === 'D60'),
    );
    expect(
      varga(a.payload)
        .filter((r) => r[0] !== 'D60')
        .map(line),
    ).toEqual(SHODASAVARGA.filter((l) => !l.startsWith('| D60 ')));
    expect(a.payload.options).toMatchObject({ varga_rules: 'd60-from-aries' });
  });

  it('`d2-parivritti` gives the Hora of the half-sign table: the pairs (1,2), (4,3), (5,6), (8,7), (9,10), (12,11) twice (computed, not a published value)', async () => {
    const a = await chart({ varga_rules: 'd2-parivritti' });
    if (a.payload.vargas?.status !== 'ok') throw new Error('vargas');
    const keys = Object.keys(a.payload.labels.rashi);
    const PAIRS = [
      [1, 2],
      [4, 3],
      [5, 6],
      [8, 7],
      [9, 10],
      [12, 11],
    ] as const;
    const d2 = a.payload.vargas.rows.find((r) => r.varga === 2);
    for (const g of a.payload.grahas) {
      const sign = Math.floor(g.longitude / 30); // 0 is Mesha
      const second = g.longitude - 30 * sign >= 15 ? 1 : 0;
      expect(d2?.grahas[g.body], g.body).toBe(keys[(PAIRS[sign % 6]?.[second] as number) - 1]);
    }
    // the classical Hora is Leo and Cancer only: this table is a different one
    expect(varga(a.payload).find((r) => r[0] === 'D2')).not.toEqual(
      varga(p).find((r) => r[0] === 'D2'),
    );
  });
});

describe('the Ashtakavarga of the probe (status 5d 7.2)', () => {
  it('the twelve rows of `pvr-form`: eight columns and the seven added (computed, not a published value)', async () => {
    const { payload: p, text } = await chart();
    if (p.ashtakavarga?.status !== 'ok') throw new Error('ashtakavarga');
    const a = p.ashtakavarga;
    expect(a.table).toBe('pvr-form');
    expect(a.contributors).toEqual([
      'sun',
      'moon',
      'mars',
      'mercury',
      'jupiter',
      'venus',
      'saturn',
      'lagna',
    ]);
    const rows = Object.keys(p.labels.rashi).map((id, i) =>
      line([rashiName(p, id), ...a.bav.map((b) => b.points[i]), a.lagna.points[i], a.sav[i]]),
    );
    expect(rows).toEqual(POINTS);
    for (const l of POINTS) expect(text.en, l).toContain(l);
    expect(text.en).toContain(
      '| Rashi | Sun | Moon | Mars | Mercury | Jupiter | Venus | Saturn | Lagna | Seven added |',
    );
    expect(text.en).toContain('table pvr-form)');
  });

  it('the column sums are 48, 49, 39, 54, 56, 52, 39 and the seven added sum to 337, no other total is printed (computed, not a published value)', async () => {
    const { payload: p, text } = await chart();
    if (p.ashtakavarga?.status !== 'ok') throw new Error('ashtakavarga');
    const a = p.ashtakavarga;
    expect(a.bav.map((b) => b.target)).toEqual([
      'sun',
      'moon',
      'mars',
      'mercury',
      'jupiter',
      'venus',
      'saturn',
    ]);
    expect(a.bav.map((b) => b.points.reduce((x, y) => x + y, 0))).toEqual(TOTALS);
    expect(a.sav).toEqual(SEVEN_ADDED);
    expect(a.sav.reduce((x, y) => x + y, 0)).toBe(337);
    // each sum is the row of the seven grahas only: the Ascendant's counts stand beside them, never added
    expect(a.sav).toEqual(
      a.sav.map((_s, i) => a.bav.reduce((acc, b) => acc + (b.points[i] as number), 0)),
    );
    expect(a.lagna.points).toHaveLength(12);
    expect(a.lagna.points.reduce((x, y) => x + y, 0)).toBe(49);
    expect(text.en).not.toMatch(/\b337\b/); // no grand total in the render
    expect(text.en).not.toMatch(/\|\s*(48|49|39|54|56|52)\s*\|\s*\n/);
  });

  it('`libraries-form` differs from `pvr-form` in Mesha, Vrishabha, Kumbha and Meena only, and sums to 337 too (computed, not a published value)', async () => {
    const { payload: p } = await chart({ ashtakavarga_table: 'libraries-form' });
    if (p.ashtakavarga?.status !== 'ok') throw new Error('ashtakavarga');
    expect(p.ashtakavarga.table).toBe('libraries-form');
    expect(p.ashtakavarga.sav).toEqual(SEVEN_ADDED_LIBRARIES);
    expect(p.ashtakavarga.sav.reduce((x, y) => x + y, 0)).toBe(337);
    const differs = SEVEN_ADDED.flatMap((v, i) => (v === SEVEN_ADDED_LIBRARIES[i] ? [] : [i]));
    expect(differs).toEqual([0, 1, 10, 11]);
    expect(p.options).toMatchObject({ ashtakavarga: true, ashtakavarga_table: 'libraries-form' });
    expect(p.ashtakavarga.hash).toMatch(/^[0-9a-f]{16}$/);
  });
});

describe('the rule-held lines of the probe at the as-of instant of the owner page (status 5d 7.3)', () => {
  const NAMED = /\n- Mars is in house (\d+) from the (Ascendant|Moon|Venus)/g;
  it('under the default set `with-2`: Mars in house 8 from the Ascendant and 4 from the Moon, and no other line (computed, not a published value)', async () => {
    const { payload: p, text } = await chart();
    if (p.rule_held?.status !== 'ok') throw new Error('rule_held');
    const r = p.rule_held;
    expect(r.set).toBe('with-2');
    expect(r.searched).toEqual(['mars-with-2', 'seven-in-arc', 'saturn-moon-3']);
    expect(
      r.held.map((h) => ('reference' in h ? [h.rule, h.subject, h.reference, h.house] : null)),
    ).toEqual([
      ['mars-with-2', 'mars', 'lagna', 8],
      ['mars-with-2', 'mars', 'moon', 4],
    ]);
    expect(r.not_searched).toEqual([]);
    const lines = [...text.en.matchAll(NAMED)].map((m) => [m[1], m[2]]);
    expect(lines).toEqual([
      ['8', 'Ascendant'],
      ['4', 'Moon'],
    ]);
    expect(text.en).toContain(
      '- Mars is in house 8 from the Ascendant, counted by signs (pack vedic-default@1.0.0, rule mars-with-2, source: ',
    );
    expect(text.en).toContain('Searched: mars-with-2, seven-in-arc, saturn-moon-3');
    // a rule that did not hold has no line and no count
    const section = text.en.slice(text.en.indexOf('### Rule held'), text.en.indexOf('\nPack:'));
    expect(section.match(/^- /gm)).toHaveLength(2);
    expect(section).not.toMatch(/not held|none|\d+ (of|rules)/i);
  });

  it('under `wide` the Saturn rule is read at the as-of instant and holds in house 8 from the Moon, written in the `T` form (computed, not a published value)', async () => {
    const { payload: p, text } = await chart({ rule_set: 'wide' });
    if (p.rule_held?.status !== 'ok') throw new Error('rule_held');
    const sat = p.rule_held.held.find((h) => h.rule === 'saturn-moon-5');
    expect(sat).toMatchObject({
      kind: 'house-from',
      subject: 'saturn',
      reference: 'moon',
      house: 8,
    });
    expect(sat && 'as_of' in sat ? sat.as_of : null).toMatch(/^2026-06-15T\d\d:\d\d:\d\dZ$/);
    const asOf = sat && 'as_of' in sat ? sat.as_of : '';
    expect(text.en).toContain(
      `- Saturn, at ${asOf}, is in house 8 from the Moon, counted by signs (pack vedic-default@1.0.0, rule saturn-moon-5, source: `,
    );
    expect(p.options).toMatchObject({ rule_held: true, rule_set: 'wide' });
  });

  it('the arc rule holds for neither node of the probe, so there is no arc line (computed, not a published value)', async () => {
    const { payload: p, text } = await chart({ rule_set: 'wide' });
    if (p.rule_held?.status !== 'ok') throw new Error('rule_held');
    expect(p.rule_held.held.some((h) => h.kind === 'all-in-arc')).toBe(false);
    expect(text.en).not.toContain('All the grahas of the rule');
  });
});

describe('the three renders carry the sections, in order, with one value per cell and no tradition name', () => {
  it('en, zh-CN and zh-TW each hold the three sections between the panchang and the pack line, then the footer, and nothing refused (computed, not a published value)', async () => {
    const { text } = await chart({ rule_set: 'wide' });
    expect(Object.keys(text).sort()).toEqual(['en', 'zh-CN', 'zh-TW']);
    for (const [lang, t] of Object.entries(text)) {
      expect(t, lang).not.toMatch(REFUSED);
      expect(t, lang).not.toMatch(REFUSED_ZH);
      expect(t, lang).not.toContain('[phone]');
    }
    const en = text.en;
    const order = ['### Divisional charts', '### Ashtakavarga', '### Rule held'].map((s) =>
      en.indexOf(s),
    );
    expect(order.every((x) => x > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(en.indexOf('Karana')).toBeLessThan(order[0] as number);
    expect(en.indexOf('Ephemeris:')).toBeGreaterThan(order[2] as number);
    expect(en.trimEnd().endsWith(FOOTER)).toBe(true);
    // the zh renders hold the same tables: the sign names and every number of the points table
    for (const lang of ['zh-CN', 'zh-TW']) {
      const t = text[lang] as string;
      for (const l of POINTS.map((x) => x.replace(/^\| \w+ /, '')))
        expect(t, `${lang} ${l}`).toContain(l);
      expect(t.match(/^\| D\d+ \|/gm), lang).toHaveLength(16);
    }
  });

  it('switching every block off returns the owner page to the chart without them, byte for byte (computed, not a published value)', async () => {
    await blocksOff(f.c);
    const off = await vedicEntry(f.c, f.entityId);
    await setVedic(f.c, ALL_ON);
    const on = await vedicEntry(f.c, f.entityId);
    await blocksOff(f.c);
    const again = await vedicEntry(f.c, f.entityId);
    expect(JSON.stringify(again?.payload)).toBe(JSON.stringify(off?.payload));
    expect(again?.rendered_text).toEqual(off?.rendered_text);
    for (const k of PAYLOAD_KEYS) {
      expect(off?.payload).not.toHaveProperty(k);
      expect(on?.payload).toHaveProperty(k);
    }
    expect(off?.rendered_text?.en).not.toMatch(/Divisional charts|Ashtakavarga|Rule held/);
  });
});
