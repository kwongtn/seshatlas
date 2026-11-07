import { describe, expect, test } from 'vitest';
import { markdownFindings } from './markdown.js';

const kinds = (text: string) => markdownFindings(text).map((f) => f.kind);

describe('the Markdown subset of a guide body', () => {
  test('paragraphs, emphasis, strong, lists, quotes and https links are inside the subset', () => {
    const text = [
      '*Arcana* is the plural of **arcanum**, a secret.',
      '',
      '- the **major arcana**: 22 cards;',
      '- the _minor arcana_: 56 cards.',
      '',
      '1. first',
      '2) second',
      '',
      '> A quotation, with a [link](https://example.org/a_(b)).',
      '',
      'A bare URL https://example.org is plain text, and 3 < 4 is not a tag.',
    ].join('\n');
    expect(markdownFindings(text)).toEqual([]);
  });

  test('raw HTML, comments and autolinks are refused', () => {
    expect(kinds('Some <b>bold</b> text')).toEqual(['html']);
    expect(kinds('<!-- hidden -->')).toEqual(['html']);
    expect(kinds('See <https://example.org>.')).toEqual(['html']);
    expect(kinds('An escaped \\<b> is text.')).toEqual([]);
    expect(kinds('a<b starts what looks like a tag')).toEqual(['html']); // a heuristic: it errs on the side of refusing
  });

  test('headings, rules, code, tables, images and reference links are refused', () => {
    expect(kinds('# Title')).toEqual(['unsupported']);
    expect(kinds('Title\n=====')).toEqual(['unsupported']);
    expect(kinds('text\n\n---\n\ntext')).toEqual(['unsupported']);
    expect(kinds('Use `code` here')).toEqual(['unsupported']);
    expect(kinds('```\nfence\n```')).toEqual(['unsupported', 'unsupported']);
    expect(kinds('text\n\n    indented code')).toEqual(['unsupported']);
    expect(kinds('| a | b |\n|---|---|\n| 1 | 2 |')).toEqual(['unsupported']);
    expect(kinds('![alt](https://example.org/a.png)')).toEqual(['unsupported']);
    expect(kinds('[1]: https://example.org')).toEqual(['unsupported']);
  });

  test('a list item may carry an indented continuation', () => {
    expect(kinds('- one\n\n    still item one\n- two')).toEqual([]);
  });

  test('links: https is fine, http is a softer finding, everything else is refused', () => {
    expect(kinds('[a](https://example.org)')).toEqual([]);
    expect(kinds('[a](HTTPS://example.org)')).toEqual([]);
    expect(kinds('[a](http://example.org)')).toEqual(['link-http']);
    for (const dest of [
      'mailto:a@example.org',
      'ftp://example.org',
      '/relative',
      '#frag',
      '//host/x',
      'javascript:alert(1)',
      '',
    ])
      expect(kinds(`[a](${dest})`), dest).toEqual(['link-scheme']);
  });

  test('a finding names its line', () => {
    const [f] = markdownFindings('fine\n\n# Heading');
    expect(f?.line).toBe(3);
    expect(f?.message).toContain('Heading');
  });
});
