import { describe, expect, it } from 'vitest';
import { extractTrailer, MAX_TRAILER_SCAN_CHARS } from './extract.js';
import { findFences, matchBrace, trailerCandidates } from './scan.js';

const T = (extra = '') => `{ "seshatlas_trailer": 1, "summary": "A staged beta."${extra} }`;
const fenced = (body: string, lang = 'json') => `\`\`\`${lang}\n${body}\n\`\`\``;

describe('extractTrailer: finding it (SPEC §10.2 rule 1)', () => {
  it('takes a fenced json block and removes it from the body', () => {
    const r = extractTrailer(`## Overview\n\nRead slowly.\n\n${fenced(T())}\n`);
    expect(r).toEqual({
      body: '## Overview\n\nRead slowly.',
      structured: { seshatlas_trailer: 1, summary: 'A staged beta.' },
      trailer_error: null,
      source: 'fence',
    });
  });

  it('takes the LAST fenced block that has the key', () => {
    const r = extractTrailer(
      [
        'Example:',
        fenced('{ "seshatlas_trailer": 1, "summary": "first" }'),
        'Some config:',
        fenced('{ "other": true }'),
        fenced('{ "seshatlas_trailer": 1, "summary": "last" }'),
        fenced('{ "not": "a trailer" }'),
      ].join('\n\n'),
    );
    expect(r.structured?.summary).toBe('last');
    expect(r.body).toContain('"summary": "first"');
    expect(r.body).toContain('{ "not": "a trailer" }');
    expect(r.body).not.toContain('"last"');
  });

  it('accepts an unlabelled fence, uppercase JSON, tildes and longer fences', () => {
    for (const block of [
      `\`\`\`\n${T()}\n\`\`\``,
      `\`\`\`JSON\n${T()}\n\`\`\``,
      `~~~json\n${T()}\n~~~`,
      `\`\`\`\`json\n${T()}\n\`\`\`\``,
      `   \`\`\`json\n${T()}\n   \`\`\``,
      `\`\`\`json {.trailer}\n${T()}\n\`\`\``,
    ]) {
      const r = extractTrailer(`Answer.\n\n${block}`);
      expect(r.structured?.summary, block).toBe('A staged beta.');
      expect(r.body).toBe('Answer.');
    }
  });

  it('falls back to the last balanced object when there is no fence', () => {
    const r = extractTrailer(`Answer text.\n${T()}\nThanks!`);
    expect(r.source).toBe('braces');
    expect(r.structured?.summary).toBe('A staged beta.');
    expect(r.body).toBe('Answer text.\n\nThanks!');
  });

  it('finds an object inside a fence of another language and takes the fence with it', () => {
    const r = extractTrailer(`Answer.\n\n${fenced(T(), 'javascript')}\n\nBye.`);
    expect(r.source).toBe('braces');
    expect(r.structured?.summary).toBe('A staged beta.');
    expect(r.body).toBe('Answer.\n\nBye.');
  });

  it('handles nested braces and braces, quotes and escapes inside strings', () => {
    const tricky =
      '{ "seshatlas_trailer": 1, "summary": "use { and } freely, \\"quoted\\" and \\\\ too }", ' +
      '"card_notes": [{ "card": "The Moon", "note": "a {nested} note" }], "themes": ["}{"] }';
    for (const text of [`Prose { not json } more.\n${tricky}`, `x ${tricky} y`, fenced(tricky)]) {
      const r = extractTrailer(text);
      expect(r.trailer_error, text).toBe(null);
      expect(r.structured?.summary).toBe('use { and } freely, "quoted" and \\ too }');
      expect(r.structured?.card_notes?.[0]?.note).toBe('a {nested} note');
    }
  });

  it('keeps trailing prose after the trailer', () => {
    const r = extractTrailer(`Before.\n\n${fenced(T())}\n\nAfter the trailer.\n`);
    expect(r.body).toBe('Before.\n\nAfter the trailer.');
  });

  it('keeps CRLF line endings', () => {
    const text = `Line one.\r\n\r\n\`\`\`json\r\n${T()}\r\n\`\`\`\r\n\r\nLine two.\r\n`;
    const r = extractTrailer(text);
    expect(r.structured?.summary).toBe('A staged beta.');
    expect(r.body).toBe('Line one.\r\n\r\nLine two.');
  });

  it('ignores a key mentioned in prose and in escaped strings', () => {
    expect(extractTrailer('I will add the "seshatlas_trailer" key later.')).toMatchObject({
      structured: null,
      trailer_error: null,
      source: null,
    });
    const r = extractTrailer('{ "note": "\\"seshatlas_trailer\\": 1" }');
    expect(r).toMatchObject({ structured: null, trailer_error: null, source: null });
  });

  it('accepts a nested trailer object and leaves the wrapper', () => {
    const r = extractTrailer(`{ "result": ${T()} }`);
    expect(r.structured?.summary).toBe('A staged beta.');
  });

  it('returns the text unchanged when there is no trailer', () => {
    const text = 'Just an answer, no JSON.\n';
    expect(extractTrailer(text)).toEqual({
      body: text,
      structured: null,
      trailer_error: null,
      source: null,
    });
  });
});

describe('extractTrailer: failures never throw and never lose text (rule 2)', () => {
  it.each([
    [
      'malformed JSON in a fence',
      fenced('{ "seshatlas_trailer": 1, "summary": "x", }'),
      /could not be parsed/,
    ],
    [
      'truncated fence',
      '```json\n{ "seshatlas_trailer": 1, "summary": "cut off',
      /could not be parsed/,
    ],
    ['schema: wrong version', fenced('{ "seshatlas_trailer": 2 }'), /seshatlas_trailer/],
    [
      'schema: unknown key',
      fenced('{ "seshatlas_trailer": 1, "mood": "sunny" }'),
      /does not match/,
    ],
    ['schema: bad flag', fenced('{ "seshatlas_trailer": 1, "flags": ["doom"] }'), /flags\.0/],
    [
      'schema: bad horizon date',
      fenced(
        '{ "seshatlas_trailer": 1, "predictions": [{ "text": "x", "horizon": { "from": "soon" } }] }',
      ),
      /predictions\.0\.horizon\.from/,
    ],
    [
      'schema: confidence > 1',
      fenced('{ "seshatlas_trailer": 1, "predictions": [{ "text": "x", "confidence": 2 }] }'),
      /confidence/,
    ],
    [
      'summary too long',
      fenced(`{ "seshatlas_trailer": 1, "summary": "${'x'.repeat(801)}" }`),
      /summary/,
    ],
    [
      'unclosed bare object',
      'Here: { "seshatlas_trailer": 1, "summary": "never closed"',
      /no complete JSON object/,
    ],
  ])('%s', (_name, text, error) => {
    const r = extractTrailer(text);
    expect(r.structured).toBe(null);
    expect(r.trailer_error).toMatch(error);
    expect(r.body).toBe(text);
    expect(r.trailer_error?.length).toBeLessThanOrEqual(500);
  });

  it('takes the object out of an array wrapper (lenient, leaves the brackets)', () => {
    const r = extractTrailer(fenced('[{ "seshatlas_trailer": 1 }]'));
    expect(r.structured).toEqual({ seshatlas_trailer: 1 });
    expect(r.body).toBe('```json\n[\n\n]\n```');
  });

  it('counts summary length in code points, like the JSON Schema', () => {
    const r = extractTrailer(
      fenced(`{ "seshatlas_trailer": 1, "summary": "${'😀'.repeat(800)}" }`),
    );
    expect(r.trailer_error).toBe(null);
  });

  it('rejects prototype keys instead of honouring them', () => {
    for (const key of ['__proto__', 'constructor', 'prototype']) {
      const r = extractTrailer(
        fenced(`{ "seshatlas_trailer": 1, "${key}": { "polluted": true } }`),
      );
      expect(r.structured, key).toBe(null);
      expect(r.trailer_error).toMatch(/does not match/);
    }
    expect(({} as Record<string, unknown>).polluted).toBe(undefined);
  });

  it('refuses to scan absurdly long text but keeps it', () => {
    const text = `"seshatlas_trailer": ${'x'.repeat(MAX_TRAILER_SCAN_CHARS)}`;
    const r = extractTrailer(text);
    expect(r.body).toBe(text);
    expect(r.trailer_error).toMatch(/too long/);
  });
});

describe('extractTrailer: the input rule (ADR-0156)', () => {
  // The escapes of a trailer are typed text in the markdown (six characters each), so a cleaner at the request boundary never sees
  // them; the parsed value and the messages that quote its keys are where a NUL or an unpaired surrogate can show up.
  it('cleans what the escapes of a trailer spell, in every string, and leaves an honest trailer as it was', () => {
    const r = extractTrailer(
      fenced(
        '{ "seshatlas_trailer": 1, "summary": "a\\u0000b\\ud800c", "themes": ["t\\u0000x", "pair \\ud83d\\ude00 ok"] }',
      ),
    );
    expect(r.trailer_error).toBeNull();
    expect(r.structured).toEqual({
      seshatlas_trailer: 1,
      summary: 'ab\ufffdc',
      themes: ['tx', 'pair \u{1F600} ok'],
    });
    const honest = extractTrailer(fenced(T(', "themes": ["灯塔", "café \u{1F600}"]')));
    expect(Object.keys(honest.structured ?? {})).toEqual([
      'seshatlas_trailer',
      'summary',
      'themes',
    ]);
    expect(honest.structured?.themes).toEqual(['灯塔', 'café \u{1F600}']);
  });

  it('cleans the message about a key that the schema does not know', () => {
    const r = extractTrailer(fenced('{ "seshatlas_trailer": 1, "a\\u0000b\\ud800": 1 }'));
    expect(r.structured).toBeNull();
    expect(r.trailer_error).toContain('Unrecognized key: "ab\ufffd"');
    expect(r.trailer_error).not.toContain('\u0000');
    expect(r.trailer_error).not.toMatch(/\p{Cs}/u);
  });

  it('does not leave half of a pair where a long message is cut', () => {
    // five unknown keys of 150 emoji make a message of about 1,500 units that is cut at 499; a pad of one unit moves the cut to the
    // middle of a pair for one of the two spellings
    for (const pad of ['', 'x']) {
      const keys = Array.from({ length: 5 }, (_, i) => `"${pad}${'\u{1F600}'.repeat(150)}${i}": 1`);
      const r = extractTrailer(fenced(`{ "seshatlas_trailer": 1, ${keys.join(', ')} }`));
      expect(r.trailer_error?.length).toBeLessThanOrEqual(500);
      expect(r.trailer_error).not.toMatch(/\p{Cs}/u);
    }
  });
});

describe('extractTrailer: adversarial input stays fast', () => {
  const cases: [string, string][] = [
    ['200k opening braces then a key', `${'{'.repeat(200_000)}"seshatlas_trailer": 1`],
    ['many keys, no objects', '"seshatlas_trailer": 1, '.repeat(20_000)],
    ['many unclosed objects', '{ "seshatlas_trailer": 1, "a": "'.repeat(10_000)],
    ['a huge string', `{ "seshatlas_trailer": 1, "summary": "${'\\"'.repeat(100_000)}`],
    ['many fences', `${'```json\n"seshatlas_trailer":\n'.repeat(20_000)}`],
    [
      'deep nesting',
      `{ "seshatlas_trailer": 1, "themes": ${'['.repeat(50_000)}${']'.repeat(50_000)} }`,
    ],
    ['valid trailer after junk', `${'{ {{ "} '.repeat(25_000)}\n${fenced(T())}`],
  ];
  it.each(cases)('%s', (_name, text) => {
    const t0 = performance.now();
    const r = extractTrailer(text);
    expect(performance.now() - t0).toBeLessThan(1000);
    expect(typeof r.body).toBe('string');
  });

  it('still finds a valid trailer after junk', () => {
    expect(extractTrailer(cases[6]?.[1] ?? '').structured?.summary).toBe('A staged beta.');
  });
});

describe('scanners', () => {
  it('finds fences, including an unclosed one at the end', () => {
    const text = '```js\na\n```\ntext\n~~~~\nb\n~~~\nc';
    expect(findFences(text).map((f) => [f.lang, text.slice(f.contentStart, f.contentEnd)])).toEqual(
      [
        ['js', 'a\n'],
        ['', 'b\n~~~\nc'],
      ],
    );
  });

  it('scans a long would-be fence line in linear time and keeps the no-backtick rule', () => {
    const long = `"seshatlas_trailer": 1\n\`\`\`${'a'.repeat(199_000)}\`\n`;
    const t = performance.now();
    extractTrailer(long);
    findFences(`\`\`\`${' \t'.repeat(100_000)}\``);
    expect(performance.now() - t).toBeLessThan(500); // quadratic backtracking took seconds
    // A backtick after the marker means "not an opener": only the last line opens.
    expect(findFences('```a`b\nx\n```').map((f) => f.start)).toEqual([9]);
    expect(findFences('~~~ js `x`\ny\n~~~').map((f) => f.start)).toEqual([13]);
    expect(findFences('````js  extra\nz\n````').map((f) => f.lang)).toEqual(['js']);
  });

  it('matches braces outside strings only', () => {
    const s = '{"a":"}{","b":{"c":"\\"}"}}';
    expect(matchBrace(s, 0, { left: 1000 })).toBe(s.length);
    expect(matchBrace('{ never', 0, { left: 1000 })).toBe(-1);
    expect(matchBrace(`{${' '.repeat(100)}}`, 0, { left: 10 })).toBe(-1); // budget
  });

  it('offers the innermost enclosing object first', () => {
    const s = 'x { "outer": { "seshatlas_trailer": 1 } } y';
    expect(trailerCandidates(s).map((c) => s.slice(c.start, c.end))).toEqual([
      '{ "seshatlas_trailer": 1 }',
      '{ "outer": { "seshatlas_trailer": 1 } }',
    ]);
  });
});
