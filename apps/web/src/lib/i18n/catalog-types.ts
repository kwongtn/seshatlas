/** A translation of an English area catalog: every key, nothing else (checked by `satisfies`). */
export type Catalog<T> = { [K in keyof T]: string };
