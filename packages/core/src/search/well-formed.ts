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

/** A JSON container: an array or a plain object. */
type Container = unknown[] | Record<string, unknown>;
const isContainer = (value: unknown): value is Container =>
  typeof value === 'object' && value !== null;
const NO_KEYS: readonly string[] = [];

/**
 * `value` with `wellFormed` applied to every string and every object KEY at any depth: the input rule of ADR-0156 for a body, a
 * file or any other tree of arrays, plain objects and strings (what `JSON.parse` gives; no cycles). The containers are changed IN
 * PLACE and the same root is returned (a string root comes back as its cleaned copy), so call it on a value nobody else holds.
 * An honest value stays as it is: a valid surrogate pair, the key order, every other character. Two keys that become one: the
 * later wins, as with a repeated key in JSON. `keep` names own properties of the ROOT object whose values are left exactly as
 * they are (a passphrase is hashed and never stored: altering it would lock a person out, ADR-0156); their names are still cleaned.
 * Root only, by design: a credential nested deeper would be cleaned, which is why the drift test of the credential table
 * (`apps/server/src/http/clean-input.test.ts`) fails on a name that looks like a secret below the top level of any body.
 * Iterative, so a body nested a million levels deep cannot overflow the stack.
 */
export function wellFormedDeep<T>(value: T, keep: readonly string[] = NO_KEYS): T {
  if (typeof value === 'string') return wellFormed(value) as T;
  const todo: [Container, readonly string[]][] = isContainer(value) ? [[value, keep]] : [];
  for (let at = todo.pop(); at; at = todo.pop()) {
    const [node, kept] = at;
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const item: unknown = node[i];
        if (typeof item === 'string') node[i] = wellFormed(item);
        else if (isContainer(item)) todo.push([item, NO_KEYS]);
      }
      continue;
    }
    const keys = Object.keys(node);
    if (keys.some((k) => wellFormed(k) !== k)) {
      // rebuilt in the same order; defineProperty, not assignment, so that an own `__proto__` key stays a plain property
      const entries = keys.map((k) => [wellFormed(k), node[k]] as const);
      for (const k of keys) delete node[k];
      for (const [k, v] of entries)
        Object.defineProperty(node, k, {
          value: v,
          writable: true,
          enumerable: true,
          configurable: true,
        });
    }
    for (const k of Object.keys(node)) {
      if (kept.includes(k)) continue;
      const item = node[k];
      if (typeof item === 'string') node[k] = wellFormed(item);
      else if (isContainer(item)) todo.push([item, NO_KEYS]);
    }
  }
  return value;
}
