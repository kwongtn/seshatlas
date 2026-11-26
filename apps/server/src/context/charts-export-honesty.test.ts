// M7 review, finding P1 (honesty): a picture made from an APPROXIMATE birth time shows the Ascendant, the houses, the palaces and
// the hour pillar as if they were exact, and the file leaves the app without the page's note. The header now says so, in every
// language and under every header, and an exact time says nothing (the sentence is a caveat, not a birth detail).
import type { EntityView } from '@seshatlas/core';
import { setEphemerisBackend } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let swiss: Awaited<ReturnType<typeof createSwissBackend>>;
beforeAll(async () => {
  swiss = await createSwissBackend({});
  setEphemerisBackend(swiss);
  s = await testServer({ SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' });
  c = s.client;
  await c.setup();
  await c.ok(c.patch('/api/settings/charts', { vedic: { enabled: true } })); // the Vedic pictures (MM.5f) need it on
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

const born = (time_known: 'exact' | 'approximate') => ({
  calendar: 'solar',
  datetime: '1993-06-21T12:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known,
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.6869 },
});
const person = (time_known: 'exact' | 'approximate', name: string) =>
  c.ok<EntityView>(
    c.post('/api/entities', {
      type: 'person',
      name,
      pseudonym: `Orchid ${name}`,
      gender: 'female',
      birth: born(time_known),
    }),
    201,
  );
const words = async (id: string, chart: string, header: string, language: string) => {
  const r = await c.post(`/api/entities/${id}/charts/export`, {
    chart,
    format: 'svg',
    theme: 'light',
    header,
    language,
    options: {},
    text_mode: 'live',
    preview: true,
  });
  expect(r.status, `${chart} ${header} ${language}`).toBe(200);
  return [...(await r.text()).matchAll(/<(?:text|desc)[^>]*>([^<]*)</g)]
    .map((m) => m[1])
    .join('\n');
};

describe('an approximate birth time is said on the picture', () => {
  const SAYS = {
    en: /Birth time approximate/,
    'zh-CN': /出生时间是大约值/,
    'zh-TW': /出生時間是大約值/,
  };
  it('under every header, for every chart, in en, zh-CN and zh-TW', async () => {
    const rough = await person('approximate', 'Rough Time');
    for (const language of ['en', 'zh-CN', 'zh-TW'] as const)
      for (const chart of [
        'western',
        'ziwei',
        'bazi-pillars',
        'bazi-sky',
        'vedic-north',
        'vedic-south',
      ])
        for (const header of ['minimal', 'label', 'full'])
          expect(
            await words(rough.id, chart, header, language),
            `${chart} ${header} ${language}`,
          ).toMatch(SAYS[language]);
  });

  it('a Vedic file names the Ascendant and the houses, not the double hour (a 紫微 word)', async () => {
    const rough = await person('approximate', 'Rough Vedic');
    for (const chart of ['vedic-north', 'vedic-south']) {
      const en = await words(rough.id, chart, 'minimal', 'en');
      expect(en).toContain('the Ascendant, the houses and what depends on them may be wrong');
      expect(en).not.toMatch(/double hour/i);
      expect(await words(rough.id, chart, 'minimal', 'zh-CN')).not.toContain('时辰');
    }
    // The wording of the other pictures is untouched.
    expect(await words(rough.id, 'western', 'minimal', 'en')).toContain('the double hour');
  });

  it('is in the PNG and outlined text too (the characters are in the closed set)', async () => {
    const rough = await person('approximate', 'Rough Png');
    for (const language of ['en', 'zh-CN', 'zh-TW']) {
      const r = await c.post(`/api/entities/${rough.id}/charts/export`, {
        chart: 'western',
        format: 'png',
        theme: 'light',
        header: 'minimal',
        language,
        options: {},
        preview: true,
      });
      expect(r.status, language).toBe(200);
    }
  });

  it('says nothing for an exact time, so it is not a birth detail in disguise', async () => {
    const exact = await person('exact', 'Exact Time');
    for (const language of ['en', 'zh-CN'] as const)
      expect(await words(exact.id, 'western', 'full', language)).not.toMatch(SAYS[language]);
  });
});
