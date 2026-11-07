// The Markdown subset of a hint body: what it draws, and everything it refuses to draw as an element.
import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import HintMarkdown from './HintMarkdown.svelte';

function md(source: string) {
  return render(HintMarkdown, { source }).container.querySelector('.md') as HTMLElement;
}

describe('HintMarkdown', () => {
  it('draws paragraphs, emphasis, strong, lists and quotes', async () => {
    const root = md(
      'One *soft* and **strong** word.\n\n- a\n- b\n\n1. first\n2. second\n\n> quoted',
    );
    expect(root.querySelectorAll(':scope > p')).toHaveLength(1);
    expect(root.querySelector('em')).toHaveTextContent('soft');
    expect(root.querySelector('strong')).toHaveTextContent('strong');
    expect(root.querySelectorAll('ul > li')).toHaveLength(2);
    expect(root.querySelectorAll('ol > li')).toHaveLength(2);
    expect(root.querySelector('blockquote')).toHaveTextContent('quoted');
    expect(await axeViolations()).toEqual([]);
  });

  it('links only http and https, with rel="noopener noreferrer"', () => {
    const root = md(
      '[web](https://example.org/a) [plain](http://example.org) [mail](mailto:a@b.c) [js](javascript:alert(1)) <https://auto.example>',
    );
    const links = [...root.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://example.org/a',
      'http://example.org/',
      'https://auto.example/',
    ]);
    for (const a of links) expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    expect(root).toHaveTextContent('mail');
    expect(root).toHaveTextContent('js');
    expect(root.innerHTML).not.toContain('mailto:');
    expect(root.innerHTML).not.toContain('javascript:');
  });

  it('draws no heading, image, table, code, rule or raw HTML element: the text is shown as text', () => {
    const root = md(
      [
        '# Title',
        '',
        '![alt text](https://example.org/x.png)',
        '',
        '| a | b |',
        '|---|---|',
        '| 1 | 2 |',
        '',
        '```',
        'code',
        '```',
        '',
        '---',
        '',
        '<script>alert(1)</script><img src=x onerror=alert(1)>',
      ].join('\n'),
    );
    for (const tag of [
      'h1',
      'h2',
      'h3',
      'img',
      'table',
      'pre',
      'code',
      'hr',
      'script',
      'iframe',
      'input',
    ])
      expect(root.querySelector(tag), tag).toBeNull();
    expect(root).toHaveTextContent('Title');
    expect(root).toHaveTextContent('alt text');
    expect(root).toHaveTextContent('<script>alert(1)</script>');
    expect(root.querySelectorAll('[onerror]')).toHaveLength(0);
  });
});
