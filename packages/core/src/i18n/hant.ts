// Simplified -> Traditional (Taiwan) characters, for DISPLAY ONLY (ADR-0044): used when pack text that
// exists only in Simplified Chinese is shown to a reader whose language chain starts with zh-TW. Never applied
// to stored data. A deterministic table, not OpenCC (its dictionary is ~450 kB gzipped): every character of
// OpenCC's STCharacters + TWVariants, and the few phrases (皇后, 干支, 农历, ...) the shipped packs and
// renderers need. Characters outside the table, and phrases it does not list, convert one character at a
// time. Regenerate with `corepack pnpm i18n:zh-tw`; the test compares it with OpenCC on the shipped text.
import { HANT_CHARS, HANT_PHRASES } from './hant-table.generated.js';

const table = (s: string) =>
  new Map(s ? s.split('|').map((r) => r.split(' ') as [string, string]) : []);
const CHARS = table(HANT_CHARS);
const PHRASES = table(HANT_PHRASES);
const MAX_PHRASE = Math.max(0, ...[...PHRASES.keys()].map((k) => [...k].length));

export function toTraditional(text: string): string {
  const cps = [...text];
  let out = '';
  for (let i = 0; i < cps.length; ) {
    let hit = false;
    for (let n = Math.min(MAX_PHRASE, cps.length - i); n >= 2 && !hit; n--) {
      const to = PHRASES.get(cps.slice(i, i + n).join(''));
      if (to !== undefined) {
        out += to;
        i += n;
        hit = true;
      }
    }
    if (!hit) {
      out += CHARS.get(cps[i] as string) ?? cps[i];
      i++;
    }
  }
  return out;
}
