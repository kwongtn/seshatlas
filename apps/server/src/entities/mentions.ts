// `@` mentions (SPEC §9): `@Name` or `@Alias` in a reading's text names a live entity. Matching folds
// width, case, invisible characters and whitespace the way redaction does (D5), takes the longest
// name at each `@`, and skips a name two entities share (the person picks the id in the autocomplete,
// which the client sends in `mentions`). Renaming never rewrites text: old text keeps its mention ids.

const IGNORABLE = /\p{Default_Ignorable_Code_Point}/gu;
const WORD = /[\p{L}\p{N}\p{M}_]/u;
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

/** How names compare: NFKC, invisible characters removed, whitespace squashed, lower case. */
export const foldName = (s: string): string =>
  s.replace(IGNORABLE, '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();

export interface MentionTarget {
  id: string;
  name: string;
  aliases: readonly string[];
}

/** Entity ids named by `@` in `texts`, in order of first appearance. */
export function parseMentions(
  texts: readonly string[],
  targets: readonly MentionTarget[],
): string[] {
  const owners = new Map<string, Set<string>>();
  for (const t of targets)
    for (const n of [t.name, ...t.aliases]) {
      const key = foldName(n);
      if ([...key].length < 2) continue; // as redaction: a one-letter alias would match everywhere
      const set = owners.get(key) ?? new Set<string>();
      set.add(t.id);
      owners.set(key, set);
    }
  const keys = [...owners.keys()].sort((a, b) => b.length - a.length);
  const found: string[] = [];
  for (const raw of texts) {
    const text = foldName(raw.replace(/\s+/g, ' '));
    for (let at = text.indexOf('@'); at >= 0; at = text.indexOf('@', at + 1)) {
      // `me@alex.example` is an email, not a mention; `我和@Alex` is a mention.
      const before = [...text.slice(Math.max(0, at - 2), at)].at(-1) ?? '';
      if (before && WORD.test(before) && !CJK.test(before)) continue;
      const rest = text.slice(at + 1);
      const key = keys.find((k) => {
        if (!rest.startsWith(k)) return false;
        const last = [...k].at(-1) ?? '';
        const next = rest.slice(k.length, k.length + 2);
        const nextChar = [...next][0] ?? '';
        return !nextChar || !WORD.test(nextChar) || CJK.test(last) || CJK.test(nextChar);
      });
      const ids = key ? owners.get(key) : undefined;
      if (ids?.size === 1) for (const id of ids) if (!found.includes(id)) found.push(id);
    }
  }
  return found;
}
