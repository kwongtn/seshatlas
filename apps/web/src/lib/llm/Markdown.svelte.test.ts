import { render } from '@testing-library/svelte';
import { describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import Markdown from './Markdown.svelte';
import { decodeEntities, safeHref } from './markdown.js';

function md(source: string, headingOffset?: number) {
  const { container } = render(
    Markdown,
    headingOffset === undefined ? { source } : { source, headingOffset },
  );
  return container.querySelector('.md') as HTMLElement;
}

describe('Markdown rendering', () => {
  it('renders the common elements as elements', async () => {
    const root = md(
      [
        '# Title',
        '',
        'Some **bold**, _em_, ~~gone~~ and `code`.  ',
        'Next line',
        '',
        '- [x] done',
        '- [ ] open',
        '',
        '3. three',
        '4. four',
        '',
        '> quoted',
        '',
        '| Card | Note |',
        '|:-----|-----:|',
        '| Moon | wait |',
        '',
        '---',
        '',
        '```',
        'const x = 1;',
        '```',
      ].join('\n'),
    );
    expect(root.querySelector('h3')).toHaveTextContent('Title'); // default offset 2
    expect(root.querySelector('strong')).toHaveTextContent('bold');
    expect(root.querySelector('em')).toHaveTextContent('em');
    expect(root.querySelector('del')).toHaveTextContent('gone');
    expect(root.querySelector('p code')).toHaveTextContent('code');
    expect(root.querySelector('br')).not.toBeNull();
    const boxes = root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect([...boxes].map((b) => [b.checked, b.disabled])).toEqual([
      [true, true],
      [false, true],
    ]);
    expect(root.querySelector('ol')).toHaveAttribute('start', '3');
    expect(root.querySelector('blockquote')).toHaveTextContent('quoted');
    expect(root.querySelector('th')).toHaveTextContent('Card');
    expect(root.querySelectorAll('td')[1]).toHaveStyle({ textAlign: 'right' });
    expect(root.querySelector('hr')).not.toBeNull();
    expect(root.querySelector('pre code')).toHaveTextContent('const x = 1;');
    expect(await axeViolations()).toEqual([]);
  });

  it('adds no stray spaces between inline pieces', () => {
    expect(md('a**b**c').textContent?.trim()).toBe('abc');
  });

  it('shifts headings by the offset and caps them at h6', () => {
    const root = md('# One\n\n###### Six', 1);
    expect(root.querySelector('h2')).toHaveTextContent('One');
    expect(root.querySelector('h6')).toHaveTextContent('Six');
    expect(root.querySelector('h1')).toBeNull();
  });

  it('decodes character references once, as CommonMark does', () => {
    const root = md('a &amp; b &copy; &#169; &lt;i&gt; &amp;copy; &notit; &copy x\n\n`&amp; <b>`');
    const [p, code] = [
      root.querySelector('p') as HTMLElement,
      root.querySelector('code') as HTMLElement,
    ];
    expect(p.textContent).toBe('a & b © © <i> &copy; &notit; &copy x');
    expect(root.querySelector('i')).toBeNull();
    expect(code.textContent).toBe('&amp; <b>'); // code spans are literal
  });
});

describe('Markdown safety', () => {
  it('shows raw HTML as text and creates no elements from it', () => {
    const root = md(
      '<script>alert(1)</script>\n\nhello <img src=x onerror="alert(1)"> <b onclick="x()">bold?</b>\n\n<iframe src="https://evil.example"></iframe>',
    );
    expect(root.querySelector('script, img, iframe, b')).toBeNull();
    expect(root.textContent).toContain('<script>alert(1)</script>');
    expect(root.textContent).toContain('<img src=x onerror="alert(1)">');
    expect(root.querySelectorAll('[onerror], [onclick]')).toHaveLength(0);
  });

  it('links only http, https and mailto, with noopener noreferrer', () => {
    const root = md(
      [
        '[ok](https://example.com/a?x=1&amp;y=2 "T &amp; c")',
        '[mail](mailto:me@example.com)',
        '[js](javascript:alert(1))',
        '[JS](JaVaScRiPt:alert(1))',
        '[ent](&#106;avascript:alert(1))',
        '[data](data:text/html;base64,PHNjcmlwdD4=)',
        '[vb](vbscript:msgbox(1))',
        '[rel](/api/readings)',
        '[ref][r] and [bad][b]',
        '<https://auto.example/?q&amp;r> <javascript:alert(1)> www.example.org',
        '',
        '[r]: https://ref.example',
        '[b]: javascript:alert(2)',
      ].join('\n'),
    );
    const links = [...root.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual([
      'https://example.com/a?x=1&y=2',
      'mailto:me@example.com',
      'https://ref.example/',
      'https://auto.example/?q&amp;r',
      'http://www.example.org/',
    ]);
    for (const a of links) expect(a).toHaveAttribute('rel', 'noopener noreferrer');
    expect(links[0]).toHaveAttribute('title', 'T & c');
    // Refused links keep their text.
    for (const text of ['js', 'JS', 'ent', 'data', 'vb', 'rel', 'bad', 'javascript:alert(1)']) {
      expect(root.textContent).toContain(text);
    }
  });

  it('never loads images: alt text, plus a link only for http(s)', () => {
    const root = md(
      '![The Moon &amp; stars](https://img.example/moon.png) ![x](javascript:alert(1)) ![](data:image/png;base64,AAAA)',
    );
    expect(root.querySelector('img')).toBeNull();
    expect(root.textContent).toContain('The Moon & stars');
    const links = [...root.querySelectorAll('a')];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://img.example/moon.png']);
  });
});

describe('safeHref and decodeEntities', () => {
  it('normalises allowed URLs and refuses the rest', () => {
    expect(safeHref(' https://a.example/x ')).toBe('https://a.example/x');
    expect(safeHref('java\tscript:alert(1)')).toBeNull();
    expect(safeHref('\u0000javascript:alert(1)')).toBeNull();
    expect(safeHref('%6A%61vascript:alert(1)')).toBeNull();
    expect(safeHref('//evil.example')).toBeNull();
    expect(safeHref('&#x6A;avascript:1')).toBeNull();
    expect(safeHref('https://a.example/&amp;', { literal: true })).toBe('https://a.example/&amp;');
  });

  it('decodes complete references only', () => {
    expect(decodeEntities('&lt;&gt;&quot;&#39;&#x1F319;')).toBe('<>"\'🌙');
    expect(decodeEntities('&copy &copyx; &semi;')).toBe('&copy &copyx; ;');
  });
});
