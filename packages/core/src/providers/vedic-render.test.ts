// The Vedic render (SPEC §12.13): names and numbers in en, zh-CN and zh-TW, one section for each of grahas, lagna, houses, dasha and
// panchang, every instant and every number in its own cell, the footer, and the redaction trap that the Long Count taught
// (ADR-0119): the phone pattern reads two numbers or two dates with a space between them as a telephone number.
import { afterEach, describe, expect, it } from 'vitest';
import { P2_LANGUAGES } from '../guides/p2-words.js';
import { stripPhones } from '../redaction/patterns.js';
import { createRedactor } from '../redaction/redactor.js';
import { setEphemerisBackend } from './ephemeris.js';
import { vedicProvider } from './registry.js';
import type { ProviderOptions } from './types.js';
import { type VedicPayload, vedicFacts } from './vedic.js';
import { renderVedicBody, VEDIC_VARIABLE_KEYS, vedicVariables } from './vedic-render.js';
import { birthOf, probeBackend, probeInput, vedicFiles } from './vedic-test-util.js';

afterEach(() => setEphemerisBackend(null));
const LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;
const FOOTER = 'Computed by vedic v1. This is a calculation, not an interpretation.';
const files = vedicFiles();
function make(extra: ProviderOptions = {}, input = probeInput()): VedicPayload {
  setEphemerisBackend(probeBackend());
  const p = vedicFacts(input, { chart_data: files, chart_pack: 'vedic-default@1.0.0', ...extra });
  setEphemerisBackend(null);
  return p;
}
const payload = make({ dasha_levels: 5 });
const full = (locale: string, p: VedicPayload = payload) => vedicProvider.render(p, locale);

describe('the render of the probe payload (computed, not a published value)', () => {
  it('in English: the title, five sections, the tables of rows with every value in its own cell, and the footer', () => {
    const text = full('en');
    expect(text.startsWith('## Vedic v1\n')).toBe(true);
    expect(text.endsWith(FOOTER)).toBe(true);
    for (const h of [
      '### Grahas',
      '### Lagna (Ascendant)',
      '### Houses',
      '### Dasha',
      '### Panchang',
    ])
      expect(text, h).toContain(h);
    expect(text).toContain(
      '| Graha | Sidereal longitude | Rashi | Degree | Nakshatra | Pada | Lord | Retrograde | House | Dignity |',
    );
    expect(text).toContain(
      '| Sun | 271.1235 | Makara | 1.1235 | Uttara Ashadha | 2 | Sun | no | 10 | - |',
    );
    expect(text).toContain(
      '| Moon | 140.9094 | Simha | 20.9094 | Purva Phalguni | 3 | Venus | no | 5 | - |',
    );
    expect(text).toContain(
      '| Mars | 236.0245 | Vrischika | 26.0245 | Jyeshtha | 3 | Mercury | no | 8 | Own |',
    );
    expect(text).toContain(
      '| Mercury | 257.7921 | Dhanu | 17.7921 | Purva Ashadha | 2 | Venus | yes | 9 | - |',
    );
    expect(text).toContain(
      '| Ketu | 112.8512 | Karka | 22.8512 | Ashlesha | 2 | Mercury | no | 4 | - |',
    );
  });
  it('in English: the Ascendant, the twelve houses, the dasha lines and the periods', () => {
    const text = full('en');
    expect(text).toContain('| 9.0232 | Mesha | 9.0232 | Ashvini | 3 | Ketu |');
    expect(text).toContain('- House system: Whole Sign');
    expect(text).toContain('| 1 | 0.0000 | Mesha | 0.0000 |');
    expect(text).toContain('| 12 | 330.0000 | Meena | 0.0000 |');
    expect(text).toContain('- System: vimshottari');
    expect(text).toContain('- Year length: sidereal, 365.256364 days');
    expect(text).toContain('- Lord at birth: Venus');
    expect(text).toMatch(/- Balance at birth: 8\.63592\d years, 3154\.\d+ days/);
    expect(text).toContain('| Level | Lord | Begins | Ends |');
    expect(text).toMatch(/\| 1 \| Venus \| 1978-09-04T11:19:1\dZ \| 1998-09-04T14:22:3\dZ \|/);
    expect(text).toMatch(/\| 2 \| Venus \| 1978-09-04T11:19:1\dZ \| 1982-01-0\dT/);
  });
  it('in English: the first two levels of the whole pass (9 + 81 rows) and the running chain with levels 4 and 5 marked "not in common use"', () => {
    const text = full('en');
    const dasha = vedicVariables(payload, 'en').dasha;
    // the table of the pass (90 rows) and the first two rows of the running chain
    expect(dasha.split('\n').filter((l) => /^\| [12] \|/.test(l))).toHaveLength(92);
    expect(dasha.split('\n').filter((l) => /^\| 3 \|/.test(l))).toHaveLength(1); // the running chain only
    expect(dasha).toContain('#### Running at the as-of instant');
    expect(dasha).toContain('- 1990-01-15T06:30:00Z');
    expect(dasha).toMatch(/\| 4, not in common use \| Sun \|/);
    expect(dasha).toMatch(/\| 5, not in common use \| Venus \|/);
    expect(dasha).toMatch(/\| 3 \| Ketu \|/);
    expect(text).toContain('not in common use');
    expect(vedicVariables(make({ dasha_levels: 3 }), 'en').dasha).not.toContain(
      'not in common use',
    );
  });
  it('in English: the panchang as a table of single values, then the hora, the slot and the three windows by their own names', () => {
    const p = vedicVariables(payload, 'en').panchang;
    expect(p).toContain('| Tithi | Panchami, 20 |');
    expect(p).toContain('| Paksha | Krishna |');
    expect(p).toContain('| Nakshatra | Purva Phalguni |');
    expect(p).toContain('| Pada | 3 |');
    expect(p).toContain('| Yoga | Saubhagya, 4 |');
    expect(p).toContain('| Karana | Kaulava, 39 |');
    expect(p).toContain('| Weekday | Monday, Soma |');
    expect(p).toMatch(/\| Sunrise \| 1990-01-15T01:21:3\dZ \|/);
    expect(p).toMatch(
      /\| Hora 6, Venus \| 1990-01-15T\d\d:\d\d:\d\dZ \| 1990-01-15T\d\d:\d\d:\d\dZ \|/,
    );
    expect(p).toMatch(/\| Choghadiya, day slot 4, Rog \|/);
    for (const n of ['Rahu Kaal', 'Gulika', 'Yamaganda']) expect(p, n).toContain(`| ${n} |`);
  });
  it('in Chinese: Simplified and Traditional, the Sanskrit terms as names, the same numbers and instants, the footer in English', () => {
    const cn = full('zh-CN');
    const tw = full('zh-TW');
    expect(cn.startsWith('## 吠陀占星 v1\n')).toBe(true);
    expect(tw.startsWith('## 吠陀占星 v1\n')).toBe(true);
    expect(cn).toContain('| 太阳 | 271.1235 | Makara |');
    expect(tw).toContain('| 太陽 | 271.1235 | Makara |');
    expect(cn).toContain('罗睺');
    expect(tw).toContain('羅睺');
    expect(cn).toContain('星期一');
    expect(cn).toContain('### Dasha');
    expect(cn.endsWith(FOOTER)).toBe(true);
    expect(tw.endsWith(FOOTER)).toBe(true);
    expect(cn).toContain('不常用');
    // the numbers and the instants are those of English
    const digits = (t: string) => t.match(/\d{4}-\d\d-\d\dT[\d:]+Z|\d+\.\d+/g);
    expect(digits(cn)).toEqual(digits(full('en')));
    expect(digits(tw)).toEqual(digits(full('en')));
  });
  it('is the title, the five variables in order and the pack line; a variable has no footer', () => {
    const v = vedicVariables(payload, 'en');
    expect(Object.keys(v)).toEqual([...VEDIC_VARIABLE_KEYS]);
    expect([...VEDIC_VARIABLE_KEYS]).toEqual(['grahas', 'lagna', 'houses', 'dasha', 'panchang']);
    for (const l of LOCALES) {
      const text = renderVedicBody(payload, l);
      let at = 0;
      for (const k of VEDIC_VARIABLE_KEYS) {
        const section = vedicVariables(payload, l)[k];
        expect(section.startsWith('### '), `${l} ${k}`).toBe(true);
        expect(section, `${l} ${k}`).not.toContain('Computed by');
        const i = text.indexOf(section);
        expect(i, `${l} ${k}`).toBeGreaterThan(at - 1);
        at = i;
      }
    }
    const body = renderVedicBody(payload, 'en');
    expect(body).toMatch(
      /Pack: vedic-default@1\.0\.0 \([0-9a-f]{16}\); School: default; Ayanamsa: Lahiri, 23\.721454; Node: true node; House system: Whole Sign; Day begins: sunrise; Ephemeris: astronomy-engine 2\.1\.19, scripted 1/,
    );
  });
});

describe('the parts that are not there say why, in every language', () => {
  const reasons = {
    location_required: [
      /the birth place \(latitude and longitude\) is not known/,
      /缺少出生地点/,
      /缺少出生地點/,
    ],
    place_withheld: [
      /the birth place is not part of this export/,
      /出生地点不在此次导出范围内/,
      /出生地點不在此次匯出範圍內/,
    ],
    no_sunrise: [/no sunrise or sunset on this day/, /没有日出或日落/, /沒有日出或日落/],
  } as const;
  it('without a place: the Ascendant, the houses, the weekday and the day division are "Not shown" with the reason', () => {
    const p = make({}, probeInput(birthOf({ location: undefined })));
    LOCALES.forEach((l, i) => {
      const text = full(l, p);
      const re = reasons.location_required[i] as RegExp;
      const v = vedicVariables(p, l);
      for (const k of ['lagna', 'houses', 'panchang'] as const)
        expect(v[k], `${l} ${k}`).toMatch(re);
      expect(v.grahas, l).toContain('| - |');
      expect(text, l).toMatch(i === 0 ? /Not shown: / : /未列出：/);
    });
  });
  it('withheld by the gate: the same places say the place is not part of the export, and no place part is shown', () => {
    const p = make({ withhold_place: true });
    LOCALES.forEach((l, i) => {
      const text = full(l, p);
      expect(text, l).toMatch(reasons.place_withheld[i] as RegExp);
      expect(text, l).not.toMatch(/Mesha \| 9\.0232|Rog|Rahu Kaal|\| Sunrise \||\| 日出 \|/);
    });
  });
  it('polar night: the day division says there is no sunrise, the weekday too, the Ascendant is shown', () => {
    const p = make(
      {},
      probeInput(
        birthOf({
          datetime: '2026-12-21T12:00:00+01:00',
          location: { lat: 69.6492, lon: 18.9553 },
        }),
      ),
    );
    LOCALES.forEach((l, i) => {
      expect(vedicVariables(p, l).panchang, l).toMatch(reasons.no_sunrise[i] as RegExp);
      expect(vedicVariables(p, l).lagna, l).not.toMatch(/Not shown|未列出/);
    });
  });
  it('an approximate time says the hour-dependent parts may be wrong, in every language', () => {
    const p = make({}, probeInput(birthOf({ time_known: 'approximate' })));
    expect(full('en', p)).toContain('Birth time is approximate');
    expect(full('zh-CN', p)).toContain('出生时间为大约值');
    expect(full('zh-TW', p)).toContain('出生時間為大約值');
    expect(full('en')).not.toContain('Birth time is approximate');
  });
  it('a running chain of null says none, and the Yogini lords are named by the pack’s labels', () => {
    const early = make({ as_of: '1970-01-01T00:00:00Z' });
    expect(vedicVariables(early, 'en').dasha).toContain(
      '#### Running at the as-of instant\n\n- none',
    );
    const y = make({ school: 'yogini' });
    expect(vedicVariables(y, 'en').dasha).toContain('- Lord at birth: Ulka');
    expect(vedicVariables(y, 'en').grahas).toContain('| Ulka |');
  });
});

describe('a stored payload is data: a name or an id holds no line break and no cell separator', () => {
  it('renders one plain line for each cell whatever the payload holds', () => {
    const bad: VedicPayload = JSON.parse(JSON.stringify(payload));
    const row = bad.grahas[0];
    if (!row) throw new Error('no row');
    row.rashi = 'x|y\nz';
    row.dignity = 'a|b';
    bad.labels.rashi['x|y\nz'] = 'Bad|Name\r\nLine';
    const t = vedicVariables(bad, 'en').grahas;
    expect(t).not.toContain('x|y');
    const sunRow = t.split('\n').find((l) => l.startsWith('| Sun |')) ?? '';
    expect(sunRow.match(/\|/g)).toHaveLength(11);
    expect(sunRow).not.toMatch(/[\r\n]/);
  });
  it('shows a key the labels lack as its capitalised id, never as an empty cell', () => {
    const bare: VedicPayload = JSON.parse(JSON.stringify(payload));
    bare.labels.nakshatra = {};
    expect(vedicVariables(bare, 'en').grahas).toContain('| Uttara Ashadha |');
  });
});

describe('the redaction trap (two numbers or two dates with a space between them are read as a telephone number)', () => {
  it('shows why: two dates or two longitudes with a space become [phone]; a table, the T form and commas do not', () => {
    expect(stripPhones('Venus 1978-09-04 1998-09-04')).toContain('[phone]');
    expect(stripPhones('Venus 1978-09-04..1998-09-04')).toContain('[phone]');
    expect(stripPhones('2026-01-04 06:50:39')).toContain('[phone]');
    expect(stripPhones('271.1235 140.9094')).toContain('[phone]');
    expect(stripPhones('| Venus | 1978-09-04 | 1998-09-04 |')).not.toContain('[phone]');
    expect(stripPhones('1978-09-04T13:03:24Z')).not.toContain('[phone]');
    expect(stripPhones('| 271.1235 | 140.9094 |')).not.toContain('[phone]');
  });
  const redact = createRedactor('pseudonymize', [], { keep_birth_data: true });
  const variants: [string, VedicPayload][] = [
    ['the probe at level 5', payload],
    ['the Yogini school', make({ school: 'yogini', dasha_levels: 4 })],
    ['equal houses and the mean node', make({ house_system: 'equal', node: 'mean' })],
    ['one level', make({ dasha_levels: 1 })],
    ['no place', make({}, probeInput(birthOf({ location: undefined })))],
    ['the place withheld', make({ withhold_place: true })],
    [
      'polar night',
      make(
        {},
        probeInput(
          birthOf({
            datetime: '2026-12-21T12:00:00+01:00',
            location: { lat: 69.6492, lon: 18.9553 },
          }),
        ),
      ),
    ],
    ['a later as-of instant', make({ as_of: '2026-11-26T09:00:00Z', dasha_levels: 5 })],
    ['the Julian year', make({ year_length: 'julian' })],
  ];
  it('leaves the whole render and every section unchanged under pseudonymize with keep_birth_data, for every variant, in every language', () => {
    for (const [what, p] of variants)
      for (const locale of LOCALES) {
        const text = full(locale, p);
        expect(redact.text(text), `${what} ${locale}`).toBe(text);
        expect(text, `${what} ${locale}`).not.toContain('[phone]');
        for (const [k, section] of Object.entries(vedicVariables(p, locale)))
          expect(redact.text(section), `${what} ${locale} ${k}`).toBe(section);
      }
  });
  it('holds across thirty days of births at three places (the sun times move; computed, not published values)', () => {
    const places = [
      { lat: 26.7922, lon: 82.1998 },
      { lat: 51.5072, lon: -0.1276 },
      { lat: -41.2866, lon: 174.7756 },
    ];
    for (const location of places)
      for (let d = 0; d < 30; d++) {
        const datetime = `${new Date(Date.UTC(2026, 0, 1 + d * 11, (d * 7) % 24, 17)).toISOString().slice(0, 19)}+00:00`;
        const p = make({}, probeInput(birthOf({ datetime, tz: 'UTC', location })));
        for (const locale of LOCALES) {
          const text = full(locale, p);
          expect(redact.text(text), `${location.lat} ${d} ${locale}`).toBe(text);
        }
      }
  });
});

describe('the render says no more than the names and numbers (P2)', () => {
  const words =
    /\b(auspicious|inauspicious|lucky|unlucky|favourable|unfavourable|fortunate|benefic|malefic|strong|weak|good|bad|harm\w*|danger\w*|evil|should|must|will|means?|meaning|advice|recommend\w*|suggest\w*|predict\w*|indicates?|signif\w*)\b|应该|應該|建议|建議|意味|预测|預測|吉|凶|财运|運勢|运势/i;
  it('holds no word of value, meaning, advice or forecast in any language, in any section', () => {
    for (const [what, p] of [
      ['probe', payload],
      ['yogini', make({ school: 'yogini' })],
      ['withheld', make({ withhold_place: true })],
    ] as const)
      for (const locale of LOCALES) {
        expect(full(locale, p), `${what} ${locale}`).not.toMatch(words);
        for (const [k, v] of Object.entries(vedicVariables(p, locale)))
          expect(v, `${what} ${locale} ${k}`).not.toMatch(words);
      }
  });
  it('passes the P2 lint lists of the guides (second person, predictive modals, value words) in English and Chinese', () => {
    const en = P2_LANGUAGES.en;
    const zh = P2_LANGUAGES.zh;
    const enWords = en?.rules.flatMap((r) => r.words) ?? [];
    const zhRules = zh?.rules ?? [];
    for (const locale of LOCALES) {
      const text = full(locale);
      if (locale === 'en')
        for (const w of enWords) expect(new RegExp(`\\b${w}\\b`, 'i').test(text), w).toBe(false);
      else
        for (const r of zhRules) {
          let t = text;
          for (const x of r.except ?? []) t = t.replaceAll(x, '');
          for (const w of r.words) expect(t.includes(w), `${locale} ${w}`).toBe(false);
        }
    }
  });
  it('writes the Traditional text as the other chart providers do: 資料包, 匯出, and the transliterations Lahiri and Krishnamurti with their own characters', () => {
    const tw = full('zh-TW');
    expect(tw).toContain('資料包: ');
    expect(tw).not.toContain('數據包');
    expect(tw).toContain('拉希里');
    expect(tw).not.toContain('裡');
    expect(full('zh-TW', make({ ayanamsa: 'krishnamurti' }))).toContain('克里希那穆提');
    expect(full('zh-TW', make({ withhold_place: true }))).toContain('匯出');
    expect(full('zh-TW', make({ withhold_place: true }))).not.toContain('導出');
  });
  it('writes no 会 in a Chinese string of the render', () => {
    for (const l of ['zh-CN', 'zh-TW'] as const) expect(full(l)).not.toMatch(/会|會/);
  });
  it('writes the dignity and the slot names as names with no sentence: Own, Rog and Rahu Kaal appear only as cells', () => {
    const text = full('en');
    for (const l of text.split('\n').filter((x) => /Own|Rog|Rahu Kaal/.test(x)))
      expect(l.startsWith('| ')).toBe(true);
  });
});
