// Applies a school's 辅星/杂曜 placement rules to an iztro astrolabe (ADR-0052). The rules REPLACE iztro's
// placement for exactly the stars they list; a star the chart lacks is added; everything else is left as iztro
// computed it. The brightness and 四化 tables are not applied here: they go to iztro itself as `config`.
import { BRANCHES, ganzhiIndex } from './chart-data.js';
import {
  AUXILIARY_STARS,
  MINOR_STARS,
  type PlacementRule,
  type RuleSet,
  type Source,
} from './chart-data-ziwei.js';
import type { ChartLanguage } from './types.js';
import type { ZiweiAstrolabe, ZiweiStar } from './ziwei.js';

/** One star the pack placed somewhere other than iztro did (`from` null: the chart had no such star). */
export interface PlacementChange {
  star: string;
  from: string | null;
  to: string;
}

/** What the rules read: the birth's numbers, all counted from zero (see `SOURCES`). */
export interface PlacementInput {
  month: number;
  day_count: number;
  hour: number;
  /** Year pillar by `year_divide`, and by `horoscope_divide`. */
  year: { stem: number; branch: number };
  flow_year: { stem: number; branch: number };
  /** Palace indexes (0 is 寅) of 命宫 and 身宫. */
  soul: number;
  body: number;
  /** The year stem's name, for the 四化 of a placed star. */
  year_stem: string;
}

/** The library's own tables, in zh-CN, for a star the pack moved to a palace the library did not put it in. */
export interface LibraryTables {
  brightness(star: string, palace: number): string;
  mutagen(star: string, stem: string): string;
}

export interface PlacementTables {
  /** Brightness row (子 first) of a star in the school's table, if it has one. */
  brightness(star: string): readonly (string | null)[] | undefined;
  /** 四化 stars (禄 权 科 忌) of a stem in the school's table, if it has one. */
  mutagens(stem: string): readonly string[] | undefined;
}

const BRIGHT: Record<ChartLanguage, Record<string, string>> = {
  'zh-CN': { 庙: '庙', 旺: '旺', 得: '得', 利: '利', 平: '平', 不: '不', 陷: '陷' },
  'zh-TW': { 庙: '廟', 旺: '旺', 得: '得', 利: '利', 平: '平', 不: '不', 陷: '陷' },
  en: { 庙: '[+3]', 旺: '[+2]', 得: '[+1]', 利: '[0]', 平: '[-1]', 不: '[-2]', 陷: '[-3]' },
};
const HUA = ['禄', '权', '科', '忌'] as const;
const HUA_LABEL: Record<ChartLanguage, readonly string[]> = {
  'zh-CN': ['禄', '权', '科', '忌'],
  'zh-TW': ['祿', '權', '科', '忌'],
  en: ['A', 'B', 'C', 'D'],
};
const KINDS = ['majorStars', 'minorStars', 'adjectiveStars'] as const;
type Kind = (typeof KINDS)[number];

const mod12 = (n: number) => ((n % 12) + 12) % 12;
const branchOf = (palace: number) => BRANCHES[(palace + 2) % 12] ?? '';
const rank = (kind: Kind, zh: string) => {
  const i = (kind === 'minorStars' ? AUXILIARY_STARS : MINOR_STARS).indexOf(zh);
  return i < 0 ? 999 : i;
};

function value(src: Source, y: PlacementInput['year'], input: PlacementInput): number {
  switch (src) {
    case 'lunar_month':
      return input.month;
    case 'day_count':
      return input.day_count;
    case 'hour':
      return input.hour;
    case 'year_stem':
      return y.stem;
    case 'year_branch':
      return y.branch;
    case 'year_ganzhi':
      return ganzhiIndex(`${'甲乙丙丁戊己庚辛壬癸'[y.stem]}${BRANCHES[y.branch]}`);
  }
}

/** The palace a rule puts its star in, or null when it starts from a star nobody placed. */
function target(
  r: PlacementRule,
  input: PlacementInput,
  placed: ReadonlyMap<string, number>,
): number | null {
  const y = r.year_of === 'horoscope_divide' ? input.flow_year : input.year;
  let base: number;
  switch (r.start.kind) {
    case 'branch':
      base = r.start.palace;
      break;
    case 'table':
      base = r.start.palaces[value(r.start.from, y, input)] ?? -1;
      break;
    case 'star': {
      const p = placed.get(r.start.star);
      if (p === undefined) return null;
      base = p;
      break;
    }
    case 'soul':
      base = input.soul;
      break;
    case 'body':
      base = input.body;
      break;
  }
  if (base < 0) return null;
  return mod12(base + r.direction * (r.step ? value(r.step, y, input) : 0) + r.shift);
}

/**
 * Applies the rules of `sets` (auxiliary first, then minor) to `chart` in place and returns what moved.
 * `nameOf` maps a zh-CN star name to the payload language's name (identity for zh-CN); `zhOf` maps back.
 */
export function applyPlacement(
  chart: ZiweiAstrolabe,
  sets: readonly { set: RuleSet; role: 'auxiliary' | 'minor' }[],
  input: PlacementInput,
  tables: PlacementTables,
  lib: LibraryTables,
  lang: ChartLanguage,
  nameOf: (zh: string) => string,
  zhOf: (local: string) => string,
): PlacementChange[] {
  const rules = sets.flatMap(({ set, role }) => set.rules.map((r) => ({ r, role })));
  if (rules.length === 0) return [];
  // Where each star is now.
  const at = new Map<string, { palace: number; kind: Kind; star: ZiweiStar }>();
  chart.palaces.forEach((p, palace) => {
    for (const kind of KINDS)
      for (const star of p[kind]) at.set(zhOf(star.name), { palace, kind, star });
  });
  const placed = new Map([...at].map(([zh, v]) => [zh, v.palace]));
  // Resolve in dependency order: a rule waits for the rule of the star it starts from.
  const goal = new Map<string, number>();
  const owners = new Set(rules.map(({ r }) => r.star));
  let pending = rules;
  while (pending.length) {
    const ready = pending.filter(
      ({ r }) => r.start.kind !== 'star' || !owners.has(r.start.star) || goal.has(r.start.star),
    );
    const batch = ready.length ? ready : pending; // a circle across the two files: use the chart's own place
    for (const { r } of batch) {
      const to = target(r, input, placed);
      if (to !== null) {
        goal.set(r.star, to);
        placed.set(r.star, to);
      }
    }
    pending = pending.filter((x) => !batch.includes(x));
  }

  const changes: PlacementChange[] = [];
  for (const { r, role } of rules) {
    const to = goal.get(r.star);
    if (to === undefined) continue;
    const old = at.get(r.star);
    if (old?.palace === to) continue;
    const kind: Kind = old?.kind ?? (role === 'auxiliary' ? 'minorStars' : 'adjectiveStars');
    if (old) {
      const list = chart.palaces[old.palace]?.[old.kind];
      list?.splice(list.indexOf(old.star), 1);
    }
    const star: ZiweiStar = old?.star ?? {
      name: nameOf(r.star),
      type: r.type ?? (kind === 'minorStars' ? 'soft' : 'adjective'),
      scope: 'origin',
    };
    const row = tables.brightness(r.star);
    const label = row ? (row[(to + 2) % 12] ?? '') : lib.brightness(r.star, to);
    if (kind !== 'adjectiveStars' || label) star.brightness = BRIGHT[lang][label] ?? '';
    const hua = tables.mutagens(input.year_stem)?.indexOf(r.star);
    const mark = hua === undefined ? lib.mutagen(r.star, input.year_stem) : (HUA[hua] ?? '');
    const markAt = HUA.indexOf(mark as (typeof HUA)[number]);
    if (markAt >= 0) star.mutagen = HUA_LABEL[lang][markAt] ?? '';
    else if (star.mutagen !== undefined) star.mutagen = '';
    const dest = chart.palaces[to]?.[kind];
    if (!dest) continue;
    const next = dest.findIndex((s) => rank(kind, zhOf(s.name)) > rank(kind, r.star));
    dest.splice(next < 0 ? dest.length : next, 0, star);
    changes.push({ star: r.star, from: old ? branchOf(old.palace) : null, to: branchOf(to) });
  }
  return changes;
}
