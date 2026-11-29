// Credits of a diagram pack (chart-plugins.md 5.1 and 5.5; docs/CHART-DIAGRAM-PACKS.md "Credits"). A pack's credits say who made the
// layout, the art and the words, under which licence, and whether the pack may leave the instance. They are data the app MUST show: at
// import, in the picker, under the picture, and as one non-removable line in the footer of every saved file (`diagramCreditLine`).
// A reading, not legal advice: the check is that the fields are well formed, not that the licence is true.
import { hasBadChar, isObj, looksLikePhone } from './expr.js';
import { CREDIT_USE, CREDIT_WHAT, type Credit, DIAGRAM_LIMITS } from './types.js';

const SPDX_ID = '(?:LicenseRef-[A-Za-z0-9.-]{1,64}|[A-Za-z0-9][A-Za-z0-9.+-]{0,63})';
/** One SPDX id, a `LicenseRef-...`, or a short expression of them joined by AND, OR or WITH. */
const LICENCE = new RegExp(`^${SPDX_ID}(?: (?:AND|OR|WITH) ${SPDX_ID}){0,4}$`);
const ASCII_LINE = /^[\x20-\x7e]{1,200}$/;
const PLAIN = /^[^\p{C}\p{Zl}\p{Zp}|]{1,120}$/u;
const HTTPS = /^https:\/\/[^\s"'<>\\]{1,280}$/;

export type CreditOptions = {
  /**
   * Characters of a text that the outlined set cannot draw (the server passes `outlineMissing` of `@seshatlas/core/chartviz/outlines`
   * for both variants). Without it an `attribution` is printable ASCII only, which the outlined set always holds.
   */
  outlineMissing?: (text: string) => string[];
};

/** The credits of a pack, or the problems found (the list is empty when there is one). */
export function readCredits(
  raw: unknown,
  has: { art: boolean },
  problem: (message: string) => void,
  options: CreditOptions = {},
): Credit[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    problem('`credits` is a list of at least one entry (what, licence, author, attribution, use)');
    return [];
  }
  if (raw.length > DIAGRAM_LIMITS.credits) {
    problem(`\`credits\` has at most ${DIAGRAM_LIMITS.credits} entries`);
    return [];
  }
  const out: Credit[] = [];
  let ok = true;
  raw.forEach((row, i) => {
    const at = `credits[${i}]`;
    const bad = (m: string) => {
      problem(`${at}: ${m}`);
      ok = false;
    };
    if (!isObj(row)) {
      bad('an entry is a table');
      return;
    }
    for (const k of Object.keys(row))
      if (!['what', 'licence', 'author', 'source', 'attribution', 'use'].includes(k))
        bad(`unknown key \`${k}\` (what, licence, author, source, attribution, use)`);
    const what = row.what;
    if (!(CREDIT_WHAT as readonly unknown[]).includes(what))
      bad(`\`what\` is one of ${CREDIT_WHAT.join(', ')}`);
    if (typeof row.licence !== 'string' || !LICENCE.test(row.licence))
      bad('`licence` is an SPDX id or expression (CC0-1.0, CC-BY-4.0 AND MIT) or LicenseRef-...');
    if (typeof row.author !== 'string' || !PLAIN.test(row.author))
      bad('`author` is one plain line of at most 120 characters');
    if (row.source !== undefined && (typeof row.source !== 'string' || !HTTPS.test(row.source)))
      bad('`source` is an https address');
    if (!(CREDIT_USE as readonly unknown[]).includes(row.use))
      bad(`\`use\` is one of ${CREDIT_USE.join(', ')}`);
    const a = row.attribution;
    if (typeof a !== 'string' || a.trim() === '' || a.length > 200) {
      bad('`attribution` is one plain line of 1 to 200 characters');
    } else if (!ASCII_LINE.test(a)) {
      const missing = options.outlineMissing?.(a);
      if (missing === undefined)
        bad('`attribution` is printable ASCII (the saved file draws it as outlined letters)');
      else if (missing.length > 0)
        bad('`attribution` has a character the outlined set cannot draw');
      else if (hasBadChar(a) || a.includes('|')) bad('`attribution` is one plain line');
    }
    if (typeof a === 'string' && (looksLikePhone(a) || /^\s*[a-z][a-z0-9+.-]*:\/\//i.test(a)))
      bad('`attribution` holds a long digit run or an address');
    if (ok && typeof a === 'string')
      out.push({
        what: what as Credit['what'],
        licence: row.licence as string,
        author: row.author as string,
        ...(typeof row.source === 'string' && { source: row.source }),
        attribution: a.trim(),
        use: row.use as Credit['use'],
      });
  });
  if (!ok) return [];
  if (!out.some((c) => c.what === 'layout'))
    problem("`credits` needs an entry for the `layout` (the template is somebody's drawing)");
  if (has.art && !out.some((c) => c.what === 'art'))
    problem('`credits` needs an entry for the `art` (the pack has art.yaml)');
  return out;
}

/**
 * The one line every saved file carries under the picture and in its description: `diagram <id>@<version> <what> <licence>
 * <attribution>; ...`. It cannot be switched off. `personal` entries say so. Plain ASCII when the attributions are.
 */
export function diagramCreditLine(
  pack: { id: string; version: string },
  credits: readonly Credit[],
): string {
  const parts = credits.map(
    (c) =>
      `${c.what} ${c.licence} ${c.attribution}${c.use === 'personal' ? ' (personal use)' : ''}`,
  );
  return `diagram ${pack.id}@${pack.version} ${parts.join('; ')}`;
}

/** Whether the pack may be copied out of the instance (the mirror skips a pack that is not shareable). */
export const diagramShareable = (credits: readonly Credit[]): boolean =>
  credits.every((c) => c.use === 'shared');
