// The fade of an aspect line that enters or leaves (plan 5.1, 6.4): Web Animations on the drawn elements, lab-local, found by the
// stable keys. A leaving line is already gone from the new scene, so a copy of it is taken before the update and faded out in a group
// of its own at the end of the same `<svg>` (so it keeps its place under zoom). Skipped under reduced motion, and when more than a
// dozen lines change at once (a jump across the sky is not a crossing of one threshold).
export const FADE_MS = 400;
export const FADE_MAX = 12;

const q = (svg: Element, key: string): Element | null => {
  try {
    return svg.querySelector(`[data-key="${CSS.escape(key)}"]`);
  } catch {
    return null;
  }
};

/** Copies of the elements of `keys`, taken before the DOM changes. Their ids are dropped (a page may not repeat an id). */
export function copyLeaving(svg: Element | null, keys: readonly string[]): Element[] {
  if (!svg || keys.length === 0 || keys.length > FADE_MAX) return [];
  return keys.flatMap((k) => {
    const el = q(svg, k);
    if (!el) return [];
    const copy = el.cloneNode(true) as Element;
    copy.removeAttribute('id');
    for (const inner of copy.querySelectorAll('[id]')) inner.removeAttribute('id');
    return [copy];
  });
}

/** Fade the copies out in a group at the end of the picture, and the entering elements in. */
export function runFades(
  svg: Element | null,
  leaving: readonly Element[],
  entering: readonly string[],
): void {
  if (!svg) return;
  if (leaving.length) {
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.setAttribute('aria-hidden', 'true');
    group.setAttribute('data-fade', 'out');
    for (const c of leaving) group.append(c);
    svg.append(group);
    const done = () => group.remove();
    const first = group.animate?.([{ opacity: 1 }, { opacity: 0 }], {
      duration: FADE_MS,
      easing: 'ease-out',
      fill: 'forwards',
    });
    if (first) void first.finished.then(done, done);
    else done();
  }
  if (entering.length && entering.length <= FADE_MAX)
    for (const k of entering) {
      const el = q(svg, k);
      el?.animate?.([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-in' });
    }
}
