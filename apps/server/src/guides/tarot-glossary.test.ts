// The shipped tarot glossary as the app serves it from a fresh boot (M8.3 pilot, ADR-0082): listed as a built-in
// guide, the answer for the scope `tarot` with no choice made, read in the interface language, with no background.
import type { GuideList, GuideScopeView } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const view = (locale: string) =>
  c.ok<GuideScopeView>(c.get(`/api/guides/scopes/tarot?locale=${locale}`));

describe('the built-in tarot glossary', () => {
  it('is listed as a built-in guide of the scope tarot, all drafts, in en and zh-CN', async () => {
    const list = await c.ok<GuideList>(c.get('/api/guides'));
    const g = list.items.find((x) => x.id === 'tarot-glossary');
    expect(g).toMatchObject({
      ref: expect.stringMatching(/^tarot-glossary@1\./),
      builtin: true,
      source: 'builtin',
      scope: 'tarot',
      namespaces: ['tarot'],
      locales: ['en', 'zh-CN'],
      has: { terms: ['en', 'zh-CN'], background: ['en', 'zh-CN'] },
      counts: { terms: 31, entries: expect.any(Number) },
      active: true,
      default: true,
      license_spdx: 'CC0-1.0',
      targets: [{ kind: 'deck', id: 'rws-1909' }],
    });
    expect(g?.review).toEqual({
      draft: 2 * (31 + (g?.counts.entries ?? 0)),
      reviewed: 0,
      unmarked: 0,
    }); // every item of both languages is a draft
    expect(list.scopes).toContain('tarot'); // other built-in guides add their own scopes
    expect(list.active).toEqual({});
  });

  it('answers the scope with no choice made, in the interface language, with the guide named as built in', async () => {
    const en = await view('en');
    expect(en.guides).toEqual([
      expect.objectContaining({ id: 'tarot-glossary', builtin: true, active: true }),
    ]);
    expect(Object.keys(en.terms)).toHaveLength(31);
    expect(en.background.length).toBeGreaterThan(0); // the background entries of rws-1909 (tranche 1)
    expect(en.terms['tarot:arcana']).toMatchObject({
      term: 'Arcana',
      from: { guide: 'tarot-glossary', builtin: true, locale: 'en' },
      review: { status: 'draft', drafted_by: 'agent' },
    });
    const zh = await view('zh-CN');
    expect(zh.terms['tarot:major-arcana']).toMatchObject({
      term: '大阿卡纳',
      from: { locale: 'zh-CN', builtin: true },
    });
    const tw = await view('zh-TW'); // no zh-TW file: the Simplified text is converted for display
    expect(tw.terms['tarot:major-arcana']?.from).toMatchObject({
      locale: 'zh-CN',
      converted: true,
    });
  });

  it('every see link resolves in the served scope view, and every term cites a source', async () => {
    for (const locale of ['en', 'zh-CN']) {
      const v = await view(locale);
      for (const [id, t] of Object.entries(v.terms)) {
        expect(t.sources.length, `${locale} ${id}`).toBeGreaterThanOrEqual(1);
        for (const target of t.see)
          expect(v.terms[target], `${locale} ${id} -> ${target}`).toBeDefined();
      }
    }
  });
});
