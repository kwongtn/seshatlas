// The prompt variables of 八字 and western (ADR-0047): the sections are the render, split, without a footer.
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CHART_SETTINGS,
  explicitChartKeys,
  resolveChartSettings,
} from '../domain/settings.js';
import { baziFacts } from './bazi.js';
import { baziVariables, renderBaziBody } from './bazi-render.js';
import { westernFacts } from './western.js';
import { renderWesternBody, westernVariables } from './western-render.js';

const input = {
  occurred_at: '2026-10-31T12:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  gender: 'female' as const,
  birth: {
    datetime: '2000-08-16T04:00:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    time_known: 'exact' as const,
  },
};
const FOOTER = /Computed by/;

describe('baziVariables', () => {
  it('splits the render into five sections that join back to it', () => {
    const p = baziFacts(input, {});
    for (const locale of ['zh-CN', 'zh-TW', 'en']) {
      const v = baziVariables(p, locale);
      expect(Object.keys(v)).toEqual(['pillars', 'dayMaster', 'elements', 'luck', 'yearly']);
      for (const text of Object.values(v)) expect(text).not.toMatch(FOOTER);
      expect([v.pillars, '', v.dayMaster, v.elements, '', v.luck, '', v.yearly].join('\n')).toBe(
        renderBaziBody(p, locale),
      );
    }
    expect(baziVariables(p, 'zh-CN').pillars).toContain('庚辰');
    expect(baziVariables(p, 'zh-CN').dayMaster).toContain('丙');
  });
});

describe('westernVariables', () => {
  it('gives the natal chart and the transits (with the transit-to-natal table), each with the frame note', () => {
    const p = westernFacts(input, {});
    const v = westernVariables(p, 'en');
    expect(v.natal).toContain('Natal chart');
    expect(v.natal).not.toContain('Transit-to-natal');
    expect(v.transits).toContain('Transits');
    expect(v.transits).toContain('Transit-to-natal aspects');
    for (const text of Object.values(v)) {
      expect(text).toContain('Geocentric, apparent, tropical ecliptic of date');
      expect(text).toContain('Not computed: North Node');
      expect(text).not.toMatch(FOOTER);
    }
    expect(renderWesternBody(p, 'en')).toContain('### Transits');
  });

  it('has no natal part without a birth, and says so with an unusable time', () => {
    const noBirth = westernVariables(westernFacts({ ...input, birth: null }, {}), 'en');
    expect(noBirth.natal).not.toContain('Natal chart');
    const untimed = westernFacts(
      { ...input, birth: { ...input.birth, time_known: 'date_only' } },
      {},
    );
    expect(westernVariables(untimed, 'en').natal).toContain('not computed');
  });
});

describe('chart settings', () => {
  it('resolve over the defaults key by key; the orbs are overrides over the preset (ADR-0054)', () => {
    expect(resolveChartSettings(undefined)).toEqual(DEFAULT_CHART_SETTINGS);
    expect(DEFAULT_CHART_SETTINGS.western.orbs).toEqual({});
    const r = resolveChartSettings({
      ziwei: { algorithm: 'zhongzhou', fix_leap: undefined, year_divide: null },
      western: { orbs: { square: 3 } },
    });
    expect(r.ziwei).toEqual({ ...DEFAULT_CHART_SETTINGS.ziwei, algorithm: 'zhongzhou' });
    expect(r.western.orbs).toEqual({ square: 3 });
    expect(
      explicitChartKeys({
        ziwei: { algorithm: 'zhongzhou', year_divide: null },
        western: { orbs: { square: 3 } },
      }),
    ).toEqual(['ziwei.algorithm', 'western.orbs']);
  });
});
