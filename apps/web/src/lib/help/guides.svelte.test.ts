// The guide tier of the resolver and the store behind it (ADR-0081): what is asked, when, and who answers first.
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { ARCANA, guide, guideList, MAJOR, scopeView, term } from '../../test/fixtures-guides.js';
import { loadArea } from '../i18n/index.svelte.js';
import { guides } from './guides.svelte.js';
import { resolveTerm, termTiers } from './resolve.js';

const lenormand = guide({
  ref: 'lenormand-terms@1.0.0',
  id: 'lenormand-terms',
  name: 'Lenormand terms',
  scope: 'lenormand',
  namespaces: ['lenormand'],
});
/** A server whose answers are fixed; `seen` lists what was asked, in order. */
function server(
  over: { list?: ReturnType<typeof guideList>; views?: Record<string, unknown> } = {},
) {
  const seen: string[] = [];
  const list = over.list ?? guideList([guide(), lenormand]);
  const api = installFakeApi({
    'GET /api/guides': () => {
      seen.push('list');
      return list;
    },
    'GET /api/guides/scopes/:scope': ({ params, query }) => {
      seen.push(`${params.scope}?locale=${query.locale}`);
      const view = over.views?.[params.scope];
      return (view ?? scopeView(params.scope, {})) as ReturnType<typeof scopeView>;
    },
  });
  return { seen, api };
}

beforeAll(() => loadArea('help'));
beforeEach(() => guides.reset());

describe('the guide tier', () => {
  it('is in front of the catalog tier and asks for nothing by itself', () => {
    expect(termTiers.length).toBeGreaterThanOrEqual(2);
    expect(termTiers[0]?.name).toBe('guideTermTier');
    const { seen } = server();
    expect(resolveTerm('tarot:arcana', 'en')).toBeUndefined(); // nothing loaded yet
    expect(seen).toEqual([]);
  });

  it('puts the chosen guide first, then the built-in guide, then the catalog, then nothing', async () => {
    server({
      views: {
        tarot: scopeView('tarot', {
          // the person's guide answers this one ...
          'tarot:arcana': {
            ...ARCANA,
            term: 'Arcana (mine)',
            from: {
              guide: 'me/tarot',
              version: '2.0.0',
              name: 'My tarot',
              builtin: false,
              locale: 'en',
            },
          },
          // ... and the built-in guide, the one the chosen guide lacks
          'tarot:major-arcana': MAJOR,
        }),
      },
    });
    await guides.ensure('tarot:arcana', 'en');

    const chosen = resolveTerm('tarot:arcana', 'en');
    expect(chosen?.term).toBe('Arcana (mine)');
    expect(chosen?.from).toBe('the guide: My tarot');
    const builtin = resolveTerm('tarot:major-arcana', 'en');
    expect(builtin?.from).toBe('the guide: Tarot terms');
    expect(builtin?.short).toBe(MAJOR.short);
    expect(resolveTerm('app:bundle', 'en')?.from).toBe('the app'); // no guide lists `app`: the catalog answers
    expect(resolveTerm('tarot:no-such-term', 'en')).toBeUndefined(); // nobody has it: no (i)
  });

  it('keeps body and links the entry on the Glossary page', async () => {
    server({ views: { tarot: scopeView('tarot', { 'tarot:arcana': ARCANA }) } });
    await guides.ensure('tarot:arcana', 'en');
    const found = resolveTerm('tarot:arcana', 'en');
    expect(found?.body).toBe(ARCANA.body);
    expect(found?.glossary).toBe('/library/glossary#tarot:arcana');
    expect(found?.lang).toBeUndefined();
  });

  it('marks a text that is not in the interface language, and a converted one as Traditional', async () => {
    const view = scopeView('tarot', {
      'tarot:arcana': term('Arcana', 'English text.', {
        from: {
          guide: 'tarot-terms',
          version: '1.0.0',
          name: 'Tarot terms',
          builtin: true,
          locale: 'en',
        },
      }),
      'tarot:major-arcana': term('大阿卡纳', '简体文字。', {
        from: {
          guide: 'tarot-terms',
          version: '1.0.0',
          name: 'Tarot terms',
          builtin: true,
          locale: 'zh-CN',
          converted: true,
        },
      }),
    });
    server({ views: { tarot: view } });
    await guides.ensure('tarot:arcana', 'zh-TW');
    expect(
      resolveTerm('tarot:arcana', 'zh-TW')?.lang,
      'English shown to a Traditional reader',
    ).toBe('en');
    expect(resolveTerm('tarot:major-arcana', 'zh-TW')?.lang, 'converted').toBe('zh-Hant');
    expect(resolveTerm('tarot:arcana', 'en')).toBeUndefined(); // another language is another view
  });
});

describe('what is asked, and when', () => {
  it('asks for the list once and for the view of a scope only when a term of it is wanted', async () => {
    const { seen } = server();
    await guides.ensure('tarot:arcana', 'en');
    expect(seen).toEqual(['list', 'tarot?locale=en']);
    await guides.ensure('tarot:major-arcana', 'en');
    expect(seen, 'cached for the session').toEqual(['list', 'tarot?locale=en']);
    await guides.ensure('lenormand:tableau', 'en');
    expect(seen).toEqual(['list', 'tarot?locale=en', 'lenormand?locale=en']);
  });

  it('shares one request between Hints that mount together', async () => {
    const { seen } = server();
    await Promise.all([
      guides.ensure('tarot:arcana', 'en'),
      guides.ensure('tarot:major-arcana', 'en'),
      guides.ensure('lenormand:tableau', 'en'),
    ]);
    expect(seen.filter((s) => s === 'list')).toHaveLength(1);
    expect(seen.filter((s) => s.startsWith('tarot'))).toHaveLength(1);
  });

  it('asks only for the list for a namespace no guide lists (the app terms)', async () => {
    const { seen } = server();
    await guides.ensure('app:bundle', 'en');
    expect(seen).toEqual(['list']);
  });

  it('gives a namespace to the built-in guide when two scopes list it', async () => {
    const shared = guide({
      ...lenormand,
      namespaces: ['lenormand', 'tarot'],
      builtin: false,
      source: 'import',
    });
    const { seen } = server({ list: guideList([shared, guide()]) });
    await guides.ensure('tarot:arcana', 'en');
    expect(seen).toEqual(['list', 'tarot?locale=en']);
  });

  it('ignores a disabled guide when it looks for the owner of a namespace', async () => {
    const { seen } = server({ list: guideList([guide({ enabled: false })]) });
    await guides.ensure('tarot:arcana', 'en');
    expect(seen).toEqual(['list']);
  });

  it('asks again after an invalidation, and keeps what it has until the answer arrives', async () => {
    const { seen } = server({ views: { tarot: scopeView('tarot', { 'tarot:arcana': ARCANA }) } });
    await guides.ensure('tarot:arcana', 'en');
    guides.invalidate();
    expect(resolveTerm('tarot:arcana', 'en')?.term, 'drawn meanwhile').toBe('Arcana');
    await guides.ensure('tarot:arcana', 'en');
    expect(seen).toEqual(['list', 'tarot?locale=en', 'list', 'tarot?locale=en']);
  });

  it('ignores an answer that was in flight when the cache was invalidated', async () => {
    const { seen } = server();
    const first = guides.ensure('tarot:arcana', 'en');
    guides.invalidate();
    await first;
    await guides.ensure('tarot:arcana', 'en');
    expect(seen.filter((s) => s === 'list').length, 'asked again').toBe(2);
  });

  it('survives a failed request and tries again on the next ask', async () => {
    let fail = true;
    const seen: string[] = [];
    installFakeApi({
      'GET /api/guides': () => {
        seen.push('list');
        return fail ? new Response('boom', { status: 500 }) : guideList([guide()]);
      },
      'GET /api/guides/scopes/:scope': () => scopeView('tarot', { 'tarot:arcana': ARCANA }),
    });
    await expect(guides.ensure('tarot:arcana', 'en')).rejects.toBeDefined();
    expect(resolveTerm('tarot:arcana', 'en')).toBeUndefined();
    expect(resolveTerm('app:bundle', 'en')?.from, 'the catalog still answers').toBe('the app');
    fail = false;
    await guides.ensure('tarot:arcana', 'en');
    expect(resolveTerm('tarot:arcana', 'en')?.term).toBe('Arcana');
    expect(seen).toEqual(['list', 'list']);
  });
});
