// The state of the 八字 time stack (M8.5 L6b, ADR-0098): the sandbox birth, the scene clock, the unit lists and the flow items the server sent,
// and the layer drawn. The scene time is an INSTANT. A scrubber unit sets it to the unit's own `from`; the units that hold it at every level
// are found by comparing instants against lists the server's items made (no calendar arithmetic here: the 立春 year, the 节 months, a day
// that starts at 23:00 are whatever the spans say). Live ticks make no server call inside one 时辰 (plan 6.5): the item holding the instant
// is read from memory, and the next window of hours is asked for while the held ones still cover the next four hours. Explicit `#pump()`
// calls, not effects: what is missing is asked for in this order and one request at a time, so a held key never floods the server.
import {
  type BaziFlow,
  type BaziFlowItem,
  epochMs,
  type LearnFlowBody,
  toOffsetTimestamp,
  zonedTimestamp,
} from '@seshatlas/core';
import { t } from '../../i18n/index.svelte.js';
import { Announcer } from '../announcer.svelte.js';
import { formatIsoDate, parseIsoDate } from '../axis-format.js';
import type { Clock } from '../clock.js';
import {
  fallbackUnit,
  finerThanDay,
  isExtensionUnit,
  type Known,
  planView,
  type Unit as Step,
  type ViewPlan,
} from '../granularity.js';
import { type Motion, motion as sharedMotion } from '../motion.svelte.js';
import {
  BIRTH_YEAR_MAX,
  BIRTH_YEAR_MIN,
  type BaziBirth as BirthInput,
  dateOk,
  type Gender,
  sampleBaziBirth as sampleBirth,
  timeOk,
} from '../sandbox.js';
import {
  type ControlBounds,
  createFragmentWriter,
  decodeScene,
  type SceneState,
} from '../scene-fragment.js';
import { SceneTime } from '../scene-time.svelte.js';
import { createSettle, type Settle } from '../settle.js';
import type { Visibility } from '../visibility.js';
import type { FetchError, FlowFetcher } from './flow-client.js';
import {
  COLUMN_LABEL,
  COLUMNS_OF,
  isLayerId,
  LAYER_IDS,
  LAYER_LABEL,
  LAYER_OF_UNIT,
  type LayerId,
  UNIT_OF_LAYER,
} from './layers.js';
import { pillarOf } from './picture.js';
import {
  type Cell,
  cellOf,
  cycleInstants,
  depthOf,
  LEVEL_STEP,
  LEVELS,
  type Level,
  listKey,
  listOf,
  MAX_AT,
  type Span,
  sampleIn,
  startIn,
  type Unit,
  unitHolding,
} from './spans.js';
import { clockOf } from './units-text.js';

const HOUR_MS = 3_600_000;
/** A window asks for this many hours at once: a day of live time (plan 6.5). One a 时辰 would miss the cell a 节 cuts out of an hour. */
export const WINDOW_HOURS = 24;
/** The window is renewed while this much of the held items still lies ahead (four hours: two 时辰). */
export const AHEAD_MS = 4 * HOUR_MS;
/** Units around the selected one whose first instants are fetched (a sliding window: stepping forward asks for one more). */
const BEHIND = 3;
const AHEAD = 12;
/** The units close enough to the selection that a gap among them asks for a chunk. */
const NEAR_BEHIND = 1;
const NEAR_AHEAD = 3;
/** Cells older than this behind the instant are dropped (a long live session). */
const KEEP_MS = 3 * 24 * HOUR_MS;
/** The most cells held at once (1.4 KB each). */
const MAX_HELD = 400;

/** Bounds of the controls the fragment may carry (sandbox values only). */
export const BOUNDS: ControlBounds = {
  bd: { min: 0, max: 400_000 },
  bt: { min: 0, max: 1440 },
  bg: { min: 0, max: 2 },
  blat: { min: -90, max: 90 },
  blon: { min: -180, max: 180 },
};
const GENDERS = ['female', 'male'] as const;
const FACT_KEY = {
  date: 'learn.fact.date',
  time: 'learn.fact.time',
  place: 'learn.fact.place',
  zone: 'learn.fact.zone',
  gender: 'learn.fact.gender',
  shichen: 'learn.fact.shichen',
} as const;

export interface BaziLabDeps {
  clock: Clock;
  /** Sends one request to `POST /api/learn/flow` (the client file is the only one that talks to the network). */
  send: FlowFetcher;
  visibility?: Visibility;
  motion?: Motion;
  /** The viewer's IANA zone (the kit reads it once); undefined when the platform does not say. */
  viewerZone?: string | undefined;
  /** The fragment as the page opened (`location.hash`). */
  hash?: string;
  /** Writes the fragment without a navigation (SvelteKit's `replaceState`). */
  writeFragment?: (hash: string) => void;
  /** A loaded person's birth in place of the sandbox person's (the shell reads it into memory; plan 8). The fragment then carries no birth. */
  birth?: BirthInput | undefined;
}

type Need =
  | { at: number[]; kind: 'cover' }
  | { at: number[]; kind: 'list'; level: Level; parent: Unit | undefined };

export class BaziLab {
  readonly scene: SceneTime;
  readonly announcer: Announcer;
  readonly motion: Motion;
  readonly viewer: string | undefined;

  // ---- inputs ----
  birth = $state<BirthInput>(sampleBirth());
  /** Which clock the as-of layers are read on: the viewer's own zone, or the birth's. */
  asOf = $state<'viewer' | 'birth'>('viewer');
  /** The step size: the scrubber that Left and Right move and that Play steps through. Opens at day (plan 5.5). */
  unit = $state<Step>('day');
  /** The layer drawn. */
  layerId = $state<LayerId>('liuri');
  playing = $state<Level | undefined>(undefined);
  speed = $state<1 | 2 | 4>(1);

  // ---- what the server sent ----
  /** The head of the latest answer (natal pillars, 大运 list, options); its `items` are empty, the items live in the store. */
  head = $state<BaziFlow | undefined>();
  error = $state<FetchError | undefined>();
  busy = $state(false);
  /** Requests sent, by kind (tests and the page's "what was asked" line). */
  requests = $state({ cover: 0, lists: 0 });
  #version = $state(0);
  #cells: Cell[] = [];
  /** Instants already asked for since the last reset: an item that never covers its instant is not asked for again and again. */
  readonly #asked = new Set<number>();
  /** The lists the server's items made, by parent; kept for good (a few hundred bytes each). */
  readonly #lists = new Map<string, Unit[]>();
  /** The latest list of each level, kept while the list of a new parent is on its way (the scrubbers stay, and so does the focus in them). */
  readonly #lastLists: Partial<Record<Level, readonly Unit[]>> = {};
  #birthMs: number | undefined;

  readonly #deps: BaziLabDeps;
  readonly #settle: Settle<number>;
  readonly #writer: ReturnType<typeof createFragmentWriter> | undefined;
  #ctl = new AbortController();
  #running: Promise<void> | undefined;
  #again = false;
  #destroyed = false;
  #retry: (() => void) | undefined;

  constructor(deps: BaziLabDeps) {
    this.#deps = deps;
    this.viewer = deps.viewerZone;
    this.motion = deps.motion ?? sharedMotion;
    this.announcer = new Announcer(deps.clock);
    this.#settle = createSettle(deps.clock, () => this.announcer.settled(this.summary()));
    this.#writer = deps.writeFragment ? createFragmentWriter(deps.writeFragment) : undefined;
    if (!this.viewer) this.asOf = 'birth';

    const state = decodeScene(deps.hash ?? '', BOUNDS);
    const mine = state?.lab === 'bazi' ? state : undefined;
    if (deps.birth)
      this.birth = { ...deps.birth, place: deps.birth.place ? { ...deps.birth.place } : null };
    if (mine) this.#restore(mine, deps.birth !== undefined);
    this.scene = new SceneTime({
      clock: deps.clock,
      ...(deps.visibility ? { visibility: deps.visibility } : {}),
      layers: { unit: this.unit, timeOfDay: finerThanDay(this.unit) },
      mode: mine?.time?.kind === 'fixed' ? 'manual' : 'live',
      ...(mine?.time?.kind === 'fixed' ? { value: mine.time.at } : {}),
      onTick: (e) => this.#onTick(e.value, e.previous),
    });
    this.#pump();
  }

  // ---- derived ----

  get asOfTz(): string {
    return this.asOf === 'viewer' && this.viewer ? this.viewer : this.birth.tz;
  }

  get known(): Known {
    const time = this.birth.time !== null;
    return {
      date: dateOk(this.birth.date),
      time,
      shichen: time,
      gender: this.birth.gender !== null,
      place: this.birth.place !== null,
      zone: true,
    };
  }

  /** The kit's plan for the view: 八字 stops at the hour pillar, so the two slices are listed off, with the reason, always. */
  get plan(): ViewPlan {
    return { ...planView('bazi-flow', this.known, true), extensionToggle: false };
  }

  get blocked(): ViewPlan['blocked'] {
    return this.plan.blocked;
  }

  /** The reason the view cannot run, in words; undefined when it can. */
  blockedText(): string | undefined {
    const b = this.blocked;
    if (!b) return undefined;
    const facts = this.plan.missing.map((f) => t(FACT_KEY[f])).join(', ');
    return t(b.reasonKey, { facts });
  }

  /** The cell that holds the scene instant: the layers do not change inside it. */
  readonly cell = $derived.by((): Cell | undefined => {
    void this.#version;
    const ms = this.scene.value;
    return this.#cells.find((c) => c.from <= ms && ms < c.to);
  });

  /** The item that holds the scene instant. */
  readonly entry = $derived(this.cell?.item);
  #last: BaziFlowItem | undefined;

  /** What the page draws: the item of the instant, or the last one drawn while the next is on its way. */
  get shown(): BaziFlowItem | undefined {
    const e = this.entry;
    if (e) this.#last = e;
    return e ?? this.#last;
  }

  /** True while the item shown is not the one for the instant (its items are still coming). */
  get stale(): boolean {
    return this.entry === undefined && this.#last !== undefined;
  }

  /** How far ahead (ms) the held items reach from the instant; 0 when none holds it. */
  readonly ahead = $derived.by((): number => {
    void this.#version;
    return this.#reach(this.scene.value) - this.scene.value;
  });

  /** The lists the scrubbers show, the index chosen in each, and the list that is missing (asked for next). */
  readonly chain = $derived.by(
    (): {
      lists: Partial<Record<Level, readonly Unit[]>>;
      selected: Partial<Record<Level, number>>;
      missing: { level: Level; parent: Unit | undefined } | undefined;
    } => {
      void this.#version;
      const ms = this.scene.value;
      const depth = depthOf(this.unit);
      const lists: Partial<Record<Level, readonly Unit[]>> = {};
      const selected: Partial<Record<Level, number>> = {};
      let parent: Unit | undefined;
      for (const level of LEVELS.slice(0, depth)) {
        const units = this.#lists.get(listKey(level, parent));
        if (!units) {
          // Not here yet: the previous lists of this level and the ones below stand in until it comes.
          for (const rest of LEVELS.slice(LEVELS.indexOf(level), depth)) {
            const kept = this.#lastLists[rest];
            if (!kept) break;
            lists[rest] = kept;
            selected[rest] = unitHolding(kept, ms);
          }
          return { lists, selected, missing: { level, parent } };
        }
        const at = unitHolding(units, ms);
        lists[level] = units;
        selected[level] = at;
        parent = units[at];
      }
      return { lists, selected, missing: undefined };
    },
  );

  /** The layers the bar offers: the 小运 only while the item has one (or it is the layer chosen). */
  get layersShown(): LayerId[] {
    const has = this.shown?.xiao_yun != null || this.layerId === 'xiaoyun';
    return LAYER_IDS.filter((l) => l !== 'xiaoyun' || has);
  }

  /** The instant is before the first 大运 or after the last (the strip marks none). */
  get phase(): 'before_first' | 'after_last' | null {
    const d = this.entry?.da_yun;
    return d && d.index === null ? d.phase : null;
  }

  /** The first line of "Options in use" the page prints, from the answer. */
  get optionsInUse() {
    const f = this.head;
    if (!f) return undefined;
    return {
      options: f.options,
      school: f.chart_data?.school ?? null,
      pack: f.chart_data?.pack ?? null,
      noTime: f.birth.time_known === 'none',
      vary: f.birth.pillars_vary_within_date ?? [],
      approximate: f.da_yun.approximate,
    };
  }

  get clockText(): string {
    return `${clockOf(this.scene.value, this.asOfTz).slice(0, 16)} ${this.asOfTz}`;
  }

  // ---- what the person does ----

  /** A scrubber chose unit `index` of `level`: the instant becomes the unit's own start (or its parent's, when the unit began before it). */
  select(level: Level, index: number): void {
    const unit = this.chain.lists[level]?.[index];
    if (!unit) return;
    const above = LEVELS[LEVELS.indexOf(level) - 1];
    const parent = above ? this.chain.lists[above]?.[this.chain.selected[above] ?? 0] : undefined;
    this.#grabbed();
    this.scene.set(startIn(unit, parent));
    this.#changed();
  }

  /** One layer up: PageUp and PageDown move the unit above the scrubber by one. */
  selectParent(level: Level, delta: number): void {
    const above = LEVELS[LEVELS.indexOf(level) - 1];
    if (!above) return;
    const at = (this.chain.selected[above] ?? 0) + delta;
    const units = this.chain.lists[above];
    if (units && at >= 0 && at < units.length) this.select(above, at);
  }

  setUnit(unit: Step): void {
    // 八字 stops at the hour pillar: a slice (only reachable from a stale link) falls back to 时辰.
    this.unit = isExtensionUnit(unit) ? fallbackUnit(unit, false) : unit;
    this.layerId = LAYER_OF_UNIT[this.unit] ?? this.layerId;
    this.setPlaying(undefined);
    // Live starts when 时辰 is chosen (plan 5.5): `#changed` sets the cadence from the unit.
    this.#changed();
  }

  setLayer(layer: LayerId): void {
    this.layerId = layer;
    this.#changed();
  }

  setBirth(patch: Partial<BirthInput>): void {
    this.birth = { ...this.birth, ...patch };
    this.#reset();
    this.#changed();
  }

  setAsOf(choice: 'viewer' | 'birth'): void {
    if (choice === 'viewer' && !this.viewer) return;
    this.asOf = choice;
    this.#reset();
    this.#changed();
  }

  /** A time control was taken hold of (any means): the scene goes manual and a running play stops being a clock follower. */
  #grabbed(): void {
    this.scene.grab();
  }

  setPlaying(level: Level | undefined): void {
    this.#stopPlay?.();
    this.#stopPlay = undefined;
    this.playing = level;
    if (level) this.#schedulePlay();
  }

  /** Play: one unit forward every second (at 1x) by the injected clock; stops by itself at the end of the list, never loops. */
  #stopPlay: (() => void) | undefined;
  #schedulePlay(): void {
    this.#stopPlay = this.#deps.clock.after(1000 / this.speed, () => {
      this.#stopPlay = undefined;
      if (this.#destroyed || !this.playing) return;
      if (this.#playStep()) this.#schedulePlay();
      else this.playing = undefined;
    });
  }

  #playStep(): boolean {
    const level = this.playing;
    if (!level) return false;
    const units = this.chain.lists[level];
    const at = this.chain.selected[level] ?? 0;
    if (!units || at + 1 >= units.length) return false;
    this.select(level, at + 1);
    return true;
  }

  retry(): void {
    this.error = undefined;
    this.#pump();
  }

  /** "Read the current state" and the one message after a change settles. Names, 干支 and 十神 only (P2). */
  summary(): string {
    const e = this.shown;
    if (!e) return t('learn.bz.say.loading');
    const columns = COLUMNS_OF[this.layerId].flatMap((c) => {
      const p = pillarOf(e, c);
      return p
        ? [
            t('learn.bz.say.column', {
              name: t(COLUMN_LABEL[c]),
              ganzhi: p.ganzhi,
              god: p.ten_god_stem,
            }),
          ]
        : [];
    });
    const d = e.da_yun;
    const cycle =
      d.index === null
        ? t('learn.bz.say.noCycle')
        : t('learn.bz.say.cycle', { n: d.index + 1, ganzhi: d.ganzhi, god: d.ten_god_stem });
    return t('learn.bz.say.stack', {
      layer: t(LAYER_LABEL[this.layerId]),
      cycle,
      columns: columns.join('; ') || t('learn.bz.say.none'),
    });
  }

  destroy(): void {
    this.#destroyed = true;
    this.#stopPlay?.();
    this.#ctl.abort();
    this.#retry?.();
    this.scene.destroy();
  }

  // ---- internals ----

  #changed(): void {
    this.scene.configure({ unit: this.unit, timeOfDay: finerThanDay(this.unit) });
    this.#settle.change(1);
    this.#writeFragment();
    this.#pump();
  }

  #onTick(value: number, previous: number): void {
    const before = this.#cellAt(previous);
    const after = this.#cellAt(value);
    this.#pump();
    if (this.#destroyed) return;
    // The one polite message (plan 5.5): only when a layer changed (the cell changes exactly then), at most once a minute (the kit
    // decides), never for the clock alone.
    if (before && after && before.from !== after.from)
      this.announcer.live('shichen', this.summary());
  }

  #cellAt(ms: number): Cell | undefined {
    return this.#cells.find((c) => c.from <= ms && ms < c.to);
  }

  #reset(): void {
    this.#ctl.abort();
    this.#ctl = new AbortController();
    this.#cells = [];
    this.#asked.clear();
    this.#lists.clear();
    for (const k of Object.keys(this.#lastLists)) delete this.#lastLists[k as Level];
    this.#birthMs = undefined;
    this.head = undefined;
    this.error = undefined;
    this.#version++;
    this.playing = undefined;
  }

  #restore(s: SceneState, personLoaded = false): void {
    if (s.unit) this.unit = isExtensionUnit(s.unit) ? fallbackUnit(s.unit, false) : s.unit;
    this.layerId = isLayerId(s.layer) ? s.layer : (LAYER_OF_UNIT[this.unit] ?? this.layerId);
    // A loaded person's birth is never read back from a link.
    if (personLoaded) return;
    const c = s.controls ?? {};
    const date = typeof c.bd === 'number' ? formatIsoDate(c.bd) : undefined;
    if (date && /^\d{4}-/.test(date)) this.birth.date = date;
    if (typeof c.bt === 'number') {
      const m = Math.floor(c.bt);
      this.birth.time =
        m >= 1440
          ? null
          : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
    }
    if (typeof c.bg === 'number') this.birth.gender = GENDERS[Math.floor(c.bg)] ?? null;
    if (typeof c.blat === 'number' && typeof c.blon === 'number')
      this.birth.place = { lat: c.blat, lon: c.blon };
    if (s.zone) this.asOf = s.zone === this.birth.tz || !this.viewer ? 'birth' : 'viewer';
  }

  #writeFragment(): void {
    if (!this.#writer) return;
    const b = this.birth;
    const controls: Record<string, number> = {};
    const day = b.date === '' ? undefined : parseIsoDate(b.date);
    if (day !== undefined) controls.bd = day;
    controls.bt =
      b.time && timeOk(b.time) ? Number(b.time.slice(0, 2)) * 60 + Number(b.time.slice(3)) : 1440;
    controls.bg = b.gender === null ? 2 : GENDERS.indexOf(b.gender);
    if (b.place) {
      controls.blat = b.place.lat;
      controls.blon = b.place.lon;
    }
    this.#writer.update(
      {
        lab: 'bazi',
        time:
          this.scene.mode === 'live' ? { kind: 'live' } : { kind: 'fixed', at: this.scene.value },
        unit: this.unit,
        zone: this.asOfTz,
        layer: this.layerId,
        controls,
      },
      { personLoaded: this.#deps.birth !== undefined },
    );
  }

  /** Called by the page after Freeze this moment. */
  froze(): void {
    this.#writeFragment();
  }

  /** The scene went live, was paused or was taken hold of (Pause, Follow now, Freeze, any control): the link says so, and a live clock is covered again. */
  modeChanged(): void {
    this.#writeFragment();
    this.#pump();
  }

  // ---- loading ----

  #birthBody(): Pick<LearnFlowBody, 'chart' | 'birth' | 'gender' | 'as_of_tz'> | undefined {
    const b = this.birth;
    if (this.blocked || !dateOk(b.date)) return undefined;
    return {
      chart: 'bazi',
      birth: {
        date: b.date,
        ...(b.time && timeOk(b.time) ? { time: b.time } : {}),
        tz: b.tz,
        ...(b.place ? { place: b.place } : {}),
      },
      gender: b.gender,
      as_of_tz: this.asOfTz,
    };
  }

  /** The end of the run of held cells that starts at `ms` (`ms` itself when none holds it). */
  #reach(ms: number): number {
    let end = ms;
    for (let guard = 0; guard < 500; guard++) {
      const next = this.#cells.find((c) => c.from <= end && end < c.to);
      if (!next) break;
      end = next.to;
    }
    return end;
  }

  #covered(ms: number): boolean {
    return this.#cells.some((c) => c.from <= ms && ms < c.to);
  }

  /** A day of live time from an instant, an hour apart: no cell a 节 or the midnight cuts out of a 时辰 is missed for long. */
  #window(from: number): number[] {
    return Array.from({ length: WINDOW_HOURS }, (_, k) => from + k * HOUR_MS);
  }

  /** The instant the birth was, from the answer's own birth clock; the stretch before the first 大运 starts there. */
  get birthMs(): number {
    if (this.#birthMs === undefined) {
      const b = this.head?.birth;
      this.#birthMs = b ? epochMs(zonedTimestamp(b.local, b.tz)) : 0;
    }
    return this.#birthMs;
  }

  /** What is missing, in the order it is wanted; undefined when nothing is. */
  #nextNeed(): Need | undefined {
    const ms = this.scene.value;
    // A live clock asks for a day of hours at once; a hand on the controls (or a scene that does not tick) asks for the one instant, and the
    // units around it follow below, once the lists are there.
    const ticking = this.scene.mode === 'live' && this.scene.cadence !== 'none';
    if (!this.#covered(ms) && !this.#asked.has(ms))
      return { kind: 'cover', at: ticking ? this.#window(ms) : [ms] };
    const chain = this.chain;
    const e = this.#cellAt(ms)?.item;
    const want = chain.missing;
    if (want && e) {
      const at =
        want.level === 'dayun'
          ? cycleInstants(this.head as BaziFlow, e, this.birthMs)
          : want.parent
            ? sampleIn(want.level, want.parent)
            : [];
      if (at.length) return { kind: 'list', at, level: want.level, parent: want.parent };
    }
    // The items of the units around the selection, so that stepping never waits for the network. Asked for in a chunk, and only when
    // the units close to the selection are missing (a little behind it and a few ahead), so that stepping forward one unit at a time
    // costs one request about every nine steps, not one each.
    const depth = Math.min(depthOf(this.unit), LEVELS.length);
    const finest = LEVELS[depth - 1];
    const list = finest ? chain.lists[finest] : undefined;
    if (list && finest) {
      const above = LEVELS[depth - 2];
      const parent = above ? chain.lists[above]?.[chain.selected[above] ?? 0] : undefined;
      const at = chain.selected[finest] ?? 0;
      const missing = (from: number, to: number) =>
        list
          .slice(Math.max(0, from), Math.max(0, to) + 1)
          .map((u) => startIn(u, parent))
          .filter((m) => !this.#covered(m) && !this.#asked.has(m));
      if (!ticking && missing(at - NEAR_BEHIND, at + NEAR_AHEAD).length > 0) {
        const wanted = missing(at - BEHIND, at + AHEAD);
        if (wanted.length) return { kind: 'cover', at: wanted.slice(0, MAX_AT) };
      }
    }
    // Live: renew the window while the held items still cover the next four hours.
    if (ticking) {
      const end = this.#reach(ms);
      if (end - ms < AHEAD_MS && !this.#asked.has(end))
        return { kind: 'cover', at: this.#window(end) };
    }
    return undefined;
  }

  #pump(): void {
    if (this.#destroyed) return;
    if (this.#running) {
      this.#again = true;
      return;
    }
    this.busy = true;
    this.#running = this.#load().finally(() => {
      this.#running = undefined;
      this.busy = false;
    });
  }

  /** Resolves when nothing is being loaded (tests and the browser tests wait on it). */
  async whenIdle(): Promise<void> {
    while (this.#running) await this.#running;
  }

  async #load(): Promise<void> {
    do {
      this.#again = false;
      for (let guard = 0; guard < 60 && !this.#destroyed; guard++) {
        if (this.error) break;
        const need = this.#nextNeed();
        const base = this.#birthBody();
        if (!need || !base) break;
        const signal = this.#ctl.signal;
        const body: LearnFlowBody = {
          ...base,
          at: need.at.map((m) => toOffsetTimestamp(m, this.asOfTz)),
        };
        if (need.kind === 'cover') this.requests.cover++;
        else this.requests.lists++;
        for (const m of need.at) this.#asked.add(m);
        let result: Awaited<ReturnType<FlowFetcher>>;
        try {
          result = await this.#deps.send(body, signal);
        } catch {
          break; // aborted: a reset or a destroy; the new state pumps by itself
        }
        if (signal.aborted) break;
        if (!result.ok) {
          this.#fail(result.error);
          break;
        }
        this.#take(result.flow, need);
      }
    } while (this.#again && !this.#destroyed);
  }

  #fail(error: FetchError): void {
    this.error = error;
    // What was asked and not answered may be asked again after a retry.
    this.#asked.clear();
    if (error.kind === 'rate_limited') {
      // Wait as told, once, then try again; a second refusal is shown and waits for the person.
      const cancel = this.#deps.clock.after(error.retryAfterS * 1000, () => {
        this.#retry = undefined;
        this.error = undefined;
        this.#pump();
      });
      this.#retry = cancel;
    }
  }

  #take(flow: BaziFlow, need: Need): void {
    if (!this.head) this.head = { ...flow, items: [] };
    const ms = this.scene.value;
    for (const item of flow.items) {
      const cell = cellOf(item);
      if (this.#cells.some((c) => c.from === cell.from)) continue;
      this.#cells.push(cell);
    }
    this.#cells.sort((a, b) => a.from - b.from);
    // A long live session drops what is far behind the clock (and forgets having asked for it, so that a unit chosen later is asked for
    // again); a hand on the controls keeps what it asked for, up to a cap that drops the cells farthest from the instant. The lists made
    // by a request are kept whatever happens to its cells.
    if (this.scene.mode === 'live' && need.kind === 'cover' && this.scene.cadence !== 'none') {
      this.#cells = this.#cells.filter((c) => c.to > ms - KEEP_MS);
      for (const m of this.#asked) if (m < ms - KEEP_MS) this.#asked.delete(m);
    }
    if (this.#cells.length > MAX_HELD) {
      const near = [...this.#cells].sort((a, b) => Math.abs(a.from - ms) - Math.abs(b.from - ms));
      this.#cells = near.slice(0, MAX_HELD).sort((a, b) => a.from - b.from);
      for (const gone of near.slice(MAX_HELD)) this.#asked.delete(gone.from);
    }
    if (need.kind === 'list') {
      const parent: Span | undefined = need.parent;
      const units = listOf(need.level, flow.items, this.birthMs, parent);
      this.#lists.set(listKey(need.level, need.parent), units);
      this.#lastLists[need.level] = units;
    }
    this.#version++;
  }
}

export type { Gender };
export { BIRTH_YEAR_MAX, BIRTH_YEAR_MIN, LEVEL_STEP, UNIT_OF_LAYER };
