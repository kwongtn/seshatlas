// The state of the Western lab (M8.5 L5, ADR-0095): the controls, the scene clock, the windows, the frame that is drawn and the
// readout beside it. One state, one requestAnimationFrame loop that runs only while something changes (plan 6.4). The scene time is an
// INSTANT; the person edits the PLACE's civil clock, so the date and the time of day are derived from it with the zone, and a zone
// change keeps the clock reading and moves the instant. Live ticks make no server call (plan 6.5): they read the window in memory,
// and the next window is asked for when the cursor passes 75% of the one held. The exact single-instant request fires on settle.
import {
  DEFAULT_WESTERN_DATA,
  HOUSE_SYSTEMS,
  type HouseSystem,
  julianDay,
  type ProviderOptions,
  type WesternPayload,
} from '@seshatlas/core';
import { ghostDisplacements } from '@seshatlas/core/chartviz';
import { Announcer } from '../announcer.svelte.js';
import { parseIsoDate } from '../axis-format.js';
import { type Clock, viewerZone } from '../clock.js';
import { createFrameLoop, type FrameHost, type FrameLoop } from '../frame-loop.js';
import { type Motion, motion as sharedMotion } from '../motion.svelte.js';
import {
  DATE_MAX,
  DATE_MIN,
  LAT_MAX,
  LAT_MIN,
  LON_MAX,
  LON_MIN,
  NOON_MINUTES,
  OFFSET_MAX_H,
  OFFSET_MIN_H,
  SAMPLE_PLACE,
} from '../sandbox.js';
import {
  type ControlBounds,
  createFragmentWriter,
  decodeScene,
  type SceneState,
} from '../scene-fragment.js';
import { SceneTime } from '../scene-time.svelte.js';
import { createSettle, type Settle } from '../settle.js';
import type { WesternBirth } from '../shell/person.js';
import { makeTween, type Tween } from '../tween.js';
import type { Visibility } from '../visibility.js';
import { arc, type Dms, dms, type SignedArc, signedArc } from './format.js';
import {
  buildReadout,
  type Changes,
  cellTexts,
  changedCells,
  changesBetween,
  type Readout,
  ramc,
} from './readout.js';
import {
  assemble,
  backendName,
  type Frame,
  SIDEREAL_DEG_PER_DAY,
  SkyReader,
  type WindowSky,
} from './sky.js';
import type { FetchError, WindowFetcher } from './window-client.js';
import { type Kind, SkyWindows } from './windows.js';
import { type ClockIssue, civilOf, instantOf, isoUtc, offsetAt, type ZoneRule } from './zone.js';

/** The control a person is moving: it decides which window is wanted. */
export type Axis = 'date' | 'time' | 'zone' | 'offset' | 'lat' | 'lon' | 'system' | 'known';

export const WINDOW_HOURS = 36;
const HOUR_MS = 3_600_000;
/** How far before the cursor a window starts, by the direction of travel: forward, backward, or not known yet. */
const BIAS_H = { forward: 6, backward: 30, still: 18 } as const;
/** Latitudes a latitude-axis window serves; beyond them the lab asks the exact route for each value. */
const LAT_AXIS = 60;
/** Date-axis windows are half a year: far from the cap of 6,000 Swiss calls, even with the extra bodies. */
const DATE_SPAN_DAYS = 180;
/** How many days before the cursor a date window starts, by the direction of travel (the 75% rule then leaves about 100 days of room). */
const DATE_BIAS_DAYS = { forward: 30, backward: 150, still: 90 } as const;
/** The sky is computed from 1000-01-01 to 3001-01-01 (SPEC 12.4); a window that would cross either end is slid back inside. */
const SKY_FROM_MS = Date.UTC(1000, 0, 1);
const SKY_TO_MS = Date.UTC(3001, 0, 1) - 86_400_000;
const inside = (start: number, spanMs: number) =>
  Math.max(SKY_FROM_MS, Math.min(start, SKY_TO_MS - spanMs));
const READOUT_GAP_MS = 100;
const EXACT_GAP_MS = 120;
const TWEEN_MS = 250;
/** A jump below this (ms) is a step, not a sweep worth easing. */
const TWEEN_MIN_MS = 120_000;
/** More changed-cell highlights than this per second are suppressed (plan 7: nothing flashes). */
const HIGHLIGHTS_PER_SECOND = 2;
export const HIGHLIGHT_MS = 900;

export const BOUNDS: ControlBounds = {
  lat: { min: LAT_MIN, max: LAT_MAX },
  lon: { min: LON_MIN, max: LON_MAX },
  hs: { min: 0, max: HOUSE_SYSTEMS.length - 1 },
  off: { min: OFFSET_MIN_H * 4, max: OFFSET_MAX_H * 4 },
  ghost: { min: 0, max: 1 },
  known: { min: 0, max: 1 },
};

/** The person's own western chart settings that the windows do not carry (the server resolves the rest). */
export interface ChartSettings {
  house_system?: HouseSystem | undefined;
  orb_preset?: string | null | undefined;
  minor_aspects?: boolean | undefined;
  orbs?: Record<string, number> | undefined;
}

export interface LabDeps {
  clock: Clock;
  fetch: WindowFetcher;
  visibility?: Visibility;
  frameHost?: FrameHost;
  motion?: Motion;
  /** The viewer's IANA zone (the kit reads it once); undefined when the platform does not say. */
  viewerZone?: string | undefined;
  /** The fragment as the page opened (`location.hash`). */
  hash?: string;
  /** Writes the fragment without a navigation (SvelteKit's `replaceState`). */
  writeFragment?: (hash: string) => void;
  chartSettings?: () => ChartSettings | undefined;
  /**
   * A loaded person's birth (the shell reads it into memory; plan 8). The scene opens manual at the birth instant with the person's
   * zone and place; a date alone is read at noon with no place (plan 5.3); no place means planets only. Such a lab writes no control,
   * no zone and no instant into the URL.
   */
  birth?: WesternBirth | undefined;
}

export interface Committed {
  frame: Frame;
  ms: number;
  /** The numbers are the server's own (the exact request), not read between nodes. */
  exact: boolean;
}

/** One line of the text twin of the ghost. */
export interface Moved {
  body: string;
  presence: 'both' | 'reference_only' | 'live_only';
  /** Signed; from the unrounded longitudes when both are known (then to the second), else from the two payloads (0.01 degrees). */
  arc: SignedArc | undefined;
  exactSeconds: boolean;
}

/** Everything the page shows beside the wheel; replaced as a whole, at most ten times a second while a control is held. */
export interface View {
  payload: WesternPayload;
  readout: Readout;
  moved: Moved[];
  polar: { asked: HouseSystem; used: HouseSystem } | undefined;
  unavailable: { id: string; reason: string }[];
  houseBreak: boolean;
  breaks: string[];
  /** Local sidereal time as an angle (the RAMC), when the chart has a place. */
  ramc: number | undefined;
  /** With only the date known: where the Moon is at the start and at the end of the civil day (a range, mechanically). */
  moonBand: { from: Dms; to: Dms; span: number } | undefined;
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class WesternLab {
  readonly scene: SceneTime;
  readonly announcer: Announcer;
  readonly windows: SkyWindows;
  readonly motion: Motion;
  readonly viewer: string | undefined;

  // ---- the controls
  lat = $state<number>(SAMPLE_PLACE.lat);
  lon = $state<number>(SAMPLE_PLACE.lon);
  zoneId = $state<string>(SAMPLE_PLACE.zone);
  whatIf = $state(false);
  /** The what-if offset in hours, in quarters. A teaching tool, not a place. */
  offsetH = $state(0);
  system = $state<HouseSystem>('placidus');
  /** False: only the date is known; the chart is read at noon with no place, so it has planets and no houses. */
  timeKnown = $state(true);
  /** False: a loaded person has no birth place with coordinates; the time is read as it is, and the chart has planets and no houses. */
  placeKnown = $state(true);
  ghostOn = $state(true);

  // ---- what is shown
  /** The frame the wheel draws: the target of the controls, or a step of its easing. */
  wheel = $state.raw<Frame | undefined>();
  view = $state.raw<View | undefined>();
  committed = $state.raw<Committed | undefined>();
  changes = $state.raw<Changes | undefined>();
  /** Cells that changed at the last settle, until the highlight fades. */
  changed = $state.raw<ReadonlySet<string>>(new Set());
  /** A control is held: the wheel is the bare, `aria-hidden` picture. */
  held = $state(false);
  tweening = $state(false);
  /** The readout shows the numbers of the exact request (otherwise interpolated ones). */
  isExact = $state(false);
  /**
   * The browser's tz data and the server's give another UTC offset for the place's zone at the instant on screen (both in seconds), read
   * from the server's exact answer. The instant was worked out with the browser's data; the sky is the server's for that instant.
   */
  zoneClash = $state.raw<{ browser: number; server: number } | undefined>();
  /** Waiting for a window that covers the instant: the chart shown is the last one that could be drawn. */
  loading = $state(false);
  error = $state.raw<FetchError | undefined>();
  /** A refusal from the chart code itself (a date outside 1000 to 3000 ...), by its name. */
  failure = $state<string | undefined>();
  clockIssue = $state<ClockIssue>();
  /** The date was moved to the nearest allowed day (a link or a value outside the years 1000 to 3000). */
  clamped = $state(false);
  optionsInUse = $state.raw<
    | {
        house_system: string;
        zodiac: string;
        ayanamsa: string | null;
        node: string;
        lilith: string;
        extra_bodies: string[];
        pack: string | null;
        dropped: string[];
        backend: string;
        data: string;
      }
    | undefined
  >();

  // ---- derived
  readonly rule: ZoneRule = $derived(
    this.whatIf
      ? { kind: 'fixed', seconds: Math.round(this.offsetH * 4) * 900 }
      : { kind: 'iana', id: this.zoneId },
  );
  readonly civil = $derived.by(() => civilOf(this.rule, this.scene.value));
  /** The instant the chart is read at: the scene time, or noon of its civil day when only the date is known. */
  readonly instant: number = $derived.by(() =>
    this.timeKnown ? this.scene.value : instantOf(this.rule, this.civil.day, NOON_MINUTES).ms,
  );
  readonly moving = $derived(this.held || this.tweening);

  // ---- machinery
  #deps: LabDeps;
  #clock: Clock;
  #settle: Settle<Axis>;
  #loop: FrameLoop;
  #writer: ReturnType<typeof createFragmentWriter>;
  #base: ProviderOptions = {};
  #frame: Frame | undefined;
  #lastAxis: Axis | undefined;
  #lastJd: number | undefined;
  #dir: 'forward' | 'backward' | 'still' = 'still';
  #lastReadout = Number.NEGATIVE_INFINITY;
  #lastExactSent = Number.NEGATIVE_INFINITY;
  #lastChange = Number.NEGATIVE_INFINITY;
  #prevInstant = 0;
  #wantJump = false;
  #dirty = false;
  #announceNext = false;
  #wantExact = false;
  #baseline: Readout | undefined;
  #baselineCells: ReadonlyMap<string, string> = new Map();
  #highlights: number[] = [];
  #cancelFade: (() => void) | undefined;
  #tween: { tween: Tween; elapsed: number; to: number } | undefined;
  #destroyed = false;
  #mode: 'live' | 'manual' | 'paused' = 'live';

  /** Set by the page: the sentence of a settle, from the catalog's templates (empty: nothing to say). */
  say: ((c: Changes) => string) | undefined;

  constructor(deps: LabDeps) {
    this.#deps = deps;
    this.#clock = deps.clock;
    this.motion = deps.motion ?? sharedMotion;
    // An empty string says "no zone" (a test); undefined asks the platform once.
    this.viewer = deps.viewerZone === undefined ? viewerZone() : deps.viewerZone || undefined;
    this.announcer = new Announcer(deps.clock);
    const fragment = deps.hash ? decodeScene(deps.hash, BOUNDS) : undefined;
    const mine = fragment?.lab === 'western' ? fragment : undefined;
    const person = deps.chartSettings?.();
    if (person?.house_system) this.system = person.house_system;
    if (mine && !deps.birth) this.#restore(mine);
    const born = deps.birth ? this.#adoptBirth(deps.birth) : undefined;
    this.scene = new SceneTime({
      clock: deps.clock,
      layers: { timeOfDay: this.timeKnown },
      ...(deps.visibility ? { visibility: deps.visibility } : {}),
      ...(born !== undefined
        ? { mode: 'manual' as const, value: born }
        : mine?.time?.kind === 'fixed' && !deps.birth
          ? { mode: 'manual' as const, value: mine.time.at }
          : {}),
      onTick: () => {
        this.#dirty = true;
        this.#loop?.wake();
      },
    });
    this.#mode = this.scene.mode;
    this.#dir = this.scene.mode === 'live' ? 'forward' : 'still';
    // A link that opens on a fixed instant shows the server's own numbers, not an interpolation of them.
    this.#wantExact = this.scene.mode !== 'live';
    this.#clampDate();
    this.windows = new SkyWindows(deps.fetch, deps.clock, () => {
      this.#adoptOptions();
      this.error = this.windows.error;
      this.#loop?.wake();
    });
    this.#settle = createSettle<Axis>(deps.clock, () => this.#settled());
    this.#loop = createFrameLoop((dt) => this.#step(dt), deps.frameHost, deps.visibility);
    this.#writer = createFragmentWriter((h) => {
      try {
        deps.writeFragment?.(h);
      } catch {
        // The browser may refuse a replacement (a rate limit); the URL then keeps its last value.
      }
    });
  }

  /** Start drawing. */
  start(): void {
    this.#dirty = true;
    this.#loop.wake();
  }

  destroy(): void {
    this.#destroyed = true;
    this.#loop.destroy();
    this.#settle.cancel();
    this.#cancelFade?.();
    this.windows.destroy();
    this.scene.destroy();
  }

  // ---- what the person can do

  /** The person took hold of a control (by any means): manual at the value it has, and the settle clock starts. */
  grab(axis: Axis): void {
    this.scene.grab();
    this.#touch(axis);
  }

  #touch(axis: Axis): void {
    const now = this.#clock.now();
    const jump = now - this.#lastChange > 400;
    this.#lastChange = now;
    this.#lastAxis = axis;
    this.held = true;
    this.#settle.change(axis);
    this.#dirty = true;
    this.#wantJump =
      jump && (axis === 'date' || axis === 'time' || axis === 'zone' || axis === 'offset');
    this.#loop.wake();
  }

  /** The civil day (days from 1970-01-01) and the minute of the day that the controls show. */
  get day(): number {
    return this.civil.day;
  }
  get minutes(): number {
    return this.civil.minutes;
  }

  setDay(day: number): void {
    const d = Math.min(DATE_MAX, Math.max(DATE_MIN, day));
    this.clamped = d !== day;
    this.#move('date', d, this.civil.minutes);
  }

  setMinutes(minutes: number): void {
    this.#move('time', this.civil.day, minutes);
  }

  #move(axis: Axis, day: number, minutes: number, rule: ZoneRule = this.rule): void {
    this.#prevInstant = this.scene.value;
    const { ms, issue } = instantOf(rule, day, minutes);
    this.clockIssue = issue;
    this.scene.set(ms);
    this.#touch(axis);
  }

  /** A new zone keeps the clock reading and moves the instant (plan 5.5). */
  setZone(id: string): void {
    if (id === this.zoneId) return;
    const { day, minutes } = this.civil;
    this.zoneId = id;
    this.#move('zone', day, minutes, { kind: 'iana', id });
  }

  /** The what-if switch: the instant stays; only the offset slider moves it afterwards. */
  setWhatIf(on: boolean): void {
    if (on === this.whatIf) return;
    this.scene.grab();
    if (on) this.offsetH = Math.round(offsetAt(this.rule, this.scene.value) / 900) / 4;
    this.whatIf = on;
    this.#touch('offset');
  }

  /** The what-if offset moves the instant for the same clock reading. */
  setOffsetH(h: number): void {
    const { day, minutes } = this.civil;
    this.offsetH = h;
    this.#move('offset', day, minutes, { kind: 'fixed', seconds: Math.round(h * 4) * 900 });
  }

  setLat(v: number): void {
    this.lat = Math.min(LAT_MAX, Math.max(LAT_MIN, v));
    this.#touch('lat');
  }
  setLon(v: number): void {
    this.lon = Math.min(LON_MAX, Math.max(LON_MIN, v));
    this.#touch('lon');
  }
  setSystem(s: HouseSystem): void {
    this.scene.grab();
    this.system = s;
    this.#touch('system');
  }
  setTimeKnown(on: boolean): void {
    this.scene.grab();
    this.timeKnown = on;
    this.scene.configure({ timeOfDay: on });
    this.#touch('known');
  }
  setGhost(on: boolean): void {
    this.ghostOn = on;
    this.#writeFragment();
  }

  /**
   * The scene clock changed its mode (the page watches it; Pause, Follow now and Freeze belong to the kit's `LiveControls`, which talks
   * to the scene directly). Leaving live asks for the exact numbers of the instant it stopped on; returning to live reads forward.
   */
  modeChanged(mode: 'live' | 'manual' | 'paused'): void {
    if (mode === this.#mode) return;
    const was = this.#mode;
    this.#mode = mode;
    if (mode === 'live') this.#dir = 'forward';
    else if (was === 'live') this.#wantExact = true;
    this.#dirty = true;
    if (this.#frame) this.#writeFragment();
    this.#loop.wake();
  }

  /** Make the chart on screen the committed one: the ghost stays where this chart is. */
  commit(): void {
    const f = this.#frame;
    if (f?.payload.natal?.status !== 'ok') return;
    this.committed = { frame: f, ms: this.instant, exact: this.isExact };
    this.#loop.wake();
  }

  /** Ask again after a failure (the "Try again" button). */
  retry(): void {
    this.windows.retryNow();
    // A scene that is not live has a stop whose exact numbers never came: ask for them again.
    if (this.scene.mode !== 'live' && !this.isExact) this.#wantExact = true;
    this.#loop.wake();
  }

  /** "Read the current state": the summary of the last settle, on demand. */
  summary(): string | undefined {
    return this.changes && this.say ? this.say(this.changes) || undefined : undefined;
  }

  // ---- the fragment

  /** A loaded person's birth: the zone, the place and what is known, and the instant the scene opens at (undefined: the date cannot be read). */
  #adoptBirth(b: WesternBirth): number | undefined {
    const day = parseIsoDate(b.date);
    if (day === undefined) return undefined;
    this.zoneId = b.zone;
    this.timeKnown = b.minutes !== null;
    this.placeKnown = b.place !== null;
    if (b.place) {
      this.lat = Math.min(LAT_MAX, Math.max(LAT_MIN, b.place.lat));
      this.lon = Math.min(LON_MAX, Math.max(LON_MIN, b.place.lon));
    }
    return instantOf({ kind: 'iana', id: b.zone }, day, b.minutes ?? NOON_MINUTES).ms;
  }

  #restore(s: SceneState): void {
    const c = s.controls ?? {};
    if (s.zone) this.zoneId = s.zone;
    if (c.lat !== undefined) this.lat = c.lat;
    if (c.lon !== undefined) this.lon = c.lon;
    if (c.hs !== undefined) this.system = HOUSE_SYSTEMS[Math.round(c.hs)] ?? this.system;
    if (c.off !== undefined) {
      this.whatIf = true;
      this.offsetH = c.off / 4;
    }
    if (c.ghost !== undefined) this.ghostOn = c.ghost !== 0;
    if (c.known !== undefined) this.timeKnown = c.known !== 0;
  }

  /** The state as a fragment. Live is a flag; a manual or paused scene writes its instant; there is no person in it. */
  fragment(): SceneState {
    const controls: Record<string, number> = {
      lat: this.lat,
      lon: this.lon,
      hs: HOUSE_SYSTEMS.indexOf(this.system),
    };
    if (this.whatIf) controls.off = Math.round(this.offsetH * 4);
    if (!this.ghostOn) controls.ghost = 0;
    if (!this.timeKnown) controls.known = 0;
    return {
      lab: 'western',
      mode: 'chart',
      time: this.scene.mode === 'live' ? { kind: 'live' } : { kind: 'fixed', at: this.scene.value },
      ...(this.whatIf ? {} : { zone: this.zoneId }),
      controls,
    };
  }

  #writeFragment(): void {
    this.#writer.update(this.fragment(), { personLoaded: this.#deps.birth !== undefined });
  }

  /** A link may carry an instant outside the years the sky is computed for: it goes to the nearest allowed day, and the lab says so. */
  #clampDate(): void {
    if (this.scene.mode === 'live') return;
    const day = this.civil.day;
    const d = Math.min(DATE_MAX, Math.max(DATE_MIN, day));
    if (d === day) return;
    this.clamped = true;
    this.scene.set(instantOf(this.rule, d, this.civil.minutes).ms);
  }

  // ---- options

  #place(): { lat: number; lon: number } | undefined {
    return this.timeKnown && this.placeKnown ? { lat: this.lat, lon: this.lon } : undefined;
  }

  /** The options of `westernFacts`: what the server resolved from the person's settings and pack, the house system chosen here, and the orbs. */
  #opts(): ProviderOptions {
    const s = this.#deps.chartSettings?.();
    const presets = DEFAULT_WESTERN_DATA.presets.map((p) => p.id);
    const aspects = DEFAULT_WESTERN_DATA.aspects.map((a) => a.id);
    const orbs = Object.fromEntries(
      Object.entries(s?.orbs ?? {}).filter(
        ([k, v]) => aspects.includes(k) && typeof v === 'number',
      ),
    );
    return {
      ...this.#base,
      house_system: this.system,
      ...(s?.orb_preset && presets.includes(s.orb_preset) ? { orb_preset: s.orb_preset } : {}),
      ...(s?.minor_aspects ? { minor_aspects: true } : {}),
      ...(Object.keys(orbs).length ? { orbs } : {}),
    };
  }

  /** The options the server resolved ("Options in use"), as the next frames read them. */
  #adoptOptions(): void {
    const w = this.windows.sources(['time', 'date', 'exact', 'latitude'])[0];
    if (!w) return;
    const o = w.w.options;
    const known = new Set<string>(
      DEFAULT_WESTERN_DATA.bodies.filter((b) => b.group !== 'angle').map((b) => b.id),
    );
    const extra = o.extra_bodies.filter((id) => known.has(id));
    const next: ProviderOptions = {
      node: o.node,
      lilith: o.lilith,
      zodiac: o.zodiac,
      ...(o.ayanamsa ? { ayanamsa: o.ayanamsa } : {}),
      extra_bodies: extra,
    };
    if (!sameJson(next, this.#base)) this.#base = next;
    const info = {
      house_system: o.house_system,
      zodiac: o.zodiac,
      ayanamsa: o.ayanamsa,
      node: o.node,
      lilith: o.lilith,
      extra_bodies: extra,
      pack: o.pack,
      dropped: o.extra_bodies.filter((id) => !known.has(id)),
      backend: w.w.backend.id,
      data: w.w.backend.data,
    };
    if (!sameJson(info, this.optionsInUse)) this.optionsInUse = info;
  }

  // ---- the frame

  #sources(): WindowSky[] {
    return this.windows.sources(['exact', 'time', 'date', 'latitude']);
  }

  #try(ms: number): Frame | undefined {
    try {
      const f = assemble(this.#sources(), {
        ms,
        tz: this.rule.kind === 'iana' ? this.rule.id : 'UTC',
        place: this.#place(),
        opts: this.#opts(),
      });
      this.failure = undefined;
      return f;
    } catch (e) {
      this.failure = e instanceof Error ? e.name : 'error';
      return undefined;
    }
  }

  #step(dt: number): boolean {
    if (this.#destroyed) return false;
    const target = this.instant;
    const jd = julianDay(target);
    if (this.#lastJd !== undefined && jd !== this.#lastJd)
      this.#dir = jd > this.#lastJd ? 'forward' : 'backward';
    this.#lastJd = jd;
    const f = this.#try(target);
    this.#ensure(jd, f);
    if (!f?.complete) {
      this.loading = true;
      this.#tween = undefined;
      this.tweening = false;
      return false;
    }
    this.loading = false;
    this.#frame = f;
    // A jump of the controls is eased over a quarter of a second; a drag or a held key is followed as it comes.
    if (
      this.#wantJump &&
      this.wheel &&
      !this.motion.reduced &&
      Math.abs(target - this.#prevInstant) > TWEEN_MIN_MS
    ) {
      this.#tween = {
        tween: makeTween(this.#prevInstant, target, { duration: TWEEN_MS, ease: 'easeOut' }),
        elapsed: 0,
        to: target,
      };
    }
    this.#wantJump = false;
    let wheel = f;
    if (this.#tween) {
      this.#tween.elapsed += dt;
      const t = this.#tween;
      if (t.tween.done(t.elapsed) || t.to !== target) this.#tween = undefined;
      else {
        const mid = this.#try(t.tween.at(t.elapsed));
        if (mid?.complete) wheel = mid;
        else this.#tween = undefined;
      }
    }
    this.tweening = this.#tween !== undefined;
    this.wheel = wheel;
    this.#after(f);
    return this.#tween !== undefined;
  }

  /** After a frame: the exact tick, the readout, the settle bookkeeping. */
  #after(frame: Frame): void {
    this.isExact =
      this.windows.slots.exact?.isFor(julianDay(this.instant), this.#place(), this.system) ?? false;
    this.#checkZone();
    const now = this.#clock.now();
    if (this.held) {
      // While a control is held the tables follow ten times a second, not at the frame rate.
      if (now - this.#lastReadout >= READOUT_GAP_MS) {
        this.#lastReadout = now;
        this.#publish(frame);
      }
      return;
    }
    this.#publish(frame);
    if (this.#dirty) {
      this.#dirty = false;
      this.#commitReadout();
    }
    const c = this.committed;
    // The committed chart is the one on screen and its exact numbers have arrived: the ghost reads from them too (no noise below an arc second).
    if (c && !c.exact && this.isExact && c.ms === this.instant)
      this.committed = { frame, ms: c.ms, exact: true };
    if (!this.committed) {
      this.commit();
      // The first chart is on screen: a link taken now opens at this state (live is a flag, so it follows the recipient's clock).
      this.#writeFragment();
    }
  }

  /** Compares the browser's UTC offset of the zone with the server's, once the server's exact answer is for the instant on screen. */
  #checkZone(): void {
    const exact = this.isExact ? this.windows.slots.exact : undefined;
    const server = exact?.w.offsets[0]?.utc_offset_s;
    const browser = offsetAt(this.rule, this.instant);
    const differs =
      exact !== undefined &&
      server !== undefined &&
      this.rule.kind === 'iana' &&
      exact.w.tz === this.rule.id &&
      browser !== server;
    const next = differs ? { browser, server } : undefined;
    if (next?.browser !== this.zoneClash?.browser || next?.server !== this.zoneClash?.server)
      this.zoneClash = next;
  }

  #publish(frame: Frame): void {
    const readout = buildReadout(frame);
    const n = frame.payload.natal?.status === 'ok' ? frame.payload.natal : null;
    const houses = n?.houses.status === 'ok' ? n.houses : null;
    const base = this.#base;
    this.view = {
      payload: frame.payload,
      readout,
      moved: this.#moved(frame),
      polar:
        houses?.fallback === 'polar_latitude'
          ? { asked: houses.system, used: houses.used }
          : undefined,
      unavailable: (n?.unavailable ?? []).map((u) => ({
        id: u.id,
        reason: frame.misses.get(backendName(u.id, base)) === 'break' ? 'break' : u.reason,
      })),
      houseBreak: frame.misses.get('houses') === 'break',
      breaks: [...frame.misses].filter(([, m]) => m === 'break').map(([name]) => name),
      ramc: this.#place() ? ramc(julianDay(this.instant), this.lon) : undefined,
      moonBand: this.timeKnown ? undefined : this.#moonBand(),
    };
  }

  /** The Moon at the start and at the end of the civil day of the scene, read from the windows (the Moon only ever moves forward). */
  #moonBand(): View['moonBand'] {
    const day = this.civil.day;
    const reader = new SkyReader(this.#sources());
    const at = (minutes: number) => {
      const r = reader.body('moon', julianDay(instantOf(this.rule, day, minutes).ms));
      return r.ok ? r.lon : undefined;
    };
    const a = at(0);
    const b = at(24 * 60 - 1);
    if (a === undefined || b === undefined) return undefined;
    return { from: dms(a), to: dms(b), span: (b - a + 360) % 360 };
  }

  /** What moved since the committed chart: from the unrounded longitudes where both are known (to the second), else from the payloads. */
  #moved(live: Frame): Moved[] {
    const ref = this.committed?.frame;
    if (!ref || !this.ghostOn) return [];
    return ghostDisplacements(ref.payload, live.payload).map((m): Moved => {
      const a = ref.exact.get(m.body);
      const b = live.exact.get(m.body);
      if (m.presence === 'both' && a && b)
        return {
          body: m.body,
          presence: m.presence,
          arc: signedArc(arc(a.lon, b.lon)),
          exactSeconds: true,
        };
      return {
        body: m.body,
        presence: m.presence,
        arc: m.dm ? { ...m.dm, seconds: 0 } : undefined,
        exactSeconds: false,
      };
    });
  }

  #commitReadout(): void {
    const frame = this.#frame;
    if (!frame) return;
    const r = buildReadout(frame);
    const changes = changesBetween(this.#baseline, r);
    this.changes = changes;
    const cells = cellTexts(r);
    const changed = this.#baseline ? changedCells(this.#baselineCells, cells) : new Set<string>();
    this.#baseline = r;
    this.#baselineCells = cells;
    // Nothing flashes: more than two highlights in a second are not shown. Under reduced motion the mark stays until the next settle.
    const now = this.#clock.now();
    this.#highlights = this.#highlights.filter((t) => now - t < 1000);
    if (changed.size && this.#highlights.length < HIGHLIGHTS_PER_SECOND) {
      this.#highlights.push(now);
      this.changed = changed;
      this.#cancelFade?.();
      if (!this.motion.reduced)
        this.#cancelFade = this.#clock.after(HIGHLIGHT_MS, () => {
          this.changed = new Set();
        });
    }
    if (this.#announceNext) {
      this.#announceNext = false;
      const text = this.say?.(changes);
      if (text) this.announcer.settled(text);
    }
  }

  #settled(): void {
    this.held = false;
    this.#dirty = true;
    this.#announceNext = true;
    this.#wantExact = true;
    this.#lastAxis = undefined;
    this.#writeFragment();
    this.#loop.wake();
  }

  // ---- asking for windows

  #request(ms: number, kind: Kind): void {
    const place = this.#place();
    const options = { house_system: this.system } as const;
    const series: ('bodies' | 'houses')[] = place ? ['bodies', 'houses'] : ['bodies'];
    const placed = place ? { place } : {};
    if (kind === 'exact') {
      // The zone rides along on the exact request only: its answer's UTC offset is what the browser's own is checked against (`zoneClash`).
      const tz = this.rule.kind === 'iana' ? { tz: this.rule.id } : {};
      this.windows.request(
        'exact',
        { from: isoUtc(ms), exact: true, series, ...placed, ...tz, options },
        ms,
      );
    } else if (kind === 'latitude') {
      this.windows.request(
        'latitude',
        {
          from: isoUtc(ms),
          axis: 'latitude',
          series: ['houses'],
          place: { lat: this.lat, lon: this.lon },
          options,
        },
        ms,
      );
    } else if (kind === 'date') {
      // The nodes sit at the local clock time of `from`: the window starts on the scene's own clock time.
      const span = DATE_SPAN_DAYS * 86_400_000;
      const back = DATE_BIAS_DAYS[this.#dir] * 86_400_000;
      const start = this.#sameClock(inside(Math.round((ms - back) / HOUR_MS) * HOUR_MS, span));
      this.windows.request(
        'date',
        {
          from: isoUtc(start),
          span_s: DATE_SPAN_DAYS * 86_400,
          axis: 'date',
          series,
          ...placed,
          tz: this.rule.kind === 'iana' ? this.rule.id : 'UTC',
          options,
        },
        start,
      );
    } else {
      // With only the date known the chart is read at noon and the Moon's range is the whole civil day: centre the window on it.
      const bias = this.timeKnown ? BIAS_H[this.#dir] : BIAS_H.still;
      const start = inside(
        Math.floor((ms - bias * HOUR_MS) / HOUR_MS) * HOUR_MS,
        WINDOW_HOURS * HOUR_MS,
      );
      this.windows.request(
        'time',
        { from: isoUtc(start), span_s: WINDOW_HOURS * 3600, series, ...placed, options },
        start,
      );
    }
  }

  /** The instant on the civil day of `ms` at the scene's own clock time. */
  #sameClock(ms: number): number {
    return instantOf(this.rule, civilOf(this.rule, ms).day, this.civil.minutes).ms;
  }

  /** Which window the control in hand needs; `exact` when none serves it (the polar range of the latitude slider). */
  #wanted(): Kind {
    if (this.#lastAxis === 'lat') return Math.abs(this.lat) <= LAT_AXIS ? 'latitude' : 'exact';
    return this.#lastAxis === 'date' ? 'date' : 'time';
  }

  /** Is this window the one for the cursor, the place and the house system? */
  #fits(w: WindowSky | undefined, kind: Kind, jd: number): w is WindowSky {
    if (!w) return false;
    const place = this.#place();
    const system = w.req.options?.house_system === this.system;
    if (kind === 'latitude')
      return (
        system &&
        w.place !== undefined &&
        Math.abs(w.fromJd - jd) < 1e-9 &&
        Math.abs(w.place.lon - this.lon) < 1e-9 &&
        Math.abs(this.lat) <= LAT_AXIS
      );
    if (!w.span) return false;
    if (place && (!w.place || Math.abs(w.place.lat - place.lat) > 1e-9)) return false;
    const shift = w.place && place ? (place.lon - w.place.lon) / SIDEREAL_DEG_PER_DAY : 0;
    const inside = (x: number) => w.span !== null && x >= w.span.from && x <= w.span.to;
    // A date axis holds the angles at one clock time of the day: it fits while the clock time is that one.
    const aligned = kind !== 'date' || civilOf(this.rule, w.fromMs).minutes === this.civil.minutes;
    return system && aligned && inside(jd) && inside(jd + shift);
  }

  /** Ask for what the next frames need: the window that covers the cursor, the next one at 75%, the exact point. */
  #ensure(jd: number, f: Frame | undefined): void {
    const ms = this.instant;
    const flying = this.windows.inFlight;
    // The settle request has the road: nothing else is sent until it has landed.
    if (flying?.kind === 'exact') return;
    if (this.#wantExact && !this.held) {
      this.#wantExact = false;
      this.#request(ms, 'exact');
      return;
    }
    const want = this.#wanted();
    const now = this.#clock.now();
    const exactNow = () => {
      if (now - this.#lastExactSent < EXACT_GAP_MS && flying) return;
      this.#lastExactSent = now;
      this.#request(ms, 'exact');
    };
    if (want === 'exact') {
      exactNow();
      return;
    }
    const w = this.windows.slots[want];
    if (!this.#fits(w, want, jd)) {
      // A held key moves the cursor faster than a window comes back: a request already on its way for the same kind that will cover the
      // cursor is waited for, not replaced (a new one would start the wait again, and nothing would ever land while the key is held).
      const f = flying;
      if (!(f && f.kind === want && want !== 'latitude' && ms >= f.fromMs && ms <= f.toMs))
        this.#request(ms, want);
      return;
    }
    // A window that fits but did not answer: ask the exact route rather than wait for ever.
    if (f && !f.complete && !flying) {
      exactNow();
      return;
    }
    if (want === 'latitude' || !w.span) return;
    // The 75% rule, in the direction of travel.
    const at = (jd - w.span.from) / (w.span.to - w.span.from);
    const pastEdge =
      (this.#dir === 'forward' && at > 0.75) || (this.#dir === 'backward' && at < 0.25);
    const onItsWay = flying?.kind === want && ms >= flying.fromMs && ms <= flying.toMs;
    if (pastEdge && !onItsWay) this.#request(ms, want);
  }
}
