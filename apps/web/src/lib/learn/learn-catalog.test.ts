// The `learn` catalog area (ADR-0092): en and zh-CN match, zh-TW is generated, the area is lazy (like help and guides), every
// string passes the P2 lint (no second person, no prediction, no value words), and the required wording is exact.
import { p2Findings } from '@seshatlas/core';
import { afterAll, describe, expect, it, vi } from 'vitest';
import enHelp from '../i18n/en/help.js';
import enLearn from '../i18n/en/learn.js';
import enShell from '../i18n/en/shell.js';
import { messageArgs } from '../i18n/format.js';
import zhCNHelp from '../i18n/zh-CN/help.js';
import zhCNLearn from '../i18n/zh-CN/learn.js';
import zhCNShell from '../i18n/zh-CN/shell.js';
import zhTWHelp from '../i18n/zh-TW/help.js';
import zhTWLearn from '../i18n/zh-TW/learn.js';
import zhTWShell from '../i18n/zh-TW/shell.js';

const fresh = async () => {
  vi.resetModules();
  const [catalogs, index] = await Promise.all([
    import('../i18n/catalogs.js'),
    import('../i18n/index.svelte.js'),
  ]);
  return { ...catalogs, ...index };
};
const has = (c: Record<string, unknown>) => Object.keys(c).some((k) => k.startsWith('learn.'));

afterAll(() => vi.resetModules());

const entries = (c: Record<string, string>) => Object.entries(c);

describe('the learn catalogs', () => {
  it('English and Simplified Chinese have the same keys, and the same arguments in each message', () => {
    expect(Object.keys(zhCNLearn).sort()).toEqual(Object.keys(enLearn).sort());
    for (const [key, text] of entries(enLearn))
      expect(messageArgs((zhCNLearn as Record<string, string>)[key] ?? ''), key).toEqual(
        messageArgs(text),
      );
  });

  it('the generated Traditional file is complete and up to date in its arguments', () => {
    expect(Object.keys(zhTWLearn).sort()).toEqual(Object.keys(enLearn).sort());
    for (const [key, text] of entries(enLearn))
      expect(messageArgs((zhTWLearn as Record<string, string>)[key] ?? ''), key).toEqual(
        messageArgs(text),
      );
  });

  it('every string passes the P2 lint: mechanics only, no second person, no prediction, no value words', () => {
    const found = [
      ...entries(enLearn).flatMap(([k, v]) =>
        p2Findings(v, 'en').map((f) => `en ${k}: ${f.category} ${f.word}`),
      ),
      ...entries(zhCNLearn).flatMap(([k, v]) =>
        p2Findings(v, 'zh-CN').map((f) => `zh-CN ${k}: ${f.category} ${f.word}`),
      ),
      ...entries(zhTWLearn).flatMap(([k, v]) =>
        p2Findings(v, 'zh-TW').map((f) => `zh-TW ${k}: ${f.category} ${f.word}`),
      ),
    ];
    expect(found).toEqual([]);
  });

  // M8.5 L8b (plan 12, "P2"): every word the section shows, wherever its catalog area is: the `learn` area, the section's eight terms in the `help`
  // area (the (i) of Beginner mode) and the two strings of the `shell` area (the navigation item, the offline message). No value word (lucky,
  // favourable, 吉, 凶 and the like) and no prediction ("will", "should") in any of the three languages. The second person is the learn area's
  // rule above (`offline.learn` says "your server" and sits in the shell area for that reason: it is about the app, not about a chart).
  it('no string of the whole section contains a value word or a prediction', () => {
    const section = (learn: object, help: object, shell: object) =>
      ({
        ...learn,
        ...Object.fromEntries(
          Object.entries(help).filter(([k]) => k.startsWith('help.app.learn-')),
        ),
        ...Object.fromEntries(
          Object.entries(shell).filter(([k]) => k === 'nav.learn' || k === 'offline.learn'),
        ),
      }) as Record<string, string>;
    const all = {
      en: section(enLearn, enHelp, enShell),
      'zh-CN': section(zhCNLearn, zhCNHelp, zhCNShell),
      'zh-TW': section(zhTWLearn, zhTWHelp, zhTWShell),
    };
    // the section's words are all there: the learn area, eight terms of three parts each (term, short, body), the two shell strings
    for (const [locale, catalog] of Object.entries(all)) {
      const keys = Object.keys(catalog);
      expect(
        keys.filter((k) => k.startsWith('help.app.learn-')).length,
        locale,
      ).toBeGreaterThanOrEqual(16);
      expect(keys, locale).toContain('nav.learn');
      expect(keys, locale).toContain('offline.learn');
    }
    const found = Object.entries(all).flatMap(([locale, catalog]) =>
      entries(catalog).flatMap(([k, v]) =>
        p2Findings(v, locale)
          .filter((f) => f.category === 'value' || f.category === 'predictive')
          .map((f) => `${locale} ${k}: ${f.category} ${f.word}`),
      ),
    );
    expect(found).toEqual([]);
  });

  it('says the finer-layer note in the required words', () => {
    expect(enLearn['learn.gran.extensionNote']).toBe(
      'Not in common use: an extension by analogy, with no classical source. It shows how the rule repeats; it is not a claim that it is valid or invalid.',
    );
    expect(zhCNLearn['learn.gran.extensionNote']).toContain('并非通行做法');
    expect(zhCNLearn['learn.gran.extensionNote']).toContain('没有古典出处');
  });

  it('keeps 流分 and 流秒 in Chinese in every language', () => {
    for (const catalog of [enLearn, zhCNLearn, zhTWLearn]) {
      expect(catalog['learn.gran.extension']).toMatch(/流分.*流秒/);
      expect(catalog['learn.unit.slice10m']).toContain('流分');
      expect(catalog['learn.unit.slice50s']).toContain('流秒');
    }
  });
});

describe('the learn area is lazy (like help and guides)', () => {
  it('is in no catalog until a screen asks for it, and arrives in both shipped languages', async () => {
    const { catalogs, loadArea, t } = await fresh();
    expect(has(catalogs.en)).toBe(false);
    expect(has(catalogs['zh-CN'])).toBe(false);
    await loadArea('learn');
    expect(has(catalogs.en)).toBe(true);
    expect(has(catalogs['zh-CN'])).toBe(true);
    expect(t('learn.slider.play')).toBe('Play');
  });

  it('is not loaded by the Traditional locale, and arrives with the area (Taiwan wording)', async () => {
    const { catalogs, setUiLocale, loadArea, t } = await fresh();
    await setUiLocale('zh-TW');
    expect(has(catalogs['zh-TW']), 'zh-TW without the section').toBe(false);
    await loadArea('learn');
    expect(has(catalogs['zh-TW'])).toBe(true);
    expect(t('learn.slider.pause')).toBe('暫停');
  });

  it('reads Traditional before the generated file arrives, by converting zh-CN', async () => {
    const { catalogs, setUiLocale, tIn, loadArea } = await fresh();
    await setUiLocale('zh-TW');
    await loadArea('learn');
    delete (catalogs['zh-TW'] as Record<string, string>)['learn.motion.reduce'];
    expect(tIn('zh-TW', 'learn.motion.reduce')).toBe('減少動態效果');
  });
});
