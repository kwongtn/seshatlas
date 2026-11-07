import { afterEach, describe, expect, test } from 'vitest';
import { registerTraditionalizer } from '../i18n/i18n.js';
import type { GuideBackgroundFile, GuideTermsFile } from '../packs/types.js';
import { activeGuide, answeringGuides, defaultGuide } from './choice.js';
import { type GuideInput, mergeGuides, targetKey } from './merge.js';
import { guideDrafts, guideReviewCounts } from './review.js';

const g = (id: string, builtin = false, enabled = true) => ({ id, builtin, enabled });

describe('which guide answers', () => {
  const guides = [g('a-custom'), g('b-builtin', true), g('c-other')];
  test('the default is the built-in guide, else the first enabled one', () => {
    expect(defaultGuide(guides)?.id).toBe('b-builtin');
    expect(defaultGuide([g('x', false, false), g('y'), g('z')])?.id).toBe('y');
    expect(defaultGuide([])).toBeUndefined();
  });
  test("the person's choice wins when it is installed and enabled", () => {
    expect(activeGuide(guides, 'c-other')?.id).toBe('c-other');
    expect(activeGuide(guides, 'gone')?.id).toBe('b-builtin');
    expect(activeGuide([g('c-other', false, false), g('b-builtin', true)], 'c-other')?.id).toBe(
      'b-builtin',
    );
    expect(activeGuide(guides)?.id).toBe('b-builtin');
  });
  test('the active guide answers first, then the built-in', () => {
    expect(answeringGuides(guides, 'a-custom').map((x) => x.id)).toEqual(['a-custom', 'b-builtin']);
    expect(answeringGuides(guides).map((x) => x.id)).toEqual(['b-builtin']);
    expect(answeringGuides([g('a-custom')], 'a-custom').map((x) => x.id)).toEqual(['a-custom']);
    expect(answeringGuides([], 'a')).toEqual([]);
  });
});

const terms = (
  guide: string,
  locale: string,
  t: Record<string, [string, string]>,
): GuideTermsFile => ({
  schema: 'seshatlas/guide-terms/v1',
  guide,
  locale,
  terms: Object.fromEntries(Object.entries(t).map(([id, [term, short]]) => [id, { term, short }])),
});
const bg = (
  guide: string,
  locale: string,
  entries: GuideBackgroundFile['entries'],
): GuideBackgroundFile => ({
  schema: 'seshatlas/guide-background/v1',
  guide,
  locale,
  entries,
});
const entry = (
  id: string,
  deck: string,
  title: string,
): GuideBackgroundFile['entries'][number] => ({
  id,
  target: { kind: 'deck', id: deck },
  title,
  kind: 'history',
  certainty: 'documented',
  body: `${title} body`,
  sources: [{ cite: 'A source' }],
});
const input = (id: string, builtin: boolean, over: Partial<GuideInput>): GuideInput => ({
  id,
  version: '1.0.0',
  name: id,
  builtin,
  locales: ['en'],
  terms: [],
  background: [],
  ...over,
});

describe('mergeGuides', () => {
  const mine = input('mine', false, {
    locales: ['en', 'zh-CN'],
    terms: [
      terms('mine', 'en', { 'tarot:arcana': ['Arcana (mine)', 'my short'] }),
      terms('mine', 'zh-CN', {
        'tarot:arcana': ['阿卡纳', '我的简述'],
        'tarot:suit': ['花色', '四组牌'],
      }),
    ],
    background: [bg('mine', 'en', [entry('deck-a', 'rws', 'Mine on the deck')])],
  });
  const builtin = input('builtin', true, {
    terms: [
      terms('builtin', 'en', {
        'tarot:arcana': ['Arcana (built-in)', 'b short'],
        'tarot:wands': ['Wands', 'a suit'],
      }),
    ],
    background: [
      bg('builtin', 'en', [
        entry('deck-b', 'rws', 'Built-in on the deck'),
        entry('deck-c', 'other', 'Built-in on another deck'),
      ]),
    ],
  });

  test('the first guide that has a term answers it; the built-in fills the rest', () => {
    const m = mergeGuides([mine, builtin], ['en']);
    expect(m.terms['tarot:arcana']).toMatchObject({
      term: 'Arcana (mine)',
      from: { guide: 'mine', locale: 'en', builtin: false },
    });
    expect(m.terms['tarot:wands']?.from.guide).toBe('builtin');
    expect(Object.keys(m.terms).sort()).toEqual(['tarot:arcana', 'tarot:suit', 'tarot:wands']);
  });

  test('inside a guide the best locale of the chain answers, then the guide falls back', () => {
    const zh = mergeGuides([mine, builtin], ['zh-CN', 'en']);
    expect(zh.terms['tarot:arcana']).toMatchObject({ term: '阿卡纳', from: { locale: 'zh-CN' } });
    const en = mergeGuides([mine, builtin], ['en']);
    expect(en.terms['tarot:suit']).toMatchObject({ term: '花色', from: { locale: 'zh-CN' } }); // only zh-CN has it
  });

  test('one guide answers a whole entry target', () => {
    const m = mergeGuides([mine, builtin], ['en']);
    expect(m.background.map((e) => `${e.id}:${e.from.guide}`)).toEqual([
      'deck-a:mine',
      'deck-c:builtin',
    ]);
    expect(targetKey(m.background[0]?.target as never)).toBe('deck:rws');
  });

  test('without a custom guide the built-in answers alone', () => {
    const m = mergeGuides([builtin], ['en']);
    expect(m.background.map((e) => e.id)).toEqual(['deck-b', 'deck-c']);
  });

  test('a Simplified text is converted for a Traditional reader, a zh-TW file wins', () => {
    registerTraditionalizer((t) => t.replaceAll('阿卡纳', '阿卡納'));
    try {
      const hant = mergeGuides([mine], ['zh-TW', 'zh-CN', 'en']);
      expect(hant.terms['tarot:arcana']).toMatchObject({
        term: '阿卡納',
        from: { locale: 'zh-CN', converted: true },
      });
      const own = input('own', false, {
        locales: ['zh-CN', 'zh-TW'],
        terms: [
          terms('own', 'zh-CN', { 'tarot:arcana': ['阿卡纳', 's'] }),
          terms('own', 'zh-TW', { 'tarot:arcana': ['阿卡納 (TW)', 's'] }),
        ],
      });
      expect(mergeGuides([own], ['zh-TW', 'zh-CN']).terms['tarot:arcana']).toMatchObject({
        term: '阿卡納 (TW)',
        from: { locale: 'zh-TW' },
      });
    } finally {
      registerTraditionalizer(undefined);
    }
  });

  test('nothing in, nothing out', () => {
    expect(mergeGuides([], ['en'])).toEqual({ terms: {}, background: [] });
  });
});

afterEach(() => registerTraditionalizer(undefined));

describe('review counts and drafts', () => {
  const t = terms('x', 'en', {
    'tarot:a': ['A', 'a'],
    'tarot:b': ['B', 'b'],
    'tarot:c': ['C', 'c'],
  });
  const a = t.terms['tarot:a'];
  const b = t.terms['tarot:b'];
  if (a) a.review = { status: 'draft', drafted_by: 'agent', date: '2026-11-08' };
  if (b)
    b.review = { status: 'reviewed', drafted_by: 'agent', checked_by: 'Owner', date: '2026-11-08' };
  const e = entry('e1', 'rws', 'T');
  e.review = { status: 'draft', drafted_by: 'agent', date: '2026-11-08' };
  const content = { terms: [t], background: [bg('x', 'en', [e])] };
  test('counts', () => {
    expect(guideReviewCounts(content)).toEqual({ draft: 2, reviewed: 1, unmarked: 1 });
  });
  test('drafts per file', () => {
    expect(guideDrafts(content)).toEqual([
      { file: 'terms/en.yaml', kind: 'term', ids: ['tarot:a'] },
      { file: 'background/en.yaml', kind: 'entry', ids: ['e1'] },
    ]);
  });
});
