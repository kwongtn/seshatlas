// How a saved picture reads under "What has left the system" (ADR-0073, ADR-0074): the file type from the record's own `format`,
// the rest as before. A record written before PNG existed (an SVG with no text mode) keeps its wording.
import type { ChartRef } from '@seshatlas/core';
import { afterEach, describe, expect, it } from 'vitest';
import { setUiLocale } from '../i18n/index.svelte.js';
import { chartRecordWords } from './records.js';

const ref = (over: Partial<ChartRef>): ChartRef => ({
  kind: 'entity_chart',
  providers: ['western-astrology'],
  as_of: '2026-06-15',
  language: 'en',
  view: 'western',
  theme: 'dark',
  header: 'label',
  ...over,
});
const file = { destination: 'file', prompt_ref: null } as const;

afterEach(() => setUiLocale('en'));

describe('chartRecordWords', () => {
  it.each([
    ['svg', 'live', 'Saved as an SVG file'],
    ['svg', 'outlined', 'Saved as an SVG file'],
    ['svg', undefined, 'Saved as an SVG file'],
    ['png', 'outlined', 'Saved as a PNG picture'],
  ] as const)(
    'a %s with %s text says %s, and the same words for the chart',
    (format, text_mode, where) => {
      const words = chartRecordWords(file, ref({ format, ...(text_mode ? { text_mode } : {}) }));
      expect(words.where).toBe(where);
      expect(words.what).toBe(
        'Western wheel, dark colours, header with label, read as of Jun 15, 2026',
      );
    },
  );

  it.each([
    ['vedic-north', 'Vedic, North Indian layout'],
    ['vedic-south', 'Vedic, South Indian layout'],
  ] as const)('a saved Vedic square (%s) is named by its layout (MM.5f)', (view, chart) => {
    const words = chartRecordWords(file, ref({ providers: ['vedic'], view, format: 'svg' }));
    expect(words.what).toBe(`${chart}, dark colours, header with label, read as of Jun 15, 2026`);
  });

  it('a saved picture of a diagram pack that is not installed reads as such, and does not fail (ADR-0132)', async () => {
    const pack = { id: 'kwongtn/demo', version: '1.0.0' };
    const words = chartRecordWords(
      file,
      ref({ providers: ['vedic'], view: 'pack:kwongtn/demo/ring', format: 'svg', pack }),
    );
    expect(words.state).toBe('diagram_pack_not_installed');
    expect(words.where).toBe('Saved as an SVG file');
    expect(words.what).toBe(
      'kwongtn/demo@1.0.0, diagram pack not installed, dark colours, header with label, read as of Jun 15, 2026',
    );
    // A record with the kind but no pack field still reads, named by the kind.
    expect(
      chartRecordWords(file, ref({ view: 'pack:kwongtn/demo/ring', format: 'png' })).what,
    ).toContain('pack:kwongtn/demo/ring, diagram pack not installed');
    // A built-in picture has no such state.
    expect(chartRecordWords(file, ref({ format: 'svg' })).state).toBeUndefined();
    await setUiLocale('zh-CN');
    expect(
      chartRecordWords(file, ref({ view: 'pack:kwongtn/demo/ring', format: 'svg', pack })).what,
    ).toContain('未安装图示包');
  });

  it('is worded by the viewer’s language', async () => {
    await setUiLocale('zh-CN');
    expect(chartRecordWords(file, ref({ format: 'png' })).where).toBe('已存为 PNG 图片');
    expect(chartRecordWords(file, ref({ format: 'svg' })).where).toBe('已存为 SVG 文件');
  });

  it('a copy keeps its own words', () => {
    const words = chartRecordWords({ destination: 'clipboard', prompt_ref: null }, ref({}));
    expect(words.where).not.toMatch(/Saved as/);
    expect(words.what).toContain('Birth chart as Markdown');
  });
});
