// The arithmetic of the Feng Shui provider (SPEC §12.14, MM.7): the Kua number, the eight mansions of a Kua number, the mountain
// of a facing, the flight of a plate, the base, mountain and water plates of a property, the period of a year, and the annual
// and monthly stars with the Tai Sui and the Three Killings of a year. Pure: no clock, no random call, no library. The tables
// (the mansions, the 24 mountains with their palace and polarity, the Lo Shu palaces and their flight order, the periods and the
// year positions) are the pack's (`chart-data-feng-shui.ts`, P4); the rules of flight below are the two the status file fitted
// to 216 published charts (docs/handoffs/mm-7-status.md 3.6) and are labelled "fitted" wherever they are described.
import { ChartError } from './chart.js';
import {
  COMPASS,
  type Compass,
  FS_BRANCHES,
  type FsKillings,
  type FsMansionRow,
  type FsMansions,
  type FsMountain,
  type FsMountains,
  type FsPeriods,
  type FsStars,
} from './chart-data-feng-shui.js';

const mod = (a: number, n: number) => ((a % n) + n) % n;
/** `n` taken into 1 to 9: a multiple of 9 is 9 (the digit sum of a year taken to one digit, without adding the digits). */
export const to19 = (n: number) => mod(n - 1, 9) + 1;

const bad = (what: string) => new ChartError('CHART_DATA_INVALID', `The Feng Shui pack: ${what}.`);

// ---- the Kua number ----

/** The raw Kua number of a year: a man `11 - year`, a woman `year + 4`, each into 1 to 9 (a raw 5 is not yet replaced). */
export const kuaRaw = (year: number, gender: 'male' | 'female') =>
  gender === 'male' ? to19(11 - year) : to19(year + 4);

export interface KuaFacts {
  raw: number;
  number: number;
  converted: boolean;
  trigram: string;
  group: string;
  /** The eight mansion ids, with the compass point each stands on, in the order N, NE, E, SE, S, SW, W, NW. */
  mansions: { id: string; direction: Compass }[];
}

/** The Kua number of a year, a raw 5 replaced by the pack's row for the gender, and the row of that number. */
export function kuaOf(t: FsMansions, year: number, gender: 'male' | 'female'): KuaFacts {
  const raw = kuaRaw(year, gender);
  const number = raw === 5 ? t.five[gender] : raw;
  const row: FsMansionRow | undefined = t.rows.find((r) => r.kua === number);
  if (!row) throw bad(`no row for the Kua number ${number}`);
  const mansions = COMPASS.map((direction) => {
    const id = t.names.find((n) => row.directions[n.id] === direction)?.id;
    if (id === undefined) throw bad(`no mansion stands on ${direction}`);
    return { id, direction };
  });
  return { raw, number, converted: raw === 5, trigram: row.trigram, group: row.group, mansions };
}

// ---- the mountain of a facing ----

/**
 * The index (0 to 23, from 子) of the mountain whose span `[from, to)` holds a facing in degrees; a facing on an edge belongs to
 * the later mountain clockwise. The spans are compared as written (edges are multiples of 7.5, exact in binary), so no sum near
 * an edge can round into the wrong mountain. 360 and anything outside 0 up to but not including 360 is refused.
 */
export function mountainIndex(t: FsMountains, degrees: number): number {
  if (!Number.isFinite(degrees) || degrees < 0 || degrees >= 360)
    throw new RangeError('A facing is 0 up to but not including 360 degrees.');
  const i = t.mountains.findIndex((m) =>
    m.from < m.to ? degrees >= m.from && degrees < m.to : degrees >= m.from || degrees < m.to,
  );
  if (i < 0) throw bad('the mountain spans leave a gap');
  return i;
}

// ---- the flight of a plate ----

/** The star of every palace of a plate that has `centre` in the middle, flown along the pack's path forward (increasing) or in reverse. */
export function fly(t: FsStars, centre: number, forward: boolean): Record<string, number> {
  return Object.fromEntries(
    t.flight.map((p, k) => [p, to19(forward ? centre + k : centre - k)] as const),
  );
}

export interface PlateFacts {
  centre: number;
  direction: 'forward' | 'reverse';
  /** The star of each palace id. */
  cells: Record<string, number>;
}
export interface FlyingFacts {
  facing: FsMountain;
  sitting: FsMountain;
  base: Record<string, number>;
  mountain: PlateFacts;
  water: PlateFacts;
}

/**
 * The original Flying Star chart of a period and a facing. The base plate has the period in the centre and flies forward; the mountain
 * star is the base star of the sitting palace and the water star the base star of the facing palace, each the centre of a plate of its
 * own. A plate with the star `s` in its centre flies forward when the mountain in the palace numbered `s` (for the star 5: the palace
 * numbered like the period) that stands at the same position as the mountain in question (the sitting mountain for the mountain
 * plate, the facing mountain for the water plate) is yang, and in reverse when it is yin. Fitted to 216 published charts, not quoted
 * from a text; no replacement star is applied.
 */
export function flyingOf(
  t: { mountains: FsMountains; stars: FsStars },
  facingDegrees: number,
  period: number,
): FlyingFacts {
  const list = t.mountains.mountains;
  const i = mountainIndex(t.mountains, facingDegrees);
  const facing = list[i] as FsMountain;
  const sitting = list[(i + 12) % 24] as FsMountain;
  const base = fly(t.stars, period, true);
  const plate = (palace: string, used: FsMountain): PlateFacts => {
    const centre = base[palace];
    if (centre === undefined) throw bad(`no palace ${palace}`);
    const number = centre === 5 ? period : centre;
    const holder = t.stars.palaces.find((p) => p.number === number);
    const ref = list.find((m) => m.palace === holder?.id && m.position === used.position);
    if (!ref)
      throw bad(`no mountain at the position ${used.position} of the palace numbered ${number}`);
    const forward = ref.polarity === 'yang';
    return {
      centre,
      direction: forward ? 'forward' : 'reverse',
      cells: fly(t.stars, centre, forward),
    };
  };
  return {
    facing,
    sitting,
    base,
    mountain: plate(sitting.palace, sitting),
    water: plate(facing.palace, facing),
  };
}

// ---- periods ----

/** The period of a 立春 year: `floor((year - first_year) / years)` into the cycle of `count` periods, plus 1. */
export const periodOfYear = (t: FsPeriods, year: number) =>
  mod(Math.floor((year - t.first_year) / t.years), t.count) + 1;

// ---- the annual and monthly stars ----

/** The branch id of a 立春 year: `(year - 4) mod 12` into the twelve branches from 子. */
export const branchOfYear = (year: number) => FS_BRANCHES[mod(year - 4, 12)] as string;

/** The centre star of a 立春 year: the anchor star moved by the step for each year from the anchor year, into 1 to 9. */
export const annualStar = (t: FsStars, year: number) =>
  to19(t.annual.anchor_star + t.annual.step * (year - t.annual.anchor_year));

export interface AnnualFacts {
  centre_star: number;
  cells: Record<string, number>;
  star_5_palace: string;
  tai_sui: { branch: string; mountain: string; palace: string };
  three_killings: { id: string; branch: string; mountain: string; palace: string }[];
}

/** The annual plate of a 立春 year (flown forward), the palace of the star 5, the Tai Sui and the Three Killings. */
export function annualOf(
  t: { mountains: FsMountains; stars: FsStars; killings: FsKillings },
  year: number,
): AnnualFacts {
  const centre_star = annualStar(t.stars, year);
  const cells = fly(t.stars, centre_star, true);
  const star5 = t.stars.flight.find((p) => cells[p] === 5);
  const place = (branch: string) => {
    const mountain = t.killings.branches.find((b) => b.id === branch)?.mountain;
    const palace = t.mountains.mountains.find((m) => m.id === mountain)?.palace;
    if (mountain === undefined || palace === undefined) throw bad(`no mountain for ${branch}`);
    return { branch, mountain, palace };
  };
  const own = branchOfYear(year);
  const triad = t.killings.triads.find((x) => x.branches.includes(own));
  if (!star5 || !triad) throw bad('no palace holds the star 5 or no triad holds the branch');
  return {
    centre_star,
    cells,
    star_5_palace: star5,
    tai_sui: place(own),
    three_killings: t.killings.killings.map((k) => ({
      id: k.id,
      ...place(triad.positions[k.id] as string),
    })),
  };
}

export interface MonthFacts {
  /** 1 for the month of 寅 (it begins at 立春) to 12 for the month of 丑. */
  index: number;
  branch: string;
  centre_star: number;
  cells: Record<string, number>;
}

/** The monthly plate: the first month's star by the group of the year's branch, moved by the step for each month, flown forward. */
export function monthOf(t: FsStars, year: number, index: number): MonthFacts {
  const own = branchOfYear(year);
  const group = t.months.groups.find((g) => g.branches.includes(own));
  const branch = t.months.order[index - 1];
  if (!group || branch === undefined)
    throw bad('no first-month star for the year or no such month');
  const centre_star = to19(group.first + t.months.step * (index - 1));
  return { index, branch, centre_star, cells: fly(t, centre_star, true) };
}
