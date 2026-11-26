import { describe, expect, it } from 'vitest';
import { ContextSnapshot } from '../domain/records.js';
import {
  CONTEXT_PROVIDER_IDS,
  DEFAULT_CONTEXT_PROVIDERS,
  getProvider,
  lunarProvider,
  moonProvider,
  parseProviderList,
  READING_PROVIDER_IDS,
} from './registry.js';
import { computeSnapshot, inputHash, snapshotContextText } from './snapshot.js';

const input = { occurred_at: '2026-02-17T12:00:00+08:00', tz: 'Asia/Kuala_Lumpur' };
const now = '2026-02-17T12:05:00+08:00';
const ID = '0192f3b2-7c1a-7d00-8000-000000000001';

describe('computeSnapshot', () => {
  it('produces a ContextSnapshot (once the server adds an id)', async () => {
    for (const provider of [lunarProvider, moonProvider]) {
      const draft = await computeSnapshot(provider, input, {}, { now });
      expect(ContextSnapshot.parse({ id: ID, ...draft })).toEqual({ id: ID, ...draft });
      expect(draft).toMatchObject({
        provider_id: provider.id,
        provider_version: '1.0',
        as_of: input.occurred_at,
        location: null,
        created_at: now,
      });
      expect(draft.input_hash).toMatch(/^sha256:[0-9a-f]{64}$/);
      expect(Object.keys(draft.rendered_text)).toEqual(['zh-CN', 'en']);
      for (const text of Object.values(draft.rendered_text))
        expect(
          text.endsWith(
            `Computed by ${provider.id} v1.0. This is a calculation, not an interpretation.`,
          ),
        ).toBe(true);
    }
  });

  it('is deterministic and its hash follows the inputs that change output', async () => {
    const a = await computeSnapshot(lunarProvider, input, {}, { now });
    const b = await computeSnapshot(lunarProvider, input, {}, { now });
    expect(a).toEqual(b);
    expect(inputHash(lunarProvider, input, { late_zi_next_day: true })).not.toBe(a.input_hash);
    expect(inputHash(moonProvider, input, { late_zi_next_day: true })).toBe(
      inputHash(moonProvider, input, {}),
    );
    expect(inputHash(moonProvider, input, {})).not.toBe(a.input_hash);
  });

  it('records the location and renders the requested locales', async () => {
    const location = { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 };
    const d = await computeSnapshot(
      moonProvider,
      { ...input, location },
      {},
      { now, locales: ['en'] },
    );
    expect(d.location).toEqual(location);
    expect(Object.keys(d.rendered_text)).toEqual(['en']);
  });
});

describe('snapshotContextText', () => {
  it('resolves the locale chain and drops the footer (the bundle writes a combined one)', async () => {
    const d = await computeSnapshot(lunarProvider, input, {}, { now });
    const zh = snapshotContextText(d, ['zh-CN', 'en']);
    expect(zh).toEqual({
      provider_id: 'lunar',
      provider_version: '1.0',
      text: d.rendered_text['zh-CN']?.split('\n')[0],
    });
    expect(zh?.text).not.toContain('Computed by');
    expect(snapshotContextText(d, ['en'])?.text.startsWith('Chinese calendar:')).toBe(true);
    expect(snapshotContextText({ ...d, rendered_text: {} }, ['en'])).toBeNull();
  });
});

describe('registry', () => {
  it('finds the built-in providers only', () => {
    expect(getProvider('lunar')).toBe(lunarProvider);
    expect(getProvider('moon')).toBe(moonProvider);
    expect(getProvider('toString')).toBeUndefined();
    expect(getProvider('ziwei')?.id).toBe('ziwei');
    expect(getProvider('astro')).toBeUndefined();
  });

  it('parses SESHATLAS_PROVIDERS', () => {
    expect(parseProviderList(undefined)).toEqual(['lunar', 'moon']);
    expect(DEFAULT_CONTEXT_PROVIDERS).toEqual(['lunar', 'moon']);
    expect(parseProviderList('')).toEqual([]);
    expect(parseProviderList(' , ')).toEqual([]);
    expect(parseProviderList(' Moon, lunar ,moon')).toEqual(['moon', 'lunar']);
    expect(() => parseProviderList('lunar,astro,ziwei')).toThrow(/astro, ziwei/);
    // Reading providers only: ziwei and bazi need a person's birth data and run on demand.
    expect(parseProviderList('lunar,western-astrology')).toEqual(['lunar', 'western-astrology']);
    expect(() => parseProviderList('bazi')).toThrow(/bazi/);
    expect(READING_PROVIDER_IDS).toEqual(['lunar', 'moon', 'western-astrology']);
    expect(CONTEXT_PROVIDER_IDS).toEqual([
      'lunar',
      'moon',
      'western-astrology',
      'ziwei',
      'bazi',
      'mesoamerican',
      'hebrew',
      'human-design',
      'vedic',
      'feng-shui',
      'numerology',
      'gematria',
      'kp',
      'western-timing',
    ]);
  });

  it('declares the SPEC §12.1 interface', () => {
    for (const p of [lunarProvider, moonProvider]) {
      expect(p.appliesTo).toEqual(['reading']);
      expect(p.requires).toEqual(['datetime']);
    }
  });
});
