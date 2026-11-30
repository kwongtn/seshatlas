// The Feng Shui render (SPEC §12.14): names and numbers in en, zh-CN and zh-TW, one section for each of kua, flying_stars and annual, each
// palace and each number in its own table cell, the two fixed sentences, the footer, and the redaction trap that the Long Count taught
// (ADR-0119): the phone pattern reads a row of digits with spaces, or two numbers joined by a hyphen, as a telephone number. Every
// vector is computed, not a published value.
import { beforeAll, describe, expect, it } from 'vitest';
import { p2Findings } from '../guides/p2.js';
import { stripPhones } from '../redaction/patterns.js';
import { createRedactor } from '../redaction/redactor.js';
import { type FengShuiPayload, fengShuiFacts } from './feng-shui.js';
import {
  FENG_SHUI_VARIABLE_KEYS,
  fengShuiVariables,
  renderFengShuiBody,
} from './feng-shui-render.js';
import {
  birthAt,
  type FengShuiPack,
  loadFengShuiPack,
  optionsOf,
  personInput,
  propertyInput,
} from './feng-shui-test-util.js';
import { fengShuiProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';

const LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;
const FOOTER = 'Computed by feng-shui v1. This is a calculation, not an interpretation.';
let pack: FengShuiPack;
const make = (input: ProviderInput, extra: ProviderOptions = {}): FengShuiPayload =>
  fengShuiFacts(input, optionsOf(pack, extra));
let full: FengShuiPayload; // all three blocks, with a month
let kuaOnly: FengShuiPayload;
let flyingOnly: FengShuiPayload;
let yearOnly: FengShuiPayload;
beforeAll(async () => {
  pack = await loadFengShuiPack();
  const person = personInput(birthAt('1990-07-01T12:00:00+08:00'), 'female');
  full = make(
    { ...person, property: { facing_degrees: 165, period: 9 } },
    { target: '2026-03-05' },
  );
  kuaOnly = make(person);
  flyingOnly = make(propertyInput({ facing_degrees: 90, period: 5 }));
  yearOnly = make(propertyInput({ facing_degrees: 90, period: 5 }), { target: '2026' });
});
const all = () => [full, kuaOnly, flyingOnly, yearOnly];
const render = (p: FengShuiPayload, locale: string) => fengShuiProvider.render(p, locale);

describe('the render of a chart with every block', () => {
  it('in English: the title, the three sections, the tables with every value in its own cell, the two fixed sentences and the footer', () => {
    const text = render(full, 'en');
    expect(text.startsWith('## Feng Shui v1\n')).toBe(true);
    for (const h of [
      '### Kua',
      '### Flying Stars',
      '### Annual stars',
      '#### Three Killings',
      '#### Month',
    ])
      expect(text, h).toContain(h);
    expect(text).toContain('- Kua number: 8 (from 5)');
    expect(text).toContain('| N | Wu Gui (五鬼) |');
    expect(text).toContain('| SW | Sheng Qi (生气) |');
    expect(text).toContain('- Facing: 165.0 degrees, mountain Bing (丙), palace S');
    expect(text).toContain('- Sitting: mountain Ren (壬), palace N');
    expect(text).toContain('- Period: 9 (typed)');
    expect(text).toContain('- Mountain plate centre: 5 Yellow (五黄), forward');
    expect(text).toContain('- Water plate centre: 4 Green (四绿), reverse');
    // the nine palaces in the drawing order, one number in each cell
    expect(text).toContain('| Palace | Base | Mountain | Water |');
    expect(text).toContain('| SE | 8 | 4 | 5 |');
    expect(text).toContain('| centre | 9 | 5 | 4 |');
    expect(text).toContain('| Jie Sha (劫煞) | Hai (亥) | Hai (亥) | NW |');
    expect(text).toContain('- Star 5 in the palace: S');
    expect(text).toContain('- Tai Sui: Wu (午), mountain Wu (午), palace S');
    // the two fixed sentences of SPEC 12.14 and the statement that no replacement star is applied
    expect(text).toContain(
      'Facing as measured with a compass; no correction for magnetic declination is applied.',
    );
    expect(text).toContain('Years and months turn at 00:00 of the 立春 and 節 dates.');
    expect(text).toContain('No replacement star is applied: this is the original chart.');
    expect(text.trimEnd().endsWith(FOOTER)).toBe(true);
    expect(text).toContain('Pack: feng-shui-default@1.0.0 (');
  });

  it('in Chinese: the same sections with the names of the payload (Simplified for zh-CN, Traditional for zh-TW)', () => {
    const cn = render(full, 'zh-CN');
    const tw = render(full, 'zh-TW');
    expect(cn).toContain('## 风水 v1');
    expect(cn).toContain('| 西南 | 生气 |');
    expect(cn).toContain('朝向为罗盘实测读数，不作磁偏角修正。');
    expect(cn).toContain('年和月在立春与各节当天的 00:00 更替。');
    expect(tw).toContain('## 風水 v1');
    expect(tw).toContain('| 西南 | 生氣 |');
    expect(tw).toContain('朝向為羅盤實測讀數，不作磁偏角修正。');
    expect(tw).toContain('年和月在立春與各節當天的 00:00 更替。');
    for (const text of [cn, tw]) expect(text.trimEnd().endsWith(FOOTER)).toBe(true);
    expect(cn).not.toMatch(/[會會]/);
    expect(tw).not.toMatch(/会/);
  });

  it('says which blocks it could not compute and why, in each language, and never leaves a section out', () => {
    const k = render(kuaOnly, 'en');
    expect(k).toContain('### Flying Stars\n\n- Not computed: no facing is typed');
    expect(k).toContain(
      '### Annual stars\n\n- Not computed: no year or date is typed in Settings (there is no default)',
    );
    expect(render(flyingOnly, 'en')).toContain(
      '### Kua\n\n- Not computed: the birth data is missing',
    );
    expect(render(flyingOnly, 'zh-CN')).toContain('- 未计算: 缺少出生资料');
    expect(render(flyingOnly, 'zh-TW')).toContain('- 未計算: 缺少出生資料');
    const y = render(yearOnly, 'en');
    expect(y).toContain('- Target: 2026');
    expect(y).not.toContain('#### Month');
  });

  it('flags an approximate birth time beside the block that read it', () => {
    const p = make(personInput(birthAt('2024-02-04T12:00:00+08:00', 'approximate'), 'male'));
    expect(render(p, 'en')).toContain('Birth time is approximate: the year read may be wrong');
    expect(render(kuaOnly, 'en')).not.toContain('approximate');
  });

  it('gives the sections as prompt variables with no footer, and the render is the sections in order', () => {
    expect(FENG_SHUI_VARIABLE_KEYS).toEqual(['kua', 'flying_stars', 'annual']);
    for (const locale of LOCALES) {
      const v = fengShuiVariables(full, locale);
      expect(Object.keys(v)).toEqual(['kua', 'flying_stars', 'annual']);
      const body = renderFengShuiBody(full, locale);
      let at = 0;
      for (const k of FENG_SHUI_VARIABLE_KEYS) {
        expect(v[k], `${locale} ${k}`).not.toContain('Computed by');
        const i = body.indexOf(v[k], at);
        expect(i, `${locale} ${k}`).toBeGreaterThanOrEqual(at);
        at = i;
      }
    }
  });

  it('renders a stored payload without the pack: the names come from the payload', () => {
    const stored = JSON.parse(JSON.stringify(full)) as FengShuiPayload;
    for (const l of LOCALES) expect(render(stored, l)).toBe(render(full, l));
  });

  it('renders an older stored payload, whose labels.mountain holds only the mountains it uses, as before (R-7.2)', () => {
    const older = JSON.parse(JSON.stringify(full)) as FengShuiPayload;
    const f = older.flying_stars;
    const a = older.annual;
    if (f.status !== 'ok' || a.status !== 'ok') throw new Error('no flying stars or annual block');
    const usedKeys = new Set([
      f.facing.mountain,
      f.sitting.mountain,
      a.tai_sui.mountain,
      ...a.three_killings.map((k) => k.mountain),
    ]);
    expect(Object.keys(full.labels.mountain)).toHaveLength(24);
    older.labels.mountain = Object.fromEntries(
      Object.entries(older.labels.mountain).filter(([k]) => usedKeys.has(k)),
    );
    expect(Object.keys(older.labels.mountain).length).toBeLessThan(10);
    for (const l of LOCALES) expect(render(older, l)).toBe(render(full, l));
    expect(JSON.stringify(fengShuiVariables(older, 'en'))).toBe(
      JSON.stringify(fengShuiVariables(full, 'en')),
    );
  });

  it('renders a hostile stored payload as plain cells: no line break, no pipe, no control character', () => {
    const hostile = JSON.parse(JSON.stringify(full)) as FengShuiPayload;
    hostile.labels.mansion['sheng-qi'] = {
      en: `a|b\nc${String.fromCharCode(0x202e)}<d>`,
      'zh-CN': 'x|\ny',
    };
    hostile.labels.mountain.bing = { en: 'm|\n' };
    const text = render(hostile, 'en');
    for (const line of text.split('\n').filter((l) => l.startsWith('| '))) {
      const cells = line.split('|').slice(1, -1);
      expect(cells.length === 2 || cells.length === 4, line).toBe(true);
    }
    expect(text.replaceAll('\n', '')).not.toMatch(/\p{C}/u);
  });
});

describe('the redaction trap (a row of digits with spaces is read as a telephone number)', () => {
  it('shows why: a plate on one line becomes [phone], a cell per number does not', () => {
    expect(stripPhones('8 4 6 7 9 2 3 5 1')).toContain('[phone]');
    expect(stripPhones('157.5-172.5')).toContain('[phone]');
    expect(stripPhones('1864 2044')).toContain('[phone]');
    expect(stripPhones('| 8 | 4 | 6 |')).not.toContain('[phone]');
    expect(stripPhones('| 157.5 | 172.5 |')).not.toContain('[phone]');
  });

  it('is left unchanged by the redactor under pseudonymize with the birth data kept, in every locale and every block, section and variable', () => {
    const redact = createRedactor('pseudonymize', [], { keep_birth_data: true });
    for (const p of all())
      for (const locale of LOCALES) {
        const text = render(p, locale);
        expect(redact.text(text), locale).toBe(text);
        expect(redact.text(text), locale).not.toContain('[phone]');
        for (const [k, section] of Object.entries(fengShuiVariables(p, locale)))
          expect(redact.text(section), `${locale} ${k}`).toBe(section);
      }
  });

  it('puts no run of numbers separated by spaces, and no two numbers joined by a hyphen, on any line of the render (a date is the one hyphenated value)', () => {
    for (const p of all())
      for (const locale of LOCALES)
        for (const line of render(p, locale).split('\n')) {
          expect(line, line).not.toMatch(/\d\s+\d/);
          expect(line.replace(/\d{4}-\d{2}-\d{2}/g, ''), line).not.toMatch(/\d-\d/);
        }
  });
});

describe('names and numbers only (P2)', () => {
  it('holds no meaning word, no second person, no future tense and no good or bad word in any language, block or unavailable reason', () => {
    const bad =
      /\b(auspicious|inauspicious|lucky|unlucky|favou?rable|fortunate|ominous|good|bad|harm|danger|evil)\b|[吉凶兇会會]/i;
    const reasons: FengShuiPayload[] = [
      ...all(),
      make(
        personInput(birthAt('2024-02-04T12:00:00+08:00', 'date_only'), 'male', {
          property: { facing_degrees: 1, period: 2 },
        }),
      ),
      make(
        personInput(birthAt('1990-07-01T12:00:00+08:00'), null, {
          property: { facing_degrees: 1, period: 2 },
        }),
      ),
      make(
        personInput(birthAt('1990-07-01T12:00:00+08:00'), 'other', {
          property: { facing_degrees: 1, period: 2 },
        }),
      ),
      make(propertyInput({ facing_degrees: 1, period: 2 }), { target: '1500' }),
    ];
    for (const p of reasons)
      for (const locale of LOCALES) {
        const text = render(p, locale);
        expect(text.match(bad), `${locale}: ${text.match(bad)?.[0]}`).toBeNull();
        expect(p2Findings(text, locale), locale).toEqual([]);
      }
  });

  it('names no class of the eight mansions or of the nine stars: no grouping word in the render', () => {
    for (const locale of LOCALES)
      expect(render(full, locale)).not.toMatch(/\b(class|rank|tier|grade|score|verdict)\b/i);
  });
});
