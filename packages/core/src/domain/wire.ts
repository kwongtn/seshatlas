// Field types that accept both their JSON form and their query-string form, so one schema serves a
// JSON body (saved filters) and a URL query. Outputs are always the JSON form.
import { z } from 'zod';

/** A boolean, or `"true"` / `"false"`. */
export function flag() {
  return z.union([z.boolean(), z.enum(['true', 'false']).transform((v) => v === 'true')]);
}

/** An integer in [min, max], or its decimal string. */
export function count(min: number, max: number) {
  return z
    .union([
      z.int(),
      z
        .string()
        .regex(/^-?\d{1,15}$/)
        .transform(Number),
    ])
    .pipe(z.int().min(min).max(max));
}

/** A list, or a single value (a query key given once). Repeated query keys decode to a list. */
export function many<T extends z.ZodType>(item: T, max = 20) {
  return z.union([z.array(item).max(max), item.transform((v) => [v])]);
}
