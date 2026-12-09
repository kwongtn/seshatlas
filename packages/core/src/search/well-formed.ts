// Text as PostgreSQL stores it and as its jsonb parses it (ADR-0140 decision 6: the search fold does the same). A JSON document
// that holds U+0000 or an unpaired surrogate anywhere, in a string or in a key, makes every `doc::jsonb` cast of its row fail
// (SQLite answers); a value an outsider can send is cleaned here before it is written (ADR-0145 decision 8 names the rows that
// are already there).

const LONE_SURROGATE = /\p{Cs}/gu;

/**
 * `text` with every unpaired surrogate replaced by U+FFFD (what a UTF-8 database stores for one anyway) and U+0000 removed.
 * A valid surrogate pair and every other character stay as they are, so an honest value comes back unchanged. Idempotent.
 */
export const wellFormed = (text: string): string =>
  text.replace(LONE_SURROGATE, '�').replaceAll('\0', '');
