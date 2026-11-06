import { afterEach, describe, expect, it, vi } from 'vitest';
import { caretLine, listTop } from './caret.js';

describe('listTop', () => {
  const line = { top: 48, height: 24 };

  it('puts the list under the caret line, in the container of the field', () => {
    // field starts 30px into the container: 30 + 48 + 24 + 4
    expect(listTop(line, 30, 200)).toBe(106);
  });

  it('keeps a caret line that hangs out by less than half of it (the browser reveals the caret only)', () => {
    expect(listTop({ top: 185, height: 24 }, 0, 200)).toBe(213);
    expect(listTop({ top: -8, height: 24 }, 0, 200)).toBe(20);
  });

  it('first line of a field, last line of a field', () => {
    expect(listTop({ top: 12, height: 24 }, 0, 200)).toBe(40);
    expect(listTop({ top: 164, height: 24 }, 0, 200)).toBe(192);
  });

  it('falls back to "below the field" (null) for anything it cannot trust', () => {
    expect(listTop(null, 30, 200)).toBeNull(); // no measurement
    expect(listTop(line, Number.NaN, 200)).toBeNull();
    expect(listTop(line, 30, 0)).toBeNull(); // no layout
    expect(listTop(line, 30, 30)).toBeNull(); // a field of one line: nothing to anchor to
    expect(listTop({ top: -40, height: 24 }, 30, 200)).toBeNull(); // scrolled above
    expect(listTop({ top: 190, height: 24 }, 30, 200)).toBeNull(); // scrolled below
    expect(listTop({ top: -14, height: 24 }, 30, 200)).toBeNull(); // more than half above
  });
});

describe('caretLine', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  function field(value: string) {
    const host = document.createElement('div');
    const el = document.createElement('textarea');
    el.value = value;
    el.style.lineHeight = '24px';
    el.style.padding = '8px 12px';
    el.style.border = '1px solid';
    host.append(el);
    document.body.append(host);
    Object.defineProperty(el, 'clientWidth', { value: 300, configurable: true });
    return { host, el };
  }

  it('has nothing to measure without layout (jsdom, a detached or hidden field)', () => {
    const { el } = field('Ask @al');
    Object.defineProperty(el, 'clientWidth', { value: 0, configurable: true });
    expect(caretLine(el, 7)).toBeNull();
    const loose = document.createElement('textarea');
    expect(caretLine(loose, 0)).toBeNull();
    // clientWidth is set but every box is 0 x 0: the marker has no height.
    const { el: boxless } = field('Ask @al');
    expect(caretLine(boxless, 7)).toBeNull();
  });

  it('copies the text area into a hidden mirror with a marker at the caret, reads it, and removes it', () => {
    const { host, el } = field('first line\nAsk @al and more');
    let mirrorText = '';
    let mirrorStyle: CSSStyleDeclaration | undefined;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this instanceof HTMLSpanElement) {
        mirrorText = this.parentElement?.textContent ?? '';
        mirrorStyle = (this.parentElement as HTMLElement).style;
        // the marker: 16px tall font box on the second line (line 24px + padding 8 + 1 border)
        return { top: 1 + 8 + 24 + 4, height: 16 } as DOMRect;
      }
      return { top: 0, height: 0 } as DOMRect;
    });
    Object.defineProperty(el, 'clientTop', { value: 1, configurable: true });
    el.scrollTop = 0;

    const line = caretLine(el, 'first line\nAsk @al'.length);

    expect(mirrorText).toBe('first line\nAsk @al and more');
    expect(mirrorStyle?.getPropertyValue('visibility')).toBe('hidden');
    expect(mirrorStyle?.getPropertyValue('position')).toBe('absolute');
    // content width of the real field: clientWidth 300 plus two 1px borders, border-box
    expect(mirrorStyle?.getPropertyValue('width')).toBe('302px');
    // marker middle 37 + 8 = 45 from the mirror's top edge, minus the border, centred on a 24px line
    expect(line).toEqual({ top: 45 - 1 - 12, height: 24 });
    expect(host.children).toHaveLength(1); // the mirror is gone
  });

  it('subtracts how far the text area has scrolled', () => {
    const { el } = field('a\nb\nc\nd');
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      return (
        this instanceof HTMLSpanElement ? { top: 100, height: 16 } : { top: 0, height: 0 }
      ) as DOMRect;
    });
    el.scrollTop = 60;
    expect(caretLine(el, 4)?.top).toBe(100 + 8 - 60 - 12);
  });
});
