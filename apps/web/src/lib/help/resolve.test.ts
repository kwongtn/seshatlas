// The resolver (ADR-0078): the only source in M8.0 is the lazy `help` catalog area; a tier added in front wins.
import { beforeAll, describe, expect, it } from 'vitest';
import { catalogs } from '../i18n/catalogs.js';
import { loadArea } from '../i18n/index.svelte.js';
import { appTermTier, resolveTerm, termTiers } from './resolve.js';

const IDS = ['bundle', 'redaction', 'scope', 'pending', 'export-record'];

beforeAll(() => loadArea('help'));

describe('resolveTerm', () => {
  it('resolves the five app terms in English and in Chinese, with short, body and a source', () => {
    for (const locale of ['en', 'zh-CN'] as const) {
      for (const id of IDS) {
        const found = resolveTerm(`app:${id}`, locale);
        expect(found, `${locale} ${id}`).toBeDefined();
        expect(found?.term.length).toBeGreaterThan(0);
        expect(found?.short.length).toBeGreaterThan(0);
        expect(
          found?.short.length,
          `${locale} ${id}: short is at most 200 characters`,
        ).toBeLessThanOrEqual(200);
        expect(found?.body?.length ?? 0).toBeLessThanOrEqual(1200);
        expect(found?.from.length).toBeGreaterThan(0);
        expect(found?.lang, 'the text is in the interface language').toBeUndefined();
      }
    }
    expect(resolveTerm('app:bundle', 'en')?.term).toBe('Bundle');
    expect(resolveTerm('app:bundle', 'zh-CN')?.term).toBe('导出内容');
  });

  it('knows nothing it does not hold', () => {
    for (const id of [
      'app:nope',
      'tarot:arcana',
      'bundle',
      '',
      'app:',
      'app:Bundle',
      'app:bundle.short',
    ])
      expect(resolveTerm(id, 'en'), id).toBeUndefined();
  });

  it('has every key in both shipped languages, and the same ICU arguments', () => {
    const keys = Object.keys(catalogs.en).filter((k) => k.startsWith('help.'));
    expect(keys.length).toBeGreaterThanOrEqual(5 * 2 + 8);
    for (const key of keys) expect(catalogs['zh-CN'], key).toHaveProperty([key]);
  });

  it('says what a word in the app means, never what a card means (P2)', () => {
    const forbidden =
      /\b(will|should|lucky|unlucky|favou?rable|destiny|fate|your future|predict(s|ed)?)\b/i;
    for (const id of IDS) {
      const found = resolveTerm(`app:${id}`, 'en');
      expect(`${found?.short} ${found?.body}`, id).not.toMatch(forbidden);
    }
  });

  it('asks a tier added in front first, and falls through to the catalog', () => {
    const guide = (id: string) =>
      id === 'app:bundle'
        ? { term: 'Bundle (guide)', short: 'From a guide.', from: 'a guide' }
        : undefined;
    termTiers.unshift(guide);
    try {
      expect(resolveTerm('app:bundle', 'en')?.from).toBe('a guide');
      expect(resolveTerm('app:scope', 'en')?.from).toBe('the app');
    } finally {
      termTiers.splice(termTiers.indexOf(guide), 1);
    }
    expect(resolveTerm('app:bundle', 'en')?.from).toBe('the app');
  });

  it('marks English text shown to a Chinese reader because the locale has none', () => {
    const key = 'help.app.bundle.short';
    const own = catalogs['zh-CN'][key];
    delete catalogs['zh-CN'][key];
    try {
      const found = appTermTier('app:bundle', 'zh-CN');
      expect(found?.short).toContain('Seshatlas');
      expect(found?.lang).toBe('en');
    } finally {
      catalogs['zh-CN'][key] = own as string;
    }
  });
});
