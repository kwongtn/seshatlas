// The registration guard (MM.0, docs/handoffs/mm-contracts.md 5.2): a new id in core's `CHART_PROVIDER_IDS` must be handled
// here too. The types already fail to compile for most places (`Record<ChartProvider, ...>`, an exhaustive `switch`); this
// test fails the run for the places a type cannot see (a catalog key, the remembered tab, the language note at run time).
import { BUILTIN_CHART_IDS, CHART_PROVIDER_IDS } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import enCharts from '../i18n/en/charts.js';
import zhCNCharts from '../i18n/zh-CN/charts.js';
import { CHART_TAB } from './copy.js';
import { EXPORT_KINDS } from './export.js';
import { languageNote } from './language.js';
import { known } from './last-chart.svelte.js';
import { kindOf } from './print.js';

describe('every chart id is registered on the web side', () => {
  it.each(CHART_PROVIDER_IDS)('%s', (id) => {
    const key = CHART_TAB[id];
    expect(key, 'a tab label in CHART_TAB').toBeDefined();
    expect(enCharts, 'en').toHaveProperty(key);
    expect(zhCNCharts, 'zh-CN').toHaveProperty(key);
    expect(known(id), 'the remembered tab (last-chart known())').toBe(true);
    expect(() => languageNote(id, 'en'), 'a language mapping').not.toThrow();
    expect(EXPORT_KINDS[id], 'a picture list ([] when it has none)').toBeInstanceOf(Array);
    // A print address for a chart with a picture, and null (no print view) for one without.
    if (EXPORT_KINDS[id].length > 0) expect(kindOf(id), 'a print address').toBeTruthy();
    else expect(kindOf(id), 'no picture, so no print address').toBeNull();
  });

  it('the built-in ids are a subset of the closed list, and nothing else is remembered', () => {
    const all: readonly string[] = CHART_PROVIDER_IDS;
    for (const id of BUILTIN_CHART_IDS) expect(all).toContain(id);
    expect(known('not-a-chart')).toBe(false);
    expect(known(null)).toBe(false);
  });
});
