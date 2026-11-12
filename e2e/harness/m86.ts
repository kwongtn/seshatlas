// M8.6 helpers (ADR-0087): the in-page measurements of the reflow and accessibility sweep. Each one runs in the browser and
// returns plain strings, so a failure names the element, not just a number.
import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';

/** WCAG 2.2 AA, with target-size (2.5.8), color-contrast and label-content-name-mismatch (2.5.3) among them. */
export const AXE_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

/**
 * Controls that sticky or fixed chrome (the top bar, the tab bar, the save bar) or an open sheet covers at this scroll position,
 * marked with `data-m86-covered` so that axe can leave them out, and described for the report. Their middle is hit-tested; a
 * control covered by anything that is NOT fixed or sticky is a real overlap and is not marked.
 */
export function markCoveredByChrome(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    const chrome = (el: Element | null) => {
      for (let p = el; p; p = p.parentElement) {
        const position = getComputedStyle(p).position;
        if (position === 'fixed' || position === 'sticky') return p;
      }
      return null;
    };
    const selector =
      'a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]';
    for (const el of document.querySelectorAll(selector)) {
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      let covered = false;
      // The middle and the four corners (inset, for rounded ones): any of them under chrome counts as covered.
      const dx = Math.min(6, r.width / 4);
      const dy = Math.min(6, r.height / 4);
      for (const x of [r.left + dx, r.left + r.width / 2, r.right - dx])
        for (const y of [r.top + dy, r.top + r.height / 2, r.bottom - dy]) {
          if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) continue;
          const top = document.elementFromPoint(x, y);
          if (!top || top === el || el.contains(top) || top.contains(el)) continue;
          if (chrome(top)) covered = true;
        }
      if (covered) {
        el.setAttribute('data-m86-covered', '');
        out.push(
          `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 24)}"`,
        );
      }
    }
    return out;
  });
}

/**
 * Axe on the page now, one line per violation (any impact). Rules are never switched off. With `skipCovered`, controls that the
 * page's own sticky or fixed chrome covers at this scroll position are left out of THIS scan (axe's target-size reads what is on
 * screen and cannot know the page scrolls; the closed scan at rest and the keyboard-focus test judge those controls).
 * Returns the lines and what was left out.
 */
export async function axeScan(
  page: Page,
  skipCovered = false,
): Promise<{ lines: string[]; skipped: string[] }> {
  const skipped = skipCovered ? await markCoveredByChrome(page) : [];
  try {
    const builder = new AxeBuilder({ page }).withTags(AXE_TAGS);
    if (skipped.length) builder.exclude('[data-m86-covered]');
    const { violations } = await builder.analyze();
    // M86_TRACE=1 adds what axe saw (the markup and its message) to each line.
    const why = (n: (typeof violations)[number]['nodes'][number]) =>
      process.env.M86_TRACE
        ? ` {${n.html.slice(0, 120)} ; ${n.any[0]?.message ?? n.all[0]?.message ?? ''}}`
        : '';
    const lines = violations.map(
      (v) =>
        `${v.id} (${v.impact}): ${v.nodes
          .map((n) => n.target.join(' ') + why(n))
          .slice(0, 3)
          .join(' | ')}`,
    );
    return { lines, skipped };
  } finally {
    if (skipped.length)
      await page.evaluate(() => {
        for (const el of document.querySelectorAll('[data-m86-covered]'))
          el.removeAttribute('data-m86-covered');
      });
  }
}

/** `axeScan`'s lines alone. */
export const axeLines = async (page: Page, skipCovered = false) =>
  (await axeScan(page, skipCovered)).lines;

/**
 * Reflow (WCAG 1.4.10): nothing makes the page scroll sideways. Returns [] when the document fits, else the widest elements that
 * stick out and that no scrolling container of their own holds in (the thing to fix), with how far.
 */
export function overflowOffenders(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const root = document.documentElement;
    const width = window.innerWidth;
    if (root.scrollWidth <= width) return [];
    const nameOf = (el: Element) => {
      const text = (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);
      const cls = [...el.classList].slice(0, 2).join('.');
      return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${cls ? `.${cls}` : ''} "${text}"`;
    };
    const held = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (cs.position === 'fixed') return true;
        if (cs.overflowX !== 'visible') return true; // it scrolls or clips inside itself
      }
      return false;
    };
    const out: { right: number; line: string }[] = [];
    for (const el of document.body.querySelectorAll('*')) {
      if (el.closest('svg') && el.tagName.toLowerCase() !== 'svg') continue; // an svg clips its own drawing
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.right <= width + 0.5 || held(el)) continue;
      if (getComputedStyle(el).position === 'fixed') continue;
      out.push({ right: r.right, line: `${nameOf(el)} ends at ${Math.round(r.right)}px` });
    }
    out.sort((a, b) => b.right - a.right);
    return [
      `document is ${root.scrollWidth}px wide in a ${width}px window`,
      ...out.slice(0, 4).map((o) => o.line),
    ];
  });
}

/** The box (a popover, a disclosure) is wholly inside the window. Returns a line when it is not. */
export function outside(page: Page, selector: string): Promise<string | null> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return `${sel} is not on the page`;
    const r = el.getBoundingClientRect();
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (r.left >= -0.5 && r.right <= w + 0.5 && r.top >= -0.5 && r.bottom <= h + 0.5) return null;
    return `${sel} is at ${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)} in a ${w}x${h} window`;
  }, selector);
}

/** Same, for a box that may be taller than the window and scrolls with the page: only the sides must fit. */
export function outsideSides(page: Page, selector: string): Promise<string | null> {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return `${sel} is not on the page`;
    const r = el.getBoundingClientRect();
    const w = window.innerWidth;
    if (r.left >= -0.5 && r.right <= w + 0.5) return null;
    return `${sel} runs from ${Math.round(r.left)}px to ${Math.round(r.right)}px in a ${w}px window`;
  }, selector);
}

/**
 * WCAG 2.4.11 (focus not obscured): nothing, such as the sticky top bar, the fixed tab bar or the wizard's save bar, is drawn over
 * the focused control. Hit-tested at its four corners (inset, to stay inside a rounded corner) and its middle, so a control half
 * under a bar is found, not only one wholly under it. A control taller than half the window (a scrolling region that holds a whole
 * list) cannot be clear of the bars at both ends: for those the test is the AA one, that not all of what shows is covered.
 * Returns a line when the focus is obscured, else null.
 */
export function focusObscured(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (!el || el === document.body) return null;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) return null;
    const name = `${el.tagName.toLowerCase()} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 30)}"`;
    const tall = r.height > window.innerHeight / 2;
    // The part that shows: a tall region runs off the window, and what counts is what is on screen.
    const left = Math.max(r.left, 0);
    const right = Math.min(r.right, window.innerWidth);
    const top = tall ? Math.max(r.top, 0) : r.top;
    const bottom = tall ? Math.min(r.bottom, window.innerHeight) : r.bottom;
    const dx = Math.min(8, (right - left) / 4);
    const dy = Math.min(8, (bottom - top) / 4);
    let seen = 0;
    const covers: string[] = [];
    for (const x of [left + dx, (left + right) / 2, right - dx])
      for (const y of [top + dy, (top + bottom) / 2, bottom - dy]) {
        if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) continue; // off screen, not covered
        seen++;
        const hit = document.elementFromPoint(x, y);
        if (hit && hit !== el && !el.contains(hit) && !hit.contains(el)) {
          const bar = hit.closest('header, nav, [popover], .toast, [role=status]') ?? hit;
          covers.push(
            `${Math.round(x)},${Math.round(y)} by ${bar.tagName.toLowerCase()}.${[...bar.classList].slice(0, 1).join('.')}`,
          );
        }
      }
    const obscured = tall ? seen > 0 && covers.length === seen : covers.length > 0;
    return obscured
      ? `${name} (${Math.round(r.top)} to ${Math.round(r.bottom)}) is covered at ${covers[0]}`
      : null;
  });
}

/**
 * Text at 200% (WCAG 1.4.4): controls that clip their own text, text that spills out of its control, and controls that overlap
 * each other. The content inside a fixed or sticky bar is left out of the overlap test (it sits over the page by design).
 */
export function zoomProblems(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const problems: string[] = [];
    const nameOf = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}${[...el.classList]
        .filter((c) => !c.startsWith('svelte-'))
        .slice(0, 2)
        .map((c) => `.${c}`)
        .join(
          '',
        )} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 32)}" in ${el.parentElement?.tagName.toLowerCase()}.${[...(el.parentElement?.classList ?? [])].filter((c) => !c.startsWith('svelte-')).join('.')}`;
    // A closed <details> still lays out its content (a zero-height box), so a link in a closed disclosure has a box that sits on what
    // is below. Only its summary is on screen; the content is not, and it is not checked here.
    const folded = (el: Element) => {
      for (let p = el.parentElement; p; p = p.parentElement) {
        if (p.tagName === 'DETAILS' && !(p as HTMLDetailsElement).open)
          if (!(el.tagName === 'SUMMARY' && el.parentElement === p)) return true;
      }
      return false;
    };
    // Not on screen for a person: the page behind an open modal dialog (inert), and a control scrolled out of view inside its own
    // scrolling box (a dialog body). Their boxes still sit where layout put them, on top of whatever lies there.
    const modal = document.querySelector('dialog:modal');
    const unseen = (el: Element) => {
      if (modal && !modal.contains(el)) return true;
      const r = el.getBoundingClientRect();
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const cs = getComputedStyle(p);
        if (!/auto|scroll|hidden|clip/.test(cs.overflowX + cs.overflowY)) continue;
        const b = p.getBoundingClientRect();
        if (r.bottom <= b.top || r.top >= b.bottom || r.right <= b.left || r.left >= b.right)
          return true;
      }
      return false;
    };
    const controls = [
      ...document.querySelectorAll<HTMLElement>(
        'main a[href], main button, main summary, main input:not([type=hidden]), main select, main textarea, main [role=tab], main [role=button]',
      ),
    ].filter((el) => {
      const r = el.getBoundingClientRect();
      return (
        r.width > 0 &&
        r.height > 0 &&
        getComputedStyle(el).visibility !== 'hidden' &&
        !folded(el) &&
        !unseen(el)
      );
    });

    for (const el of controls) {
      // Text that runs past its own control's box.
      const range = document.createRange();
      range.selectNodeContents(el);
      const box = el.getBoundingClientRect();
      for (const t of range.getClientRects()) {
        if (t.width === 0) continue;
        if (t.right > box.right + 1.5 || t.left < box.left - 1.5) {
          problems.push(
            `${nameOf(el)}: its text runs past the control (${Math.round(t.left)} to ${Math.round(t.right)}, control ${Math.round(box.left)} to ${Math.round(box.right)})`,
          );
          break;
        }
      }
    }
    // Anything that clips its own content (overflow hidden or clip) while holding more than it shows.
    for (const el of document.querySelectorAll<HTMLElement>('main *')) {
      const cs = getComputedStyle(el);
      if (
        cs.overflowX !== 'hidden' &&
        cs.overflowX !== 'clip' &&
        cs.overflowY !== 'hidden' &&
        cs.overflowY !== 'clip'
      )
        continue;
      if (el.closest('svg') || el.classList.contains('visually-hidden')) continue;
      // The browser's own file picker keeps "No file chosen" inside a fixed-width box that scrolls its inside: it is not the app's
      // text, and the button in it stays whole and operable.
      if (el instanceof HTMLInputElement && el.type === 'file') continue;
      if (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
        problems.push(
          `${nameOf(el)} clips its content (${el.scrollWidth}x${el.scrollHeight} in ${el.clientWidth}x${el.clientHeight})`,
        );
    }
    // Controls on top of each other.
    // A link that wraps has one box per line: compare the line boxes, not the bounding box of the whole.
    const inBar = (el: Element) => !!el.closest('header, nav.tabbar');
    const free = controls.filter((el) => !inBar(el));
    for (let i = 0; i < free.length; i++) {
      const a = free[i] as HTMLElement;
      for (let j = i + 1; j < free.length; j++) {
        const b = free[j] as HTMLElement;
        if (a.contains(b) || b.contains(a)) continue;
        let hit: [number, number] | null = null;
        for (const ra of a.getClientRects())
          for (const rb of b.getClientRects()) {
            const x = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
            const y = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
            if (x > 2 && y > 2) hit = [Math.round(x), Math.round(y)];
          }
        if (hit) problems.push(`${nameOf(a)} overlaps ${nameOf(b)} (${hit[0]}x${hit[1]}px)`);
      }
    }
    return problems;
  });
}

/**
 * Every CSS transition and animation that has an end has run to it, so that axe measures the colours a person ends up seeing. A
 * spinner or skeleton shimmer loops for ever and never finishes: it is left out, or `harness/ui.ts` `animationsDone` would hang.
 */
export const finiteAnimationsDone = (page: Page) =>
  page.evaluate(async () => {
    const ends = document
      .getAnimations()
      .filter((a) => Number.isFinite(a.effect?.getComputedTiming().endTime ?? 0));
    await Promise.all(ends.map((a) => a.finished.catch(() => undefined)));
  });
