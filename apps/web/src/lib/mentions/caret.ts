// Where the caret of a text area is, so the `@` list can open under its line instead of under the whole
// field. The browser does not say, so a hidden copy of the text area (same box, same text, same wrapping)
// holds an empty marker at the caret and the marker's position is read from the copy. Everything that
// can go wrong answers null and the list stays below the field, as it did before.

/** Computed styles that decide where a line breaks or how tall it is. */
const COPIED = [
  'direction',
  'box-sizing',
  'padding-top',
  'padding-right',
  'padding-bottom',
  'padding-left',
  'border-top-width',
  'border-right-width',
  'border-bottom-width',
  'border-left-width',
  'font-family',
  'font-size',
  'font-weight',
  'font-style',
  'font-stretch',
  'font-kerning',
  'font-variant',
  'font-feature-settings',
  'font-variation-settings',
  'font-size-adjust',
  'letter-spacing',
  'word-spacing',
  'text-transform',
  'text-indent',
  'text-align',
  'tab-size',
  'line-height',
  'white-space',
  'overflow-wrap',
  'word-break',
  'line-break',
  'hyphens',
  'text-wrap',
  'text-rendering',
] as const;

/** The caret's line in the text area's padding box (scroll taken into account), in CSS px. */
export interface CaretLine {
  top: number;
  height: number;
}

/**
 * The line holding the character offset `caret` of `el`, or null when the browser lays it out too
 * differently to trust (no layout, a zero-size marker, wrapping that does not match the real text area).
 */
export function caretLine(el: HTMLTextAreaElement, caret: number): CaretLine | null {
  const host = el.parentElement;
  if (!host || !el.isConnected || el.clientWidth <= 0) return null;
  const css = getComputedStyle(el);
  const borders = Number.parseFloat(css.borderLeftWidth) + Number.parseFloat(css.borderRightWidth);
  if (!Number.isFinite(borders)) return null;
  const mirror = document.createElement('div');
  try {
    const set = (name: string, value: string) => mirror.style.setProperty(name, value);
    for (const name of COPIED) set(name, css.getPropertyValue(name));
    // The same content width as the real field: clientWidth leaves out a scrollbar that takes room.
    set('box-sizing', 'border-box');
    set('width', `${el.clientWidth + borders}px`);
    set('border-style', 'solid');
    set('border-color', 'transparent');
    set('position', 'absolute');
    set('inset-block-start', '0');
    set('inset-inline-start', '0');
    set('visibility', 'hidden');
    set('pointer-events', 'none');
    set('overflow', 'hidden');
    set('height', '0');
    mirror.setAttribute('aria-hidden', 'true');
    const marker = document.createElement('span');
    mirror.append(el.value.slice(0, caret), marker, el.value.slice(caret));
    host.append(mirror);
    const at = marker.getBoundingClientRect();
    const box = mirror.getBoundingClientRect();
    const lineHeight = Number.parseFloat(css.lineHeight);
    if (!(at.height > 0) || !(lineHeight > 0)) return null;
    // The marker is as tall as the font; the line is lineHeight tall around the same middle.
    const middle = at.top + at.height / 2 - box.top - el.clientTop - el.scrollTop;
    const line = { top: middle - lineHeight / 2, height: lineHeight };
    return Number.isFinite(line.top) ? line : null;
  } finally {
    mirror.remove();
  }
}

/** Gap between the caret's line and the list. */
const GAP = 4;

/**
 * Where the list's top edge goes inside the container that holds both the field and the list, or null
 * for "below the field": no measurement, a field of one line (nothing to anchor to), or a caret line
 * the person has scrolled out of sight (more than half of it). `fieldTop` is where the field's padding
 * box starts in the container; `fieldHeight` its visible height.
 */
export function listTop(
  line: CaretLine | null,
  fieldTop: number,
  fieldHeight: number,
): number | null {
  if (!line || !Number.isFinite(fieldTop) || !(fieldHeight > 0)) return null;
  if (fieldHeight < line.height * 1.5) return null;
  // The browser scrolls the caret itself into view, not its whole line: half a line may still hang out.
  const middle = line.top + line.height / 2;
  if (middle < 0 || middle > fieldHeight) return null;
  return Math.round(fieldTop + line.top + line.height + GAP);
}
