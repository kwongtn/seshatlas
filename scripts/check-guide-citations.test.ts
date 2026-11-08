import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  classifyError,
  classifyFetch,
  distinctUrls,
  fetchAll,
  findQuote,
  htmlToText,
  isMaterialRedirect,
  isReferenceSource,
  judgeSources,
  normalise,
  parseGuideFile,
  summariseTerms,
  textUrlFor,
  thinFlags,
  // @ts-expect-error plain .mjs without types
} from './check-guide-citations.mjs';

// biome-ignore lint/suspicious/noExplicitAny: the script is untyped .mjs
type Any = any;

const TERMS = `
schema: seshatlas/guide-terms/v1
guide: demo
locale: en
terms:
  demo:alpha:
    term: Alpha
    sources:
      - { cite: "A", url: "https://en.wikisource.org/wiki/X#part", accessed: "2026-11-08", quote: "Zero is an unnumbered card", quote_license: public-domain }
      - { cite: "B book, no url" }
  demo:beta:
    term: Beta
    sources:
      - { cite: "C", url: "http://example.org/p", accessed: "2026-11-08" }
`;

describe('reading sources', () => {
  it('flattens terms and entries with their fields', () => {
    const s = parseGuideFile(TERMS, 'demo/terms/en.yaml') as Any[];
    expect(s.map((x) => [x.termId, x.n, x.url])).toEqual([
      ['demo:alpha', 1, 'https://en.wikisource.org/wiki/X#part'],
      ['demo:alpha', 2, undefined],
      ['demo:beta', 1, 'http://example.org/p'],
    ]);
    expect(s[0].quote).toBe('Zero is an unnumbered card');
    const bg = parseGuideFile(
      'guide: demo\nlocale: en\nentries:\n  - { id: e1, sources: [ { cite: x, url: "https://a.org/", reports_dispute: true } ] }\n',
      'f',
    ) as Any[];
    expect(bg[0]).toMatchObject({ kind: 'entry', termId: 'e1', reportsDispute: true });
  });

  it('de-duplicates URLs by page, ignoring the fragment', () => {
    const m = distinctUrls([
      { url: 'https://a.org/p#one' },
      { url: 'https://a.org/p#two' },
      { url: 'https://a.org/q' },
      {},
    ]) as Map<string, number>;
    expect([...m]).toEqual([
      ['https://a.org/p', 2],
      ['https://a.org/q', 1],
    ]);
  });

  it('knows an encyclopaedia or dictionary source', () => {
    expect(isReferenceSource({ url: 'https://zh.wikipedia.org/wiki/x' })).toBe(true);
    expect(isReferenceSource({ url: 'https://www.dictionary.com/browse/x' })).toBe(true);
    expect(isReferenceSource({ url: 'https://en.wikisource.org/wiki/x' })).toBe(false);
    expect(isReferenceSource({ cite: 'Collins English Dictionary, print' })).toBe(true);
    expect(isReferenceSource({ cite: 'Seshatlas pack ATTRIBUTION.md' })).toBe(false);
  });
});

describe('quote normalisation', () => {
  it('ignores quote shape, dashes, width, whitespace and case', () => {
    expect(normalise('  “It’s”  a —\n Test：１２  ')).toBe(normalise('"it\'s" a - test:12'));
  });

  it('finds a quote through HTML and entity noise', () => {
    const html =
      '<p>Wherever it ought to be put,<sup class="reference">[1]</sup> the Zero&nbsp;is an <b>unnumbered</b> card.</p>';
    const text = htmlToText(html) as string;
    expect(text).toBe('Wherever it ought to be put, the Zero is an unnumbered card.');
    expect(findQuote(text, 'Wherever it ought to be put, the ZERO is an unnumbered card')).toEqual({
      verdict: 'found',
      match: 'exact',
    });
  });

  it('keeps block tags apart and inline tags together', () => {
    expect(htmlToText('<script>x()</script><p>one</p><p>two</p>')).toBe('one two');
    expect(htmlToText('<p>紫<span>微</span>斗数</p>')).toBe('紫微斗数');
  });

  it('accepts a quote that differs only in punctuation, and says so', () => {
    expect(findQuote('He said: wait, then left', 'wait then left')).toEqual({
      verdict: 'found',
      match: 'loose',
    });
  });

  it('does not convert Simplified to Traditional', () => {
    const r = findQuote('紫微斗數全書', '紫微斗数全书');
    expect(r.verdict).toBe('not-found');
  });

  it('checks the parts of an ellipsis quote in order', () => {
    const page = 'the first part of it and then the second part follows';
    expect(findQuote(page, 'first part ... second part').verdict).toBe('found');
    expect(findQuote(page, 'first part [...] second part').verdict).toBe('found');
    expect(findQuote(page, 'second part ... first part').verdict).toBe('not-found');
  });

  it('shows the nearest text when a quote is not found', () => {
    const page = `${'x '.repeat(100)}The pack has seventy-eight cards in all and more${' y'.repeat(100)}`;
    const r = findQuote(page, 'The pack has seventy-eight cards in total');
    expect(r.verdict).toBe('not-found');
    expect(r.window.text).toContain('the pack has seventy-eight cards in ');
    expect(findQuote('nothing alike here at all', 'zzzzzzzzzz qqqqqqqqqq').window).toBeNull();
  });
});

describe('verdict classification', () => {
  const page = (o: Record<string, unknown> = {}) => ({
    url: 'https://a.org/x',
    status: 200,
    finalUrl: 'https://a.org/x',
    contentType: 'text/html',
    title: 'A page',
    text: 'word '.repeat(100),
    ...o,
  });
  const verdict = (e: object) => (classifyFetch(e) as Any).verdict;

  it('ok, broken, blocked', () => {
    expect(verdict(page())).toBe('ok');
    expect(verdict(page({ status: 404, text: undefined }))).toBe('broken');
    expect(verdict(page({ status: 410, text: undefined }))).toBe('broken');
    for (const status of [401, 403, 429, 451, 503])
      expect(verdict(page({ status, text: undefined }))).toBe('blocked');
  });

  it('a bot-check page and a soft 404 are caught, a long article about captchas is not', () => {
    expect(verdict(page({ title: 'Just a moment...', text: 'Checking your browser' }))).toBe(
      'blocked',
    );
    expect(verdict(page({ title: 'Page not found | Site', text: 'Sorry.' }))).toBe('broken');
    expect(verdict(page({ title: 'On puzzles', text: `captcha ${'word '.repeat(6000)}` }))).toBe(
      'ok',
    );
  });

  it('failures that throw', () => {
    expect((classifyError({ name: 'TimeoutError' }) as Any).verdict).toBe('timeout');
    expect((classifyError({ code: 'UND_ERR_CONNECT_TIMEOUT' }) as Any).verdict).toBe('timeout');
    expect((classifyError({ code: 'ENOTFOUND' }) as Any).detail).toMatch(/DNS/);
    expect((classifyError({ code: 'CERT_HAS_EXPIRED' }) as Any).detail).toMatch(/TLS/);
    expect((classifyError({ code: 'ECONNREFUSED' }) as Any).verdict).toBe('broken');
  });

  it('a different place is redirected, a tidy-up is not', () => {
    expect(verdict(page({ finalUrl: 'https://b.org/x' }))).toBe('redirected');
    expect(verdict(page({ finalUrl: 'https://a.org/y' }))).toBe('redirected');
    expect(isMaterialRedirect('http://a.org/x', 'https://www.a.org/X/')).toBe(false);
    expect(isMaterialRedirect('https://a.org/x?q=1', 'https://a.org/x')).toBe(false);
    expect(isMaterialRedirect('https://a.org/dir/', 'https://a.org/dir/index.html')).toBe(false);
    expect(isMaterialRedirect('https://a.org/learn/star.html', 'https://a.org/learn/star')).toBe(
      false,
    );
  });

  it('a page without text cannot check a quote', () => {
    expect(classifyFetch(page({ contentType: 'application/pdf', text: undefined }))).toMatchObject({
      verdict: 'ok',
      textOk: false,
    });
    expect(classifyFetch(page({ text: 'tiny' }))).toMatchObject({
      verdict: 'blocked',
      textOk: false,
    });
    expect(textUrlFor('https://archive.org/details/abc_def')).toBe(
      'https://archive.org/download/abc_def/abc_def_djvu.txt',
    );
    expect(textUrlFor('https://a.org/details/abc')).toBeNull();
  });
});

describe('fetching', () => {
  it('fetches each URL once, spaces a host, caps concurrency, and reads the cache next time', async () => {
    const cacheDir = mkdtempSync(join(tmpdir(), 'citecache-'));
    const urls = [
      'https://a.org/1',
      'https://a.org/2',
      'https://a.org/3',
      'https://b.org/1',
      'https://c.org/1',
    ];
    const starts: Record<string, number[]> = {};
    let inFlight = 0;
    let peak = 0;
    const fetcher = async (url: string) => {
      const host = new URL(url).host;
      starts[host] = [...(starts[host] ?? []), Date.now()];
      peak = Math.max(peak, ++inFlight);
      await new Promise((r) => setTimeout(r, 20));
      inFlight--;
      return {
        url,
        status: 200,
        finalUrl: url,
        contentType: 'text/html',
        title: 't',
        text: 'x'.repeat(300),
      };
    };
    const out = (await fetchAll(urls, {
      cacheDir,
      concurrency: 2,
      perHostMs: 120,
      fetcher,
    })) as Map<string, unknown>;
    expect([...out.keys()].sort()).toEqual([...urls].sort());
    expect(peak).toBeLessThanOrEqual(2);
    const a = starts['a.org'];
    expect(a).toHaveLength(3);
    expect(a[1] - a[0]).toBeGreaterThanOrEqual(110);
    expect(a[2] - a[1]).toBeGreaterThanOrEqual(110);
    const again = (await fetchAll(urls, {
      cacheDir,
      fetcher: () => {
        throw new Error('refetched');
      },
    })) as Map<string, unknown>;
    expect(again.size).toBe(5);
  });
});

describe('per source and per term', () => {
  it('judges the quote against the page and ranks the weak terms', () => {
    const sources = parseGuideFile(TERMS, 'demo/terms/en.yaml').map((s: Any) => ({
      ...s,
      guide: 'demo',
    }));
    const entries = new Map([
      [
        'https://en.wikisource.org/wiki/X',
        {
          url: 'https://en.wikisource.org/wiki/X',
          status: 200,
          finalUrl: 'https://en.wikisource.org/wiki/X',
          contentType: 'text/html',
          title: 'X',
          text: `${'filler '.repeat(60)}the zero is a numbered card`,
        },
      ],
      ['http://example.org/p', { url: 'http://example.org/p', status: 404 }],
    ]);
    const judged = judgeSources(sources, entries) as Any[];
    expect(judged.map((s) => [s.urlVerdict, s.quoteVerdict])).toEqual([
      ['ok', 'not-found'],
      ['none', 'none'],
      ['broken', 'none'],
    ]);
    expect(judged[2].issues).toEqual(['not-https']);
    const thin = thinFlags(
      [
        {
          name: 'other-status.md',
          text: '## Questions\n1. Look first at `demo:beta` and the rest.\n| demo:alpha | y | fine |\nA fix: the entry for `demo:alpha` named one source, removed.\n',
        },
      ],
      new Map([['demo', new Set(['demo:alpha', 'demo:beta'])]]),
    ) as Any[];
    expect(thin.map((t) => t.termId)).toEqual(['demo:beta']);
    const terms = summariseTerms(judged, thin) as Any[];
    expect(terms.map((t) => t.termId)).toEqual(['demo:beta', 'demo:alpha']);
    expect(terms[0].reasons.join(';')).toMatch(/broken URL.*no URL resolves.*single source.*thin/);
    expect(terms[1].notFound).toBe(1);
  });
});
