// The Human Design render (SPEC §12.12): ids and numbers in en, zh-CN and zh-TW, one section for each payload key from
// `design_instant` to `cross`, each activation in its own table cell, the footer, and the redaction trap that the Long
// Count taught (ADR-0119): the phone pattern reads two numbers with a space between them as a telephone number.
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { stripPhones } from '../redaction/patterns.js';
import { createRedactor } from '../redaction/redactor.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import { setEphemerisBackend } from './ephemeris.js';
import { type HumanDesignPayload, humanDesignFacts } from './human-design.js';
import {
  HUMAN_DESIGN_VARIABLE_KEYS,
  humanDesignVariables,
  renderHumanDesignBody,
} from './human-design-render.js';
import { brussels, brusselsInput } from './human-design-test-util.js';
import { humanDesignProvider } from './registry.js';

afterEach(() => setEphemerisBackend(null));
const LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;
const FOOTER = 'Computed by human-design v1. This is a calculation, not an interpretation.';
let payload: HumanDesignPayload;
beforeAll(async () => {
  const pack = await loadChartPack(BUILTIN('human-design-default'));
  setEphemerisBackend(brussels());
  payload = humanDesignFacts(brusselsInput(), { chart_data: pack.data, chart_pack: pack.ref });
  setEphemerisBackend(null);
});
const full = (locale: string) => humanDesignProvider.render(payload, locale);

describe('the render of the Brussels payload (computed, not a published value)', () => {
  it('in English: the title, the design moment, two tables of 13 rows, the lists, the ids and the footer', () => {
    const text = full('en');
    expect(text.startsWith('## Human Design v1\n')).toBe(true);
    expect(text).toContain(
      '- 1992-09-11T15:51:17.044Z (UTC; the Sun 88 degrees behind its birth longitude)',
    );
    expect(text).toContain('### At birth');
    expect(text).toContain('### At the design moment');
    expect(text).toContain('| Body | Cell (gate.line.colour.tone.base) |');
    expect(text).toContain('| Sun | 26.1.1.6.5 |');
    expect(text).toContain('| Earth | 45.1.1.6.5 |');
    expect(text).toContain('| North Node | 26.5.');
    expect(text).toContain('| Sun | 47.3.2.5.4 |');
    expect(text).toContain('### Defined centres\n\n- centre-1, centre-2, centre-3, centre-7');
    expect(text).toContain('### Defined channels\n\n- 11-56, 12-22, 47-64');
    expect(text).toContain('### Type\n\n- type-4');
    expect(text).toContain('### Authority\n\n- authority-1');
    expect(text).toContain('### Profile\n\n- 1/3');
    expect(text).toContain('### Areas\n\n- 1 (definition-1)');
    expect(text).toContain('### Angle and gates\n\n- angle-1');
    expect(text).toContain(
      '- Gates (the Sun and the Earth at birth, then at the design moment): 26, 45, 47, 22',
    );
    expect(text).toContain(
      'Pack: human-design-default@1.0.0 (' +
        payload.pack.hash +
        '); School: default; Node: true node; Ephemeris: scripted 1',
    );
    expect(text.endsWith(FOOTER)).toBe(true);
    expect(
      text
        .split('\n')
        .filter((l) =>
          /^\| (Sun|Earth|Moon|North Node|South Node|Mercury|Venus|Mars|Jupiter|Saturn|Uranus|Neptune|Pluto) \|/.test(
            l,
          ),
        ),
    ).toHaveLength(26);
  });

  it('in zh-CN and zh-TW: the same ids and numbers, the structural labels in Chinese, the footer unchanged', () => {
    const cn = full('zh-CN');
    const tw = full('zh-TW');
    for (const text of [cn, tw]) {
      expect(text).toContain('| 26.1.1.6.5 |');
      expect(text).toContain('11-56, 12-22, 47-64');
      expect(text).toContain('centre-1, centre-2, centre-3, centre-7');
      expect(text).toContain('type-4');
      expect(text).toContain('authority-1');
      expect(text).toContain('1/3');
      expect(text).toContain('angle-1');
      expect(text).toContain('26, 45, 47, 22');
      expect(text.startsWith('## Human Design v1\n')).toBe(true);
      expect(text.endsWith(FOOTER)).toBe(true);
    }
    expect(cn).toContain('### 出生时');
    expect(cn).toContain('| 太阳 | 26.1.1.6.5 |');
    expect(cn).toContain('| 北交点 |');
    expect(cn).toContain('### 已定义的通道');
    expect(tw).toContain('### 出生時');
    expect(tw).toContain('| 太陽 | 26.1.1.6.5 |');
    expect(tw).toContain('| 北交點 |');
    expect(tw).toContain('### 已定義的通道');
    expect(cn).not.toBe(tw);
    expect(full('zh-HK')).toBe(tw);
    expect(full('fr')).toBe(full('en'));
    // the word the Chinese lint rejects in a catalog string (write 不用)
    expect(`${cn}${tw}`).not.toMatch(/[会會]/);
  });

  it('puts every activation in its own table cell and every list on commas', () => {
    for (const locale of LOCALES) {
      const text = full(locale);
      const rows = text.split('\n').filter((l) => /^\| \D+ \| \d/.test(l));
      expect(rows, locale).toHaveLength(26);
      for (const r of rows)
        expect(r, r).toMatch(/^\| [^|]+ \| \d{1,2}\.[1-6]\.[1-6]\.[1-6]\.[1-5] \|$/);
      // no two cells are ever on one line, and no space-separated pair of numbers occurs anywhere
      expect(text, locale).not.toMatch(/\d[ ]\d/);
      expect(text, locale).not.toMatch(/\d{1,2}-\d{1,2} \d{1,2}-\d{1,2}/);
    }
  });

  it('has the ten sections as prompt variables, each a block that the body holds in order, and no footer in them', () => {
    expect(HUMAN_DESIGN_VARIABLE_KEYS).toEqual([
      'design_instant',
      'birth',
      'design',
      'centres',
      'channels',
      'type_id',
      'authority_id',
      'profile',
      'definition_id',
      'cross',
    ]);
    for (const locale of LOCALES) {
      const v = humanDesignVariables(payload, locale);
      expect(Object.keys(v), locale).toEqual([...HUMAN_DESIGN_VARIABLE_KEYS]);
      const body = renderHumanDesignBody(payload, locale);
      let at = 0;
      for (const k of HUMAN_DESIGN_VARIABLE_KEYS) {
        const i = body.indexOf(v[k], at);
        expect(i, `${locale} ${k}`).toBeGreaterThanOrEqual(at);
        at = i + v[k].length;
        expect(v[k].startsWith('### '), k).toBe(true);
        expect(v[k], k).not.toContain('Computed by');
      }
    }
  });

  it('shows an approximate time as a line in the design-moment section, and none otherwise', () => {
    const marked = { ...payload, approximate_time: true };
    expect(humanDesignVariables(marked, 'en').design_instant).toContain(
      'Birth time is approximate',
    );
    expect(humanDesignVariables(marked, 'zh-CN').design_instant).toContain('出生时间为大约值');
    expect(humanDesignVariables(marked, 'zh-TW').design_instant).toContain('出生時間為大約值');
    expect(humanDesignVariables(payload, 'en').design_instant).not.toContain('approximate');
  });

  it('shows an unknown angle and an empty list plainly, and keeps a stored payload one plain line a cell', () => {
    const bare: HumanDesignPayload = {
      ...payload,
      centres: [],
      channels: [],
      cross: { angle_id: null, gates: [1, 2, 3, 4] },
      definition_id: 'definition-0',
      type_id: 'type|1\n',
    };
    const en = humanDesignVariables(bare, 'en');
    expect(en.centres).toContain('- none');
    expect(en.channels).toContain('- none');
    expect(en.cross).toContain('- none');
    expect(en.cross).toContain('1, 2, 3, 4');
    expect(en.definition_id).toContain('0 (definition-0)');
    expect(en.type_id).toBe('### Type\n\n- type/1 ');
    expect(humanDesignVariables(bare, 'zh-CN').centres).toContain('- 无');
    expect(humanDesignVariables(bare, 'zh-TW').centres).toContain('- 無');
  });
});

describe('the redaction trap (a number list with a space is read as a telephone number)', () => {
  it('shows why: two activations with a space between them become [phone]', () => {
    expect(stripPhones('26.1.1.6.5 45.1.1.6.5')).toContain('[phone]');
    expect(stripPhones('11-56 12-22 47-64')).toContain('[phone]');
    expect(stripPhones('| 26.1.1.6.5 | 45.1.1.6.5 |')).not.toContain('[phone]');
    expect(stripPhones('11-56, 12-22, 47-64')).not.toContain('[phone]');
    expect(stripPhones('26, 45, 47, 22')).not.toContain('[phone]');
  });

  it('leaves the whole render and every section unchanged under pseudonymize with keep_birth_data, in every language', () => {
    const redact = createRedactor('pseudonymize', [], { keep_birth_data: true });
    for (const locale of LOCALES) {
      const text = full(locale);
      expect(redact.text(text), locale).toBe(text);
      expect(redact.text(text), locale).not.toContain('[phone]');
      for (const [k, section] of Object.entries(humanDesignVariables(payload, locale)))
        expect(redact.text(section), `${locale} ${k}`).toBe(section);
    }
  });

  it('holds for a chart with many defined channels and for gates that are single digits', () => {
    const many: HumanDesignPayload = {
      ...payload,
      channels: ['1-8', '2-14', '3-60', '4-63', '5-15', '6-59', '7-31', '9-52'],
      centres: [
        'centre-1',
        'centre-2',
        'centre-3',
        'centre-4',
        'centre-5',
        'centre-6',
        'centre-7',
        'centre-8',
        'centre-9',
      ],
      cross: { angle_id: 'angle-1', gates: [1, 2, 3, 4] },
    };
    const redact = createRedactor('pseudonymize', [], { keep_birth_data: true });
    for (const locale of LOCALES) {
      const text = humanDesignProvider.render(many, locale);
      expect(redact.text(text), locale).toBe(text);
    }
  });
});

describe('the render says no more than the numbers (P2)', () => {
  it('holds no name, no meaning and no advice of the tradition in any language', () => {
    const words =
      /generator|manifest|projector|reflector|emotional|splenic|sacral|solar plexus|ajna|bodygraph|incarnation|\brave\b|strategy|signature|not-self|jovian|\b(should|must|will|means?|meaning|advice|recommend|suggest)\b|应该|應該|建议|建議|意味|预测|預測/i;
    for (const locale of LOCALES) expect(full(locale), locale).not.toMatch(words);
    for (const locale of LOCALES)
      for (const [k, v] of Object.entries(humanDesignVariables(payload, locale)))
        expect(v, `${locale} ${k}`).not.toMatch(words);
  });
});
