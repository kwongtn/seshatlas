// Traditional Chinese for display (ADR-0044): the conversion table, the content-locale chain of zh-TW and
// the display-only conversion of Simplified-only text.
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { resolveMeaning } from '../meanings/resolve.js';
import type { DeckManifest, MeaningsFile } from '../packs/types.js';
import { snapshotContextText } from '../providers/snapshot.js';
import { toTraditional } from './hant.js';
import {
  effectiveLocaleChain,
  needsTraditional,
  prefersTraditional,
  registerTraditionalizer,
  resolveI18n,
  resolveI18nDisplay,
  resolveI18nDisplayEntry,
} from './i18n.js';

describe('toTraditional', () => {
  test.each([
    ['隐士', '隱士'],
    ['侍从', '侍從'],
    ['塔罗牌', '塔羅牌'],
    ['权杖 宝剑 星币', '權杖 寶劍 星幣'],
    ['圣杯', '聖杯'], // Taiwan's Cups; OpenCC would write 聖盃
    ['皇后', '皇后'], // not 皇後
    ['以后', '以後'],
    ['干支', '干支'], // not 幹支
    ['农历 闰月 腊月', '農曆 閏月 臘月'],
    ['紫微斗数', '紫微斗數'], // not 紫微鬥數
    ['头发', '頭髮'],
    ['公里', '公里'],
    ['逆位', '逆位'],
  ])('%s -> %s', (from, to) => {
    expect(toTraditional(from)).toBe(to);
  });

  test('leaves ASCII, ICU syntax, already Traditional text and rare characters alone', () => {
    expect(toTraditional('{n, plural, one {# card} other {# cards}}')).toBe(
      '{n, plural, one {# card} other {# cards}}',
    );
    expect(toTraditional('乾：元亨。利貞。')).toBe('乾：元亨。利貞。');
    expect(toTraditional('𠀀 ok')).toBe('𠀀 ok'); // an astral-plane character survives
    expect(toTraditional('')).toBe('');
  });
});

describe('the chain of a Traditional Chinese reader', () => {
  const chain = effectiveLocaleChain({ ui_locale: 'zh-TW' });

  test('zh-TW first, then the other Traditional tags, then Simplified, then English', () => {
    expect(chain[0]).toBe('zh-TW');
    expect(chain.indexOf('zh-TW')).toBeLessThan(chain.indexOf('zh-CN'));
    expect(chain.indexOf('zh-CN')).toBeLessThan(chain.indexOf('en'));
    expect(prefersTraditional(chain)).toBe(true);
    expect(prefersTraditional(effectiveLocaleChain({ ui_locale: 'zh-CN' }))).toBe(false);
    expect(prefersTraditional(['en', 'zh-TW'])).toBe(true); // bundle `primary` puts English first
    expect(prefersTraditional(effectiveLocaleChain({ ui_locale: 'en' }))).toBe(false);
  });

  test('card language zh-TW makes an English interface read Traditional too', () => {
    expect(
      prefersTraditional(effectiveLocaleChain({ ui_locale: 'en', card_language: 'zh-TW' })),
    ).toBe(true);
  });

  test('only Simplified tags convert', () => {
    expect(needsTraditional('zh-CN', chain)).toBe(true);
    expect(needsTraditional('zh-Hans', chain)).toBe(true);
    expect(needsTraditional('zh-TW', chain)).toBe(false);
    expect(needsTraditional('zh', chain)).toBe(true); // no script: Simplified names (既济) or Traditional
    expect(needsTraditional('zh-HK', chain)).toBe(false);
    expect(needsTraditional('en', chain)).toBe(false);
    expect(needsTraditional(undefined, chain)).toBe(false);
  });
});

describe('resolveI18nDisplay', () => {
  beforeAll(() => registerTraditionalizer(toTraditional));
  afterAll(() => registerTraditionalizer(undefined));
  const tw = effectiveLocaleChain({ ui_locale: 'zh-TW' });
  const cn = effectiveLocaleChain({ ui_locale: 'zh-CN' });

  test('Simplified-only text is converted for zh-TW and marked', () => {
    expect(resolveI18nDisplay({ 'zh-CN': '隐士', en: 'The Hermit' }, tw)).toBe('隱士');
    expect(resolveI18nDisplayEntry({ 'zh-CN': '隐士', en: 'The Hermit' }, tw)).toEqual({
      text: '隱士',
      locale: 'zh-CN',
      converted: true,
    });
    expect(resolveI18nDisplay('侍从', tw, 'zh-CN')).toBe('侍從'); // a plain string in a zh-CN pack
  });

  test('an own zh-TW entry wins and is not touched', () => {
    const value = { 'zh-TW': '隱者', 'zh-CN': '隐士', en: 'The Hermit' };
    expect(resolveI18nDisplay(value, tw)).toBe('隱者');
    expect(resolveI18nDisplayEntry(value, tw)).toEqual({ text: '隱者', locale: 'zh-TW' });
  });

  test('Simplified readers and English readers are never converted', () => {
    expect(resolveI18nDisplay({ 'zh-CN': '隐士', en: 'The Hermit' }, cn)).toBe('隐士');
    expect(resolveI18nDisplay({ 'zh-CN': '隐士', en: 'The Hermit' }, ['en', 'zh-TW'])).toBe(
      'The Hermit',
    );
    expect(resolveI18nDisplay({ zh: '乾', en: 'Heaven' }, tw)).toBe('乾'); // Traditional passes through
    expect(resolveI18nDisplay({ zh: '既济', en: 'Done' }, tw)).toBe('既濟');
    expect(resolveI18nDisplay({ zh: '既济', en: 'Done' }, cn)).toBe('既济');
    expect(resolveI18nDisplay({ 'zh-CN': '隐士' }, effectiveLocaleChain({ ui_locale: 'en' }))).toBe(
      '隐士', // nothing else to show: the Simplified text as written
    );
  });

  test('the plain resolver never converts (text that will be saved)', () => {
    expect(resolveI18n({ 'zh-CN': '隐士' }, tw)).toBe('隐士');
  });

  test('without a registered converter the Simplified text is returned', () => {
    registerTraditionalizer(undefined);
    expect(resolveI18nDisplay({ 'zh-CN': '隐士' }, tw)).toBe('隐士');
    registerTraditionalizer(toTraditional);
  });

  test('a stored snapshot without zh-TW text shows its zh-CN text converted', () => {
    const snap = {
      provider_id: 'lunar',
      provider_version: '1',
      rendered_text: {
        'zh-CN':
          '农历九月十一\nComputed by lunar v1. This is a calculation, not an interpretation.',
      },
    };
    expect(snapshotContextText(snap, tw)?.text).toBe('農曆九月十一');
    expect(snapshotContextText(snap, cn)?.text).toBe('农历九月十一');
  });
});

describe('meanings shown to a Traditional reader', () => {
  beforeAll(() => registerTraditionalizer(toTraditional));
  afterAll(() => registerTraditionalizer(undefined));
  const deck: DeckManifest = {
    schema: 'seshatlas/deck/v1',
    id: 'd',
    version: '1.0.0',
    name: 'D',
    license: { spdx: 'CC0-1.0' },
    system: 'tarot',
    locales: ['en', 'zh-CN'],
    default_locale: 'en',
    structure: { type: 'tarot-78' },
    orientation_model: { type: 'binary' },
    cards: [{ key: 'c1', name: 'One' }],
  };
  const file = (locale: string, card: object): MeaningsFile => ({
    schema: 'seshatlas/meanings/v1',
    deck: 'd',
    locale,
    cards: { c1: card },
  });
  const run = (localeChain: string[], meanings: MeaningsFile[]) =>
    resolveMeaning({
      deck,
      meanings,
      overlays: [],
      cardKey: 'c1',
      orientationKey: 'upright',
      localeChain,
    });

  test('Simplified meanings are converted, English ones are not', () => {
    const zh = file('zh-CN', {
      keywords: ['友谊'],
      text: '关系与支持。',
      by_orientation: { upright: '圣杯。' },
    });
    const en = file('en', { text: 'Support.' });
    const r = run(effectiveLocaleChain({ ui_locale: 'zh-TW' }), [en, zh]);
    expect(r.keywords).toEqual(['友誼']);
    expect(r.text).toBe('關係與支持。');
    expect(r.orientation_text).toBe('聖杯。');
    const plain = run(effectiveLocaleChain({ ui_locale: 'zh-CN' }), [en, zh]);
    expect(plain.text).toBe('关系与支持。');
    expect(run(effectiveLocaleChain({ ui_locale: 'zh-TW' }), [en]).text).toBe('Support.');
  });

  test('an own zh-TW meaning wins over a converted zh-CN one', () => {
    const r = run(effectiveLocaleChain({ ui_locale: 'zh-TW' }), [
      file('zh-CN', { text: '关系' }),
      file('zh-TW', { text: '關聯' }),
    ]);
    expect(r.text).toBe('關聯');
  });
});
