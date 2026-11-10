// Scene state in the URL FRAGMENT (`#s=1&lab=...`), never the query (plan 5.5, 7, 8): shareable and restorable, never sent to
// the server. Versioned and validated on read: a hostile, truncated or old fragment gives `undefined` (or a state with the bad
// keys dropped), never an exception.
//
// What is NOT here, on purpose: a loaded real person's birth data. `SceneState` has no field for it, `encodeScene` copies
// only the known fields, and `personLoaded` leaves out every control value, the zone and a fixed instant, because the kit
// cannot tell which of them came from the person (a lab may sit at the birth instant itself). Live is a FLAG, not an instant: a shared link opens live at the recipient's now. Manual mode writes
// the instant. The URL is never rewritten per tick (`createFragmentWriter` skips an unchanged fragment).
import { isUnit, type Unit } from './granularity.js';

export const FRAGMENT_VERSION = 1;
/** Longest fragment read or written, in characters. */
export const MAX_FRAGMENT = 1024;
export const MAX_CONTROLS = 24;
/** The instants the app computes for: 1000-01-01 to 3001-01-01 UTC (SPEC 12.4), in epoch milliseconds. */
export const MIN_INSTANT = -30_610_224_000_000;
export const MAX_INSTANT = 32_535_216_000_000;
const MAX_CONTROL_VALUE = 1e13;

export type SceneTimeState = { kind: 'live' } | { kind: 'fixed'; at: number };

export interface SceneState {
  /** Which lab or stack (an id the labs define, e.g. `western`). */
  lab: string;
  mode?: string;
  /** Absent: the lab's own default. Lessons use fixed instants and are never live. */
  time?: SceneTimeState;
  /** The scene's place clock (IANA zone); a place name or coordinates of a real person are never written. */
  zone?: string;
  unit?: Unit;
  /** The "Show 流分 and 流秒" toggle. */
  extension?: boolean;
  /** Control values by id (sandbox values only; see `personLoaded`). */
  controls?: Record<string, number>;
  layer?: string;
  lesson?: string;
  step?: number;
}

/** Bounds per control id: with a schema, an unknown id or a value outside its bounds is dropped. */
export type ControlBounds = Record<string, { min: number; max: number }>;

const ID = /^[a-z][a-z0-9_-]{0,47}$/;
const CONTROL_ID = /^[A-Za-z][A-Za-z0-9]{0,23}$/;
const ZONE = /^[A-Za-z][A-Za-z0-9_+-]*(?:\/[A-Za-z0-9_+-]+){0,2}$/;

function validZone(zone: string): boolean {
  if (zone.length > 64 || !ZONE.test(zone)) return false;
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function encodeScene(state: SceneState, opts: { personLoaded?: boolean } = {}): string {
  const p = new URLSearchParams();
  p.set('s', String(FRAGMENT_VERSION));
  const put = (k: string, v: string | undefined) => {
    if (v !== undefined) p.set(k, v);
  };
  if (ID.test(state.lab)) p.set('lab', state.lab);
  if (state.mode && ID.test(state.mode)) p.set('mode', state.mode);
  const lesson = state.lesson && ID.test(state.lesson) ? state.lesson : undefined;
  // Lessons are fixed instants, never live.
  if (state.time?.kind === 'live' && !lesson) p.set('live', '1');
  // A loaded person's scene may sit AT the birth instant (the Western lab opens there): a fixed instant is never written for one.
  else if (state.time?.kind === 'fixed' && Number.isInteger(state.time.at) && !opts.personLoaded)
    p.set('at', String(state.time.at));
  put('u', state.unit && isUnit(state.unit) ? state.unit : undefined);
  if (state.extension) p.set('x', '1');
  // A loaded real person's scene writes no control value and no zone: the kit cannot tell which of them came from the person.
  if (!opts.personLoaded && state.zone && validZone(state.zone)) p.set('zone', state.zone);
  if (!opts.personLoaded && state.controls) {
    for (const id of Object.keys(state.controls).sort().slice(0, MAX_CONTROLS)) {
      const v = state.controls[id];
      if (CONTROL_ID.test(id) && typeof v === 'number' && Number.isFinite(v))
        p.set(`c.${id}`, String(v));
    }
  }
  put('layer', state.layer && ID.test(state.layer) ? state.layer : undefined);
  put('lesson', lesson);
  if (
    lesson &&
    Number.isInteger(state.step) &&
    (state.step as number) >= 0 &&
    (state.step as number) <= 999
  )
    p.set('step', String(state.step));
  const out = `#${p.toString()}`;
  return out.length <= MAX_FRAGMENT ? out : `#s=${FRAGMENT_VERSION}`;
}

/** The scene a fragment describes; undefined when it is not ours, is the wrong version, is too long or cannot be read. */
export function decodeScene(hash: string, bounds?: ControlBounds): SceneState | undefined {
  try {
    if (typeof hash !== 'string' || hash.length > MAX_FRAGMENT) return undefined;
    const p = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    if (p.get('s') !== String(FRAGMENT_VERSION)) return undefined;
    const id = (k: string) => {
      const v = p.get(k);
      return v !== null && ID.test(v) ? v : undefined;
    };
    const lab = id('lab');
    if (!lab) return undefined;
    const state: SceneState = { lab };
    const mode = id('mode');
    if (mode) state.mode = mode;
    const lesson = id('lesson');
    if (lesson) state.lesson = lesson;
    // A live link is a flag; a lesson link carries its own instant and never opens live.
    if (p.get('live') === '1' && !lesson) state.time = { kind: 'live' };
    else {
      const at = p.get('at');
      const n = at !== null && /^-?\d{1,16}$/.test(at) ? Number(at) : Number.NaN;
      if (Number.isSafeInteger(n) && n >= MIN_INSTANT && n <= MAX_INSTANT)
        state.time = { kind: 'fixed', at: n };
    }
    const zone = p.get('zone');
    if (zone && validZone(zone)) state.zone = zone;
    const unit = p.get('u');
    if (isUnit(unit)) state.unit = unit;
    if (p.get('x') === '1') state.extension = true;
    const layer = id('layer');
    if (layer) state.layer = layer;
    if (lesson) {
      const step = p.get('step');
      if (step !== null && /^\d{1,3}$/.test(step)) state.step = Number(step);
    }
    const controls: Record<string, number> = Object.create(null);
    let count = 0;
    for (const [key, raw] of p) {
      if (!key.startsWith('c.') || count >= MAX_CONTROLS) continue;
      const name = key.slice(2);
      if (!CONTROL_ID.test(name) || name in controls) continue;
      const n = /^-?\d+(?:\.\d+)?$/.test(raw) && raw.length <= 24 ? Number(raw) : Number.NaN;
      const range = bounds ? bounds[name] : { min: -MAX_CONTROL_VALUE, max: MAX_CONTROL_VALUE };
      if (!range || !Number.isFinite(n) || n < range.min || n > range.max) continue;
      controls[name] = n;
      count++;
    }
    if (count > 0) state.controls = { ...controls };
    return state;
  } catch {
    return undefined;
  }
}

/** Freeze this moment: a live scene becomes the fixed instant `at` (the controller's value), ready to share. */
export const freezeScene = (state: SceneState, at: number): SceneState => ({
  ...state,
  time: { kind: 'fixed', at },
});

/**
 * Writes the fragment only when it changed, so a live scene that ticks leaves the URL alone. `write` is whatever the page uses to
 * replace the fragment without a navigation (the route passes SvelteKit's `replaceState`).
 */
export function createFragmentWriter(write: (hash: string) => void) {
  let last: string | undefined;
  return {
    update(state: SceneState, opts?: { personLoaded?: boolean }): boolean {
      const hash = encodeScene(state, opts);
      if (hash === last) return false;
      last = hash;
      write(hash);
      return true;
    },
  };
}
