// The KP render (SPEC §12.17): names and numbers in en, zh-CN and zh-TW, one section for each of planets and cusps, every value in its
// own table cell, the footer, and the redaction trap that the Long Count taught (ADR-0119): the phone pattern reads two numbers with a
// space between them as a telephone number. The footer is added by the provider of the registry (phase 2); here it is `providerFooter`.
import { afterEach, describe, expect, it } from 'vitest';
import { P2_LANGUAGES } from '../guides/p2-words.js';
import { stripPhones } from '../redaction/patterns.js';
import { createRedactor } from '../redaction/redactor.js';
import { type EphemerisBackend, setEphemerisBackend } from './ephemeris.js';
import { KP, type KpPayload, kpFacts } from './kp.js';
import { KP_VARIABLE_KEYS, kpVariables, renderKpBody } from './kp-render.js';
import { birthOf, CUSPS, kpFiles, POLAR, probeBackend, probeInput, SKY } from './kp-test-util.js';
import { type ProviderOptions, providerFooter } from './types.js';

afterEach(() => setEphemerisBackend(null));
const LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;
const FOOTER = 'Computed by kp v1. This is a calculation, not an interpretation.';
const files = kpFiles();
function make(
  extra: ProviderOptions = {},
  input = probeInput(),
  backend: EphemerisBackend = probeBackend(),
): KpPayload {
  setEphemerisBackend(backend);
  const p = kpFacts(input, { chart_data: files, chart_pack: 'kp-default@1.0.0', ...extra });
  setEphemerisBackend(null);
  return p;
}
const payload = make();
const full = (locale: string, p: KpPayload = payload) =>
  `${renderKpBody(p, locale)}\n\n${providerFooter(KP)}`;
/** The probe sky and cusps turned by `shift` degrees (so the lords, the rows and the digits vary; computed, not a published value). */
const turned = (shift: number): EphemerisBackend => {
  const b = probeBackend();
  const t = (x: number) => (x + shift) % 360;
  return {
    ...b,
    body: (q) => {
      const r = b.body(q);
      return r.ok ? { ...r, lon: t(r.lon) } : r;
    },
    houses: (q) => {
      const r = b.houses(q);
      return r.ok ? { ...r, cusps: CUSPS.map(t) } : r;
    },
  };
};

describe('the render of the probe payload (computed, not a published value)', () => {
  it('in English: the title, two sections, the tables with every value in its own cell, the pack line and the footer', () => {
    const text = full('en');
    expect(text.startsWith('## KP (Krishnamurti Paddhati) v1\n')).toBe(true);
    expect(text.endsWith(FOOTER)).toBe(true);
    for (const h of ['### Planets', '### Cusps']) expect(text, h).toContain(h);
    expect(text).toContain(
      '| Body | Sidereal longitude | Sign | Degree | Nakshatra | Sign lord | Star lord | Sub lord | Sub-sub lord |',
    );
    expect(text).toContain(
      '| Sun | 271.2203 | Makara | 1.2203 | Uttara Ashadha | Saturn | Sun | Rahu | Mars |',
    );
    expect(text).toContain(
      '| Moon | 141.0062 | Simha | 21.0062 | Purva Phalguni | Sun | Venus | Jupiter | Venus |',
    );
    expect(text).toContain(
      '| Ketu | 112.9481 | Karka | 22.9481 | Ashlesha | Moon | Mercury | Moon | Mercury |',
    );
    expect(text).toContain('- House system: Placidus\n');
    expect(text).toContain(
      '| Cusp | Sidereal longitude | Sign | Degree | Nakshatra | Sign lord | Star lord | Sub lord | Sub-sub lord |',
    );
    expect(text).toContain(
      '| 1 | 9.1200 | Mesha | 9.1200 | Ashvini | Mars | Ketu | Jupiter | Rahu |',
    );
    expect(text).toContain(
      '| 12 | 328.9221 | Kumbha | 28.9221 | Purva Bhadrapada | Saturn | Jupiter | Sun | Rahu |',
    );
    expect(text).toContain('Pack: kp-default@1.0.0 (');
    expect(text).toContain('Ayanamsa: Krishnamurti, 23.624602');
    expect(text).toContain('Node: true node; Sub-sub level: on; House system: Placidus');
    expect(text).toContain('Ephemeris: scripted 1');
  });
  it('in Chinese: the names of the nine, the two section titles, the same numbers (Simplified and Traditional)', () => {
    const cn = full('zh-CN');
    expect(cn.startsWith('## KP（Krishnamurti Paddhati） v1\n')).toBe(true);
    expect(cn).toContain('### 行星');
    expect(cn).toContain('### 宫头');
    expect(cn).toContain(
      '| 太阳 | 271.2203 | Makara | 1.2203 | Uttara Ashadha | 土星 | 太阳 | 罗睺 | 火星 |',
    );
    expect(cn).toContain(
      '| 计都 | 112.9481 | Karka | 22.9481 | Ashlesha | 月亮 | 水星 | 月亮 | 水星 |',
    );
    expect(cn).toContain('| 1 | 9.1200 | Mesha | 9.1200 | Ashvini | 火星 | 计都 | 木星 | 罗睺 |');
    expect(cn).toContain('宫位制: 普拉西德制');
    expect(cn.endsWith(FOOTER)).toBe(true);
    const tw = full('zh-TW');
    expect(tw).toContain('資料包: kp-default@1.0.0');
    expect(tw).toContain('宮頭');
    expect(tw).toContain('| 太陽 | 271.2203 |');
    expect(tw).toContain('| 計都 | 112.9481 |');
    expect(tw).toContain('克里希那穆提');
    expect(tw.endsWith(FOOTER)).toBe(true);
  });
  it('writes the sub-sub column as a dash while the level is off, and says so on the pack line', () => {
    const off = make({ sub_sub: false });
    const text = full('en', off);
    expect(text).toContain(
      '| Sun | 271.2203 | Makara | 1.2203 | Uttara Ashadha | Saturn | Sun | Rahu | - |',
    );
    expect(text).toContain('Sub-sub level: off');
    expect(full('zh-CN', off)).toContain('再细分层: 关');
  });
  it('shows the mean node under that name', () => {
    const t = full('en', make({ node: 'mean' }));
    expect(t).toContain('Node: mean node');
    expect(t).toContain(
      '| Rahu | 294.0814 | Makara | 24.0814 | Dhanishta | Saturn | Mars | Mars | Moon |',
    );
  });
  it('says why the cusps are not shown, in three languages, and shows no cusp row', () => {
    for (const [what, p, en, cn, tw] of [
      [
        'no place',
        make({}, probeInput(birthOf({ location: undefined }))),
        'Not shown: the birth place (latitude and longitude) is not known',
        '未列出：缺少出生地点（经纬度）',
        '未列出：缺少出生地點（經緯度）',
      ],
      [
        'withheld',
        make({ withhold_place: true }),
        'Not shown: the birth place is not part of this export',
        '未列出：出生地点不在此次导出范围内',
        '未列出：出生地點不在此次匯出範圍內',
      ],
    ] as const) {
      expect(full('en', p), what).toContain(en);
      expect(full('zh-CN', p), what).toContain(cn);
      expect(full('zh-TW', p), what).toContain(tw);
      expect(kpVariables(p, 'en').cusps, what).not.toContain('| 1 |');
      expect(full('en', p), what).toContain('| Sun | 271.2203 |');
    }
  });
  it('names the system actually used inside the polar circle and says why', () => {
    const p = make({}, probeInput(birthOf({ location: { ...POLAR } })));
    expect(kpVariables(p, 'en').cusps).toContain(
      '- House system: Porphyry; this system is undefined inside the polar circle; Porphyry is used',
    );
    expect(kpVariables(p, 'zh-CN').cusps).toContain(
      '宫位制: 波菲利制; 极圈内此宫位制无定义，改用波菲利制',
    );
    expect(kpVariables(p, 'zh-TW').cusps).toContain('極圈內此宮位制無定義，改用波菲利制');
    expect(kpVariables(payload, 'en').cusps).not.toContain('polar');
  });
  it('flags an approximate time in the planets section, in three languages', () => {
    const p = make({}, probeInput(birthOf({ time_known: 'approximate' })));
    expect(kpVariables(p, 'en').planets).toContain(
      'Birth time is approximate: the Moon, the cusps and every part that depends on them may be wrong',
    );
    expect(full('zh-CN', p)).toContain('出生时间为大约值');
    expect(full('zh-TW', p)).toContain('出生時間為大約值');
    expect(full('en')).not.toContain('Birth time is approximate');
  });
  it('gives the sections as the prompt variables {{kp.planets}} and {{kp.cusps}}, without a footer, in the order of the render', () => {
    expect(KP_VARIABLE_KEYS).toEqual(['planets', 'cusps']);
    for (const locale of LOCALES) {
      const v = kpVariables(payload, locale);
      expect(Object.keys(v)).toEqual(['planets', 'cusps']);
      for (const section of Object.values(v)) {
        expect(full(locale)).toContain(section);
        expect(section).not.toContain('Computed by');
      }
    }
  });
});

describe('a stored payload is data: a name or an id holds no line break and no cell separator', () => {
  it('renders one plain line for each cell whatever the payload holds', () => {
    const bad: KpPayload = JSON.parse(JSON.stringify(payload));
    const row = bad.planets[0];
    if (!row) throw new Error('no row');
    row.rashi = 'x|y\nz';
    row.sub_lord = 'a|b';
    bad.labels.rashi['x|y\nz'] = 'Bad|Name\r\nLine';
    const t = kpVariables(bad, 'en').planets;
    expect(t).not.toContain('x|y');
    const sunRow = t.split('\n').find((l) => l.startsWith('| Sun |')) ?? '';
    expect(sunRow.match(/\|/g)).toHaveLength(10);
    expect(sunRow).not.toMatch(/[\r\n]/);
  });
  it('shows a key the labels lack as its capitalised id, never as an empty cell', () => {
    const bare: KpPayload = JSON.parse(JSON.stringify(payload));
    bare.labels = { rashi: {}, nakshatra: {}, lord: {} };
    expect(kpVariables(bare, 'en').planets).toContain('| Makara | 1.2203 | Uttara Ashadha |');
  });
  it('renders a payload stored before R-5c2 (no table, the used names only) as one with the table: the render reads one name at a time', () => {
    const older: Record<string, unknown> = JSON.parse(JSON.stringify(payload));
    delete older.table;
    const used = (all: Record<string, string>, ids: Set<string>) =>
      Object.fromEntries(Object.entries(all).filter(([k]) => ids.has(k)));
    const rows = [...payload.planets, ...(payload.cusps.status === 'ok' ? payload.cusps.rows : [])];
    const lords = new Set(
      rows.flatMap((r) => [r.sign_lord, r.star_lord, r.sub_lord, r.sub_sub_lord ?? '']),
    );
    older.labels = {
      rashi: payload.labels.rashi,
      nakshatra: used(payload.labels.nakshatra, new Set(rows.map((r) => r.nakshatra))),
      lord: used(payload.labels.lord, lords),
    };
    const old = older as unknown as KpPayload;
    expect(Object.keys(old.labels.nakshatra).length).toBeLessThan(27);
    for (const l of LOCALES) expect(full(l, old), l).toBe(full(l));
    expect(JSON.stringify(kpVariables(old, 'en'))).toBe(JSON.stringify(kpVariables(payload, 'en')));
    // and the table itself is never rendered: no arcsecond of it is in a text
    expect(full('en')).not.toContain('1296000');
    expect(full('en')).not.toContain('table');
  });
  it('holds exactly nine cells in every row of both tables', () => {
    for (const locale of LOCALES)
      for (const line of full(locale)
        .split('\n')
        .filter((l) => /^\| (\d+|[^-]) /.test(l)))
        expect(line.match(/\|/g), line).toHaveLength(10);
  });
});

describe('the redaction trap (two numbers with a space between them are read as a telephone number)', () => {
  it('shows why: two longitudes with a space become [phone], and so do the arcseconds of a row; a table row does not', () => {
    expect(stripPhones('271.2203 292.9481 112.9481')).toContain('[phone]');
    expect(stripPhones('9.1200 39.9458 64.8771 88.7383')).toContain('[phone]');
    expect(stripPhones('0 2800 10800 13200')).toContain('[phone]');
    expect(
      stripPhones(
        '| Sun | 271.2203 | Makara | 1.2203 | Uttara Ashadha | Saturn | Sun | Rahu | Mars |',
      ),
    ).not.toContain('[phone]');
    expect(stripPhones('| 189 | 270.0000 | 271.2222 |')).not.toContain('[phone]');
    expect(stripPhones('Ayanamsa 23.624602 degrees')).not.toContain('[phone]');
  });
  const redact = createRedactor('pseudonymize', [], { keep_birth_data: true });
  const variants: [string, KpPayload][] = [
    ['the probe', payload],
    ['the mean node', make({ node: 'mean' })],
    ['no sub-sub level', make({ sub_sub: false })],
    ['no place', make({}, probeInput(birthOf({ location: undefined })))],
    ['the place withheld', make({ withhold_place: true })],
    ['an approximate time', make({}, probeInput(birthOf({ time_known: 'approximate' })))],
    ['the polar circle', make({}, probeInput(birthOf({ location: { ...POLAR } })))],
  ];
  it('leaves the whole render and every section unchanged under pseudonymize with keep_birth_data, for every variant, in every language', () => {
    for (const [what, p] of variants)
      for (const locale of LOCALES) {
        const text = full(locale, p);
        expect(redact.text(text), `${what} ${locale}`).toBe(text);
        expect(text, `${what} ${locale}`).not.toContain('[phone]');
        for (const [k, section] of Object.entries(kpVariables(p, locale)))
          expect(redact.text(section), `${what} ${locale} ${k}`).toBe(section);
      }
  });
  it('holds across 50 turns of the sky and the cusps (the digits and the lords move; computed, not published values)', () => {
    for (let k = 0; k < 50; k++) {
      const p = make({}, probeInput(), turned(k * 7.3));
      for (const locale of LOCALES) {
        const text = full(locale, p);
        expect(redact.text(text), `${k} ${locale}`).toBe(text);
      }
    }
  });
});

describe('the render says no more than the names and numbers (P2)', () => {
  const words =
    /\b(auspicious|inauspicious|lucky|unlucky|favourable|unfavourable|fortunate|benefic|malefic|strong|weak|good|bad|harm\w*|danger\w*|evil|should|must|will|means?|meaning|advice|recommend\w*|suggest\w*|predict\w*|indicates?|signif\w*|ruling|horary|house of)\b|应该|應該|建议|建議|意味|预测|預測|吉|凶|财运|運勢|运势/i;
  const all = [
    ['probe', payload],
    ['withheld', make({ withhold_place: true })],
    ['polar', make({}, probeInput(birthOf({ location: { ...POLAR } })))],
  ] as const;
  it('holds no word of value, meaning, advice or forecast in any language, in any section', () => {
    for (const [what, p] of all)
      for (const locale of LOCALES) {
        expect(full(locale, p), `${what} ${locale}`).not.toMatch(words);
        for (const [k, v] of Object.entries(kpVariables(p, locale)))
          expect(v, `${what} ${locale} ${k}`).not.toMatch(words);
      }
  });
  it('passes the P2 lint lists of the guides (second person, predictive modals, value words) in English and Chinese', () => {
    const enWords = P2_LANGUAGES.en?.rules.flatMap((r) => r.words) ?? [];
    const zhRules = P2_LANGUAGES.zh?.rules ?? [];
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
  it('writes the Traditional text as the other chart providers do: 資料包 and 匯出, not 數據包 or 導出', () => {
    const tw = full('zh-TW');
    expect(tw).toContain('資料包: ');
    expect(tw).not.toContain('數據包');
    expect(full('zh-TW', make({ withhold_place: true }))).toContain('匯出');
    expect(full('zh-TW', make({ withhold_place: true }))).not.toContain('導出');
  });
  it('writes no 会 in a Chinese string of the render, and does not reuse the Ziwei words 主星 or 宫 for a lord', () => {
    for (const l of ['zh-CN', 'zh-TW'] as const) {
      const text = full(l);
      expect(text).not.toMatch(/会|會/);
      expect(text).not.toMatch(/主星/);
    }
  });
  it('writes a lord, a sign and a nakshatra as names in cells, never in a sentence', () => {
    const text = full('en');
    for (const l of text.split('\n').filter((x) => /Placidus|Porphyry/.test(x)))
      expect(l.startsWith('- ') || l.startsWith('Pack:')).toBe(true);
    for (const l of text.split('\n').filter((x) => /Ashvini|Makara|Rahu/.test(x)))
      expect(l.startsWith('|')).toBe(true);
  });
  it('carries the sky into the render unchanged: the longitude of a body appears once in its own cell', () => {
    const text = full('en');
    for (const [b, lon] of Object.entries(SKY).filter(([b]) => !b.includes('mean')))
      if (b !== 'true_node') expect(text, b).toContain(`| ${lon.toFixed(4)} |`);
  });
});
