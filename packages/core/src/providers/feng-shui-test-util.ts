// Test helper (not exported by the package): the built-in `feng-shui-default` pack as the loader reads it, a birth, and the
// drawing of a plate as the status file writes it (`SE S SW / E C W / NE N NW`, South at the top).
import type { EntityBirth } from '../domain/entity.js';
import type { FsStars } from './chart-data-feng-shui.js';
import { BUILTIN, loadChartPack } from './chart-data-test-util.js';
import { fengShuiData } from './feng-shui.js';
import type { ProviderInput, ProviderOptions } from './types.js';

export type FengShuiPack = Awaited<ReturnType<typeof loadChartPack>>;
export const loadFengShuiPack = () => loadChartPack(BUILTIN('feng-shui-default'));
export const tablesOf = (pack: FengShuiPack) => {
  const d = fengShuiData(pack.data);
  const pick = <T>(t: Record<string, T>) => t.default as T;
  return {
    data: d,
    mansions: pick(d.mansions),
    mountains: pick(d.mountains),
    stars: pick(d.stars),
    periods: pick(d.periods),
    killings: pick(d.killings),
  };
};

export const birthAt = (
  datetime: string,
  time_known: EntityBirth['time_known'] = 'exact',
  tz = 'Asia/Shanghai',
): EntityBirth => ({ datetime, tz, time_known });

/** A person: a birth and a gender. */
export const personInput = (
  birth: EntityBirth | null,
  gender: ProviderInput['gender'] = 'male',
  over: Partial<ProviderInput> = {},
): ProviderInput => ({
  occurred_at: '2026-11-26T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  entity_type: 'person',
  birth,
  gender,
  ...over,
});

/** A property: facing and period as typed, and the date it began as the birth. */
export const propertyInput = (
  property: NonNullable<ProviderInput['property']> | null,
  birth: EntityBirth | null = null,
  over: Partial<ProviderInput> = {},
): ProviderInput => ({
  occurred_at: '2026-11-26T12:00:00+08:00',
  tz: 'Asia/Shanghai',
  entity_type: 'property',
  birth,
  gender: null,
  property,
  ...over,
});

export const optionsOf = (pack: FengShuiPack, extra: ProviderOptions = {}): ProviderOptions => ({
  chart_data: pack.data,
  chart_pack: pack.ref,
  ...extra,
});

/** A plate as the status file draws it: three rows of the grid order, the cells joined with a space and the rows with ` / `. */
export const grid3 = (stars: Pick<FsStars, 'grid'>, cells: Record<string, number>) =>
  [0, 3, 6]
    .map((r) =>
      stars.grid
        .slice(r, r + 3)
        .map((p) => cells[p])
        .join(' '),
    )
    .join(' / ');
/** The same from a payload's rows (`palace` and the number under `key`). */
export const gridRows = <K extends string>(
  rows: ({ palace: string } & Record<K, number>)[],
  key: K,
) =>
  [0, 3, 6]
    .map((r) =>
      rows
        .slice(r, r + 3)
        .map((x) => x[key])
        .join(' '),
    )
    .join(' / ');
