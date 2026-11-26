// Chart payloads (ADR-0046) as the server sends them: plain JSON, so each shape is checked before it is
// read. Type-only imports keep iztro and the ephemeris out of the browser bundle. Nothing here
// interprets a chart: it only picks cells out of the calculation.
import type {
  BaziPayload,
  BodyPosition,
  FengShuiPayload,
  GematriaPayload,
  HebrewPayload,
  HumanDesignPayload,
  KpPayload,
  MesoamericanPayload,
  NumerologyPayload,
  VedicPayload,
  WesternPayload,
  ZiweiPalace,
  ZiweiPayload,
  ZiweiPeriod,
  ZiweiStar,
} from '@seshatlas/core';

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function ziweiPayload(p: unknown): ZiweiPayload | null {
  if (!isObj(p) || !isObj(p.astrolabe) || !isObj(p.horoscope) || !isObj(p.options)) return null;
  return Array.isArray(p.astrolabe.palaces) && p.astrolabe.palaces.length === 12
    ? (p as unknown as ZiweiPayload)
    : null;
}

export function baziPayload(p: unknown): BaziPayload | null {
  if (!isObj(p) || !isObj(p.pillars) || !isObj(p.day_master) || !isObj(p.da_yun)) return null;
  return isObj(p.element_counts) && isObj(p.liu_nian) && Array.isArray(p.da_yun.cycles)
    ? (p as unknown as BaziPayload)
    : null;
}

/** The extra natal blocks (lots, patterns, parallels, fixed stars; SPEC §12.4) are in the payload only while their option is on. */
const WESTERN_BLOCKS = ['lots', 'patterns', 'parallels', 'fixed_stars'] as const;
const isBlock = (b: unknown) =>
  isObj(b) && (b.status === 'unavailable' ? typeof b.reason === 'string' : b.status === 'ok');

export function westernPayload(p: unknown): WesternPayload | null {
  if (!isObj(p) || !isObj(p.options) || !Array.isArray(p.transit)) return null;
  const n = p.natal;
  if (!isObj(n) || WESTERN_BLOCKS.every((k) => n[k] === undefined || isBlock(n[k])))
    return p as unknown as WesternPayload;
  // A block that is not one is left out, so the rest of the chart still shows.
  const kept = Object.fromEntries(
    Object.entries(n).filter(([k, v]) => !WESTERN_BLOCKS.some((b) => b === k) || isBlock(v)),
  );
  return { ...p, natal: kept } as unknown as WesternPayload;
}

/** The eight calendar blocks and the recorded options must be there; `labels` may be missing (a name then shows as its key). */
export function mesoamericanPayload(p: unknown): MesoamericanPayload | null {
  if (!isObj(p) || !isObj(p.long_count) || !isObj(p.tzolkin) || !isObj(p.haab)) return null;
  if (!isObj(p.calendar_round) || !isObj(p.thirteen_day_group) || !isObj(p.lord_of_night))
    return null;
  if (!isObj(p.year_bearer) || !isObj(p.aztec) || !isObj(p.aztec.group) || !isObj(p.options))
    return null;
  return typeof p.long_count.baktun === 'number' && typeof p.tzolkin.sign === 'string'
    ? (p as unknown as MesoamericanPayload)
    : null;
}

/** The `place_withheld` answer in the place of a date or an Omer day (core's `isHebrewWithheld`, kept here so the browser takes no runtime import of the sky code). */
export const isPlaceWithheld = (v: unknown): v is { reason: 'place_withheld' } =>
  isObj(v) && v.reason === 'place_withheld';

/**
 * The date, the Omer day and the angel must have the shapes the provider writes (a date or an Omer day may be the
 * `place_withheld` answer, an Omer day may be null, an angel may be null); `labels` may be missing (a name then shows as its key).
 */
export function hebrewPayload(p: unknown): HebrewPayload | null {
  if (!isObj(p) || !isObj(p.date) || !isObj(p.options) || !isObj(p.pack)) return null;
  const date = p.date;
  const dateOk = isPlaceWithheld(date)
    ? true
    : typeof date.year === 'number' &&
      typeof date.month === 'string' &&
      typeof date.day === 'number' &&
      typeof date.leap === 'boolean';
  const omerOk = p.omer === null || typeof p.omer === 'number' || isPlaceWithheld(p.omer);
  const angelOk = p.angel === null || (isObj(p.angel) && typeof p.angel.index !== 'undefined');
  return dateOk && omerOk && angelOk ? (p as unknown as HebrewPayload) : null;
}

const isCells = (xs: unknown): boolean =>
  Array.isArray(xs) &&
  xs.every(
    (x) =>
      isObj(x) &&
      typeof x.body === 'string' &&
      [x.gate, x.line, x.colour, x.tone, x.base].every((n) => typeof n === 'number'),
  );
const isStrings = (xs: unknown): boolean =>
  Array.isArray(xs) && xs.every((x) => typeof x === 'string');

/**
 * The two sets of cells, the lists and the result ids must have the shapes the provider writes, or the tab shows the failure
 * line; the angle may be null (a profile the pack's table lacks).
 */
export function humanDesignPayload(p: unknown): HumanDesignPayload | null {
  if (!isObj(p) || !isCells(p.birth) || !isCells(p.design)) return null;
  if (!isObj(p.cross) || !isObj(p.options) || !isObj(p.pack) || !isObj(p.library)) return null;
  const ok =
    typeof p.design_instant === 'string' &&
    isStrings(p.centres) &&
    isStrings(p.channels) &&
    ['type_id', 'authority_id', 'profile', 'definition_id'].every(
      (k) => typeof p[k] === 'string',
    ) &&
    (p.cross.angle_id === null || typeof p.cross.angle_id === 'string') &&
    Array.isArray(p.cross.gates) &&
    p.cross.gates.every((n) => typeof n === 'number');
  return ok ? (p as unknown as HumanDesignPayload) : null;
}

const isStr = (v: unknown) => typeof v === 'string';
const isNum = (v: unknown) => typeof v === 'number';
const each = (xs: unknown, ok: (x: Record<string, unknown>) => boolean): boolean =>
  Array.isArray(xs) && xs.every((x) => isObj(x) && ok(x));
const isUnavailable = (v: unknown) => isObj(v) && v.status === 'unavailable' && isStr(v.reason);
const isPeriods = (xs: unknown): boolean =>
  each(
    xs,
    (x) =>
      isStr(x.lord) && isStr(x.start) && isStr(x.end) && (x.sub === undefined || isPeriods(x.sub)),
  );

/**
 * The nine grahas, the Ascendant and the houses (each ok or unavailable), the dasha tree and its running chain, the panchang and the
 * recorded options must have the shapes the provider writes, or the tab shows the failure line. `labels` may be missing (a name
 * then shows as its key); a part that is unavailable may carry any reason (the tab says "not shown" for one it does not know).
 */
export function vedicPayload(p: unknown): VedicPayload | null {
  if (!isObj(p) || !isObj(p.options) || !isObj(p.pack) || !isObj(p.library)) return null;
  if (!isObj(p.dasha) || !isObj(p.panchang) || !isObj(p.lagna) || !isObj(p.houses)) return null;
  const grahas = each(
    p.grahas,
    (g) =>
      isStr(g.body) &&
      [g.longitude, g.degree, g.pada].every(isNum) &&
      [g.rashi, g.nakshatra, g.nakshatra_lord].every(isStr) &&
      typeof g.retrograde === 'boolean' &&
      (g.house === null || isNum(g.house)) &&
      (g.dignity === null || isStr(g.dignity)),
  );
  const lagna =
    isUnavailable(p.lagna) ||
    (p.lagna.status === 'ok' &&
      [p.lagna.longitude, p.lagna.degree, p.lagna.pada].every(isNum) &&
      [p.lagna.rashi, p.lagna.nakshatra, p.lagna.nakshatra_lord].every(isStr));
  const houses =
    isUnavailable(p.houses) ||
    (p.houses.status === 'ok' &&
      isStr(p.houses.system) &&
      Array.isArray(p.houses.cusps) &&
      p.houses.cusps.every(isNum));
  const d = p.dasha;
  const chain = isObj(d.running)
    ? isStr(d.running.as_of) &&
      each(d.running.chain, (c) => isNum(c.level) && [c.lord, c.start, c.end].every(isStr))
    : d.running === null;
  const dasha =
    isStr(d.system) &&
    isStr(d.birth_lord) &&
    isObj(d.year_length) &&
    isStr(d.year_length.id) &&
    isNum(d.year_length.days) &&
    isObj(d.balance) &&
    isNum(d.balance.years) &&
    isNum(d.balance.days) &&
    isNum(d.levels) &&
    isPeriods(d.periods) &&
    chain;
  const c = p.panchang;
  const panchang =
    isObj(c.tithi) &&
    isNum(c.tithi.index) &&
    isStr(c.tithi.paksha) &&
    isStr(c.tithi.name) &&
    isObj(c.nakshatra) &&
    isStr(c.nakshatra.name) &&
    isNum(c.nakshatra.pada) &&
    isObj(c.yoga) &&
    isNum(c.yoga.index) &&
    isStr(c.yoga.name) &&
    isObj(c.karana) &&
    isNum(c.karana.index) &&
    isStr(c.karana.name) &&
    (isUnavailable(c.vara) || (isObj(c.vara) && c.vara.status === 'ok' && isStr(c.vara.day))) &&
    (isUnavailable(c.day) ||
      (isObj(c.day) &&
        c.day.status === 'ok' &&
        [c.day.sunrise, c.day.sunset, c.day.next_sunrise].every(isStr) &&
        isObj(c.day.hora) &&
        isNum(c.day.hora.index) &&
        [c.day.hora.lord, c.day.hora.start, c.day.hora.end].every(isStr) &&
        isObj(c.day.choghadiya) &&
        isNum(c.day.choghadiya.slot) &&
        [c.day.choghadiya.period, c.day.choghadiya.name].every(isStr) &&
        [c.day.choghadiya.start, c.day.choghadiya.end].every(isStr) &&
        each(c.day.parts, (r) => [r.id, r.start, r.end].every(isStr))));
  if (!(grahas && lagna && houses && dasha && panchang)) return null;
  // A block (SPEC §12.13, MM.5b and MM.5d) is in the payload only while its option is on; one that is not the shape the provider writes is
  // left out, so the rest of the chart still shows, and a payload without the keys is returned as it came.
  const bad = VEDIC_BLOCKS.filter((k) => p[k] !== undefined && !VEDIC_BLOCK_OK[k](p[k]));
  return bad.length === 0
    ? (p as unknown as VedicPayload)
    : (Object.fromEntries(
        Object.entries(p).filter(([k]) => !bad.some((b) => b === k)),
      ) as unknown as VedicPayload);
}

const isNums = (xs: unknown) => Array.isArray(xs) && xs.every(isNum);
const VEDIC_BLOCKS = ['vargas', 'ashtakavarga', 'rule_held'] as const;
const VEDIC_BLOCK_OK: Record<(typeof VEDIC_BLOCKS)[number], (b: unknown) => boolean> = {
  vargas: (b) =>
    isUnavailable(b) ||
    (isObj(b) &&
      b.status === 'ok' &&
      isStr(b.set) &&
      isStr(b.rules) &&
      isObj(b.lagna) &&
      each(
        b.rows,
        (r) =>
          isNum(r.varga) &&
          (r.lagna === null || isStr(r.lagna)) &&
          isObj(r.grahas) &&
          Object.values(r.grahas).every(isStr),
      )),
  ashtakavarga: (b) =>
    isUnavailable(b) ||
    (isObj(b) &&
      b.status === 'ok' &&
      isStr(b.table) &&
      each(b.bav, (r) => isStr(r.target) && isNums(r.points)) &&
      isObj(b.lagna) &&
      isNums(b.lagna.points) &&
      isNums(b.sav)),
  rule_held: (b) =>
    isUnavailable(b) ||
    (isObj(b) &&
      b.status === 'ok' &&
      isStr(b.set) &&
      isStrings(b.searched) &&
      each(b.held, (h) => isStr(h.rule) && isStr(h.kind)) &&
      each(b.not_searched, (n) => [n.rule, n.reference, n.reason].every(isStr))),
};

/**
 * The three blocks (each ok or unavailable, any reason: the tab says "not shown" for one it does not know) and the recorded options
 * must have the shapes the provider writes, or the tab shows the failure line. `labels` may be missing (a name then shows as its key).
 */
export function fengShuiPayload(p: unknown): FengShuiPayload | null {
  if (!isObj(p) || !isObj(p.options) || !isObj(p.pack) || !isObj(p.library)) return null;
  const cells = (xs: unknown, keys: string[]) =>
    each(xs, (r) => isStr(r.palace) && keys.every((k) => isNum(r[k])));
  const place = (x: unknown) => isObj(x) && isStr(x.mountain) && isStr(x.palace);
  const plate = (x: unknown) =>
    isObj(x) && isNum(x.centre) && (x.direction === 'forward' || x.direction === 'reverse');
  const k = p.kua;
  const kua =
    isUnavailable(k) ||
    (isObj(k) &&
      k.status === 'ok' &&
      [k.year, k.raw, k.number].every(isNum) &&
      typeof k.converted === 'boolean' &&
      isStr(k.year_boundary) &&
      isStr(k.trigram) &&
      isStr(k.group) &&
      each(k.mansions, (m) => isStr(m.id) && isStr(m.direction)));
  const f = p.flying_stars;
  const flying =
    isUnavailable(f) ||
    (isObj(f) &&
      f.status === 'ok' &&
      isObj(f.facing) &&
      isNum(f.facing.degrees) &&
      place(f.facing) &&
      place(f.sitting) &&
      isObj(f.period) &&
      isNum(f.period.number) &&
      (f.period.source === 'typed' || f.period.source === 'date') &&
      plate(f.mountain_plate) &&
      plate(f.water_plate) &&
      cells(f.palaces, ['base', 'mountain', 'water']));
  const a = p.annual;
  const annual =
    isUnavailable(a) ||
    (isObj(a) &&
      a.status === 'ok' &&
      isStr(a.target) &&
      [a.year, a.centre_star].every(isNum) &&
      isStr(a.star_5_palace) &&
      cells(a.palaces, ['star']) &&
      isObj(a.tai_sui) &&
      isStr(a.tai_sui.branch) &&
      place(a.tai_sui) &&
      each(a.three_killings, (x) => isStr(x.id) && isStr(x.branch) && place(x)) &&
      (a.month === undefined ||
        (isObj(a.month) &&
          [a.month.index, a.month.centre_star].every(isNum) &&
          isStr(a.month.branch) &&
          cells(a.month.palaces, ['star']))));
  return kua && flying && annual ? (p as unknown as FengShuiPayload) : null;
}

/**
 * The numerology numbers (each ok or unavailable, any reason: the tab says "not computed" for one it does not know), the lists, the
 * recorded options (the page's cycle panel reads `cycle_master_list` from them) and the pack must have the shapes the provider writes,
 * or the tab shows the failure line. `labels` may be missing (the school then shows under its catalog name or its id).
 */
export function numerologyPayload(p: unknown): NumerologyPayload | null {
  if (!isObj(p) || !isObj(p.options) || !isObj(p.pack) || !isObj(p.library)) return null;
  const numbers = (xs: unknown) => Array.isArray(xs) && xs.every(isNum);
  const compound = (x: unknown) => isObj(x) && isNum(x.number) && isNum(x.compound);
  const one = (x: unknown) => isUnavailable(x) || compound(x);
  const list = (x: unknown) => isUnavailable(x) || numbers(x);
  const o = p.options;
  const debt = p.karmic_debt;
  const pin = p.pinnacles;
  const ok =
    [p.life_path, p.birthday, p.expression, p.soul_urge, p.personality, p.maturity].every(one) &&
    (isUnavailable(debt) || each(debt, (d) => isStr(d.from) && isNum(d.number))) &&
    list(p.karmic_lessons) &&
    list(p.challenges) &&
    (isUnavailable(pin) ||
      each(
        pin,
        (r) => compound(r) && isNum(r.first_age) && (r.last_age === null || isNum(r.last_age)),
      )) &&
    each(
      p.bridges,
      (b) =>
        Array.isArray(b.between) &&
        b.between.length === 2 &&
        b.between.every(isStr) &&
        (isNum(b.number) || isUnavailable(b)),
    ) &&
    isStr(o.school) &&
    numbers(o.master_list) &&
    numbers(o.cycle_master_list) &&
    (o.y_rule === 'consonant' || o.y_rule === 'vowel') &&
    (o.life_path_method === 'reduce-parts' || o.life_path_method === 'sum-digits') &&
    isStr(p.pack.hash);
  return ok ? (p as unknown as NumerologyPayload) : null;
}

/** The value of each cipher (a number), the school and the pack must have the shapes the provider writes; `labels` may be missing (a name then shows under its catalog name or its id). */
export function gematriaPayload(p: unknown): GematriaPayload | null {
  if (!isObj(p) || !isObj(p.values) || !isObj(p.options) || !isObj(p.pack) || !isObj(p.library))
    return null;
  return Object.values(p.values).every(isNum) && isStr(p.options.school) && isStr(p.pack.hash)
    ? (p as unknown as GematriaPayload)
    : null;
}

/** A point of the KP payload (a body or a cusp): the longitude, the degree, the two names and the four lords (the last one null while the option is off). */
const isKpPoint = (x: Record<string, unknown>) =>
  [x.longitude, x.degree].every(isNum) &&
  [x.rashi, x.nakshatra, x.sign_lord, x.star_lord, x.sub_lord].every(isStr) &&
  (x.sub_sub_lord === null || isStr(x.sub_sub_lord));

/**
 * The nine bodies, the cusps (ok or unavailable) and the recorded options must have the shapes the provider writes, or the tab shows
 * the failure line. `labels` may be missing (a name then shows as its key); cusps that are unavailable may carry any reason (the tab
 * says "not shown" for one it does not know).
 */
export function kpPayload(p: unknown): KpPayload | null {
  if (!isObj(p) || !isObj(p.options) || !isObj(p.pack) || !isObj(p.library) || !isObj(p.cusps))
    return null;
  const o = p.options;
  const options =
    [o.ayanamsa, o.node, o.house_system].every(isStr) &&
    isNum(o.ayanamsa_degrees) &&
    typeof o.sub_sub === 'boolean';
  const planets = each(p.planets, (g) => isStr(g.body) && isKpPoint(g));
  const c = p.cusps;
  const cusps =
    isUnavailable(c) ||
    (c.status === 'ok' &&
      isStr(c.system) &&
      isStr(c.used) &&
      (c.fallback === null || isStr(c.fallback)) &&
      each(c.rows, (r) => isNum(r.cusp) && isKpPoint(r)));
  return options && planets && cusps && isStr(p.pack.hash) ? (p as unknown as KpPayload) : null;
}

export const isPositions = (xs: unknown): xs is BodyPosition[] =>
  Array.isArray(xs) && xs.every((x) => isObj(x) && typeof x.body === 'string');

/** The palaces in the order of the chart: the 命宫 first, then 兄弟, 夫妻 ... (the same rows as the Markdown). */
export function palacesFromSoul(p: ZiweiPayload): ZiweiPalace[] {
  const a = p.astrolabe;
  const soul = Math.max(
    0,
    a.palaces.findIndex((x) => x.earthlyBranch === a.earthlyBranchOfSoulPalace),
  );
  return Array.from({ length: 12 }, (_, k) => a.palaces[(soul - k + 12) % 12]).filter(
    (x): x is ZiweiPalace => x !== undefined,
  );
}

/** Star lists use the payload's language: Chinese names are joined with 、, English ones with a comma. */
export function ziweiText(p: ZiweiPayload) {
  const english = p.options.language === 'en';
  const sep = english ? ', ' : '、';
  const names = (xs: readonly ZiweiStar[]) => xs.map((s) => s.name).join(sep);
  return {
    names,
    mutagens: (xs: readonly ZiweiStar[]) =>
      xs
        .filter((s) => s.mutagen)
        .map((s) => (english ? `${s.name} (${s.mutagen})` : `${s.name}化${s.mutagen}`))
        .join(sep),
    brightness: (xs: readonly ZiweiStar[]) =>
      xs
        .filter((s) => s.brightness)
        .map((s) => `${s.name}(${s.brightness})`)
        .join(sep),
    /** The four 四化 stars of a period, in the order 禄 权 科 忌. */
    periodMutagens: (period: ZiweiPeriod) => {
      const hua = {
        'zh-CN': ['禄', '权', '科', '忌'],
        'zh-TW': ['祿', '權', '科', '忌'],
        en: ['A', 'B', 'C', 'D'],
      }[p.options.language];
      return period.mutagen
        .map((star, i) => (english ? `${star} (${hua[i]})` : `${star}化${hua[i]}`))
        .join(sep);
    },
  };
}

/**
 * Grid cell (row, column; 1-4) of each natal palace by `index` (0 is the 寅 palace, then 卯 ... 丑 is 11):
 * the classic chart puts 巳 午 未 申 across the top and 寅 丑 子 亥 along the bottom.
 */
export const PALACE_CELL: readonly (readonly [number, number])[] = [
  [4, 1], // 寅
  [3, 1], // 卯
  [2, 1], // 辰
  [1, 1], // 巳
  [1, 2], // 午
  [1, 3], // 未
  [1, 4], // 申
  [2, 4], // 酉
  [3, 4], // 戌
  [4, 4], // 亥
  [4, 3], // 子
  [4, 2], // 丑
];

/**
 * The palace the arrow key leads to on the 4x4 grid (the centre 2x2 holds the summary): the next
 * palace in that direction, or the same one at the edge.
 */
export function neighbour(index: number, dr: number, dc: number): number {
  const at = PALACE_CELL[index];
  if (!at) return index;
  let [r, c] = at;
  for (;;) {
    r += dr;
    c += dc;
    if (r < 1 || r > 4 || c < 1 || c > 4) return index;
    const found = PALACE_CELL.findIndex((cell) => cell[0] === r && cell[1] === c);
    if (found >= 0) return found;
  }
}
