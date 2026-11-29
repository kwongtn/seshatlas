// The setting `chart_diagrams` (CP phase 3, ADR-0134 item 7): the pack kinds a person chose, next to `chart_styles`. Optional, strict, at
// most 32 distinct valid kind ids. It is part of the whole settings document (PUT keeps a stored group the body omits: the server iterates
// `SettingsInput.shape`, so this key is covered without server code).
import { describe, expect, it } from 'vitest';
import { CHART_DIAGRAMS_MAX, ChartDiagrams, Settings, SettingsInput } from './settings.js';

const kind = (n: number) => `pack:demo-pack/ring-${n}`;
const kinds = (n: number) => Array.from({ length: n }, (_, i) => kind(i));
const ok = (v: unknown) => ChartDiagrams.safeParse(v).success;

describe('chart_diagrams', () => {
  it('is a list of valid pack kind ids, empty or up to 32', () => {
    expect(CHART_DIAGRAMS_MAX).toBe(32);
    expect(ok({ kinds: [] })).toBe(true);
    expect(ok({ kinds: ['pack:demo/ring', 'pack:kwongtn/demo/ring'] })).toBe(true);
    expect(ok({ kinds: kinds(32) })).toBe(true);
    expect(ok({ kinds: kinds(33) })).toBe(false);
  });

  it('refuses a duplicate, a built-in kind, a bad id and anything over 64 characters', () => {
    expect(ok({ kinds: ['pack:demo/ring', 'pack:demo/ring'] })).toBe(false);
    for (const bad of [
      'western',
      'vedic-north',
      'pack:Demo/ring',
      'pack:demo',
      'pack:demo/',
      'pack:demo/ring ',
      `pack:${'a'.repeat(40)}/${'b'.repeat(19)}`, // 65 characters
      7,
      null,
    ])
      expect(ok({ kinds: [bad] }), String(bad)).toBe(false);
    expect(ok({ kinds: [`pack:${'a'.repeat(40)}/${'b'.repeat(18)}`] })).toBe(true); // exactly 64
  });

  it('is a strict object that needs its list', () => {
    expect(ok({})).toBe(false);
    expect(ok({ kinds: ['pack:demo/ring'], other: 1 })).toBe(false);
    expect(ok(['pack:demo/ring'])).toBe(false);
  });

  it('is optional on the settings document, in the input and the view, and absent by default', () => {
    expect(SettingsInput.shape.chart_diagrams.safeParse(undefined).success).toBe(true);
    expect(Settings.shape.chart_diagrams.safeParse(undefined).success).toBe(true);
    expect(Settings.shape.chart_diagrams.safeParse({ kinds: ['pack:demo/ring'] }).success).toBe(
      true,
    );
    expect(Settings.shape.chart_diagrams.safeParse({ kinds: ['western'] }).success).toBe(false);
  });

  it('sits beside chart_styles and does not change it', () => {
    expect(Object.keys(SettingsInput.shape)).toContain('chart_styles');
    expect(Object.keys(SettingsInput.shape)).toContain('chart_diagrams');
    expect(Settings.shape.chart_styles.safeParse({ cycles: 'chart-style-print' }).success).toBe(
      true,
    );
  });
});
