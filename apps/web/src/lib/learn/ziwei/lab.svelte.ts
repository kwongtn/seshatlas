// The state of the 紫微 time stack (M8.5 L6a, ADR-0097): the sandbox birth, the scene clock, the unit lists and the flow items the server sent,
// and the layer drawn. The scene time is an INSTANT. A scrubber unit sets it to the unit's own `from`; the units that hold it at every level
// are found by comparing instants against lists the server sent (no calendar arithmetic here). Live ticks make no server call inside one 时辰
// (plan 6.5): the item holding the instant is read from memory, 流分 and 流秒 come from `sliceAt`, and the next window of 12 时辰 is asked for
// while the held ones still cover the next four hours. Explicit `#pump()` calls, not effects: what is missing is asked for in this order and
// one request at a time, so a held key never floods the server (the limiter of ADR-0094 is a first guess).
import {
  epochMs,
  type LearnFlowBody,
  type Slice,
  toOffsetTimestamp,
  type ZiweiAxis,
  type ZiweiAxisSpec,
  type ZiweiFlow,
  type ZiweiFlowItem,
} from '@seshatlas/core';
import { untrack } from 'svelte';
import { t } from '../../i18n/index.svelte.js';
import { Announcer } from '../announcer.svelte.js';
import { formatIsoDate, parseIsoDate } from '../axis-format.js';
import type { Clock } from '../clock.js';
import {
  fallbackUnit,
  finerThanDay,
  type Known,
  planView,
  type Unit,
  type ViewPlan,
} from '../granularity.js';
import { type Motion, motion as sharedMotion } from '../motion.svelte.js';
import {
  BIRTH_YEAR_MAX,
  BIRTH_YEAR_MIN,
  type ZiweiBirth as BirthInput,
  type Gender,
  SHICHEN_TIME,
  sampleZiweiBirth as sampleBirth,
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
import { type ArrowShape, arrowShapes } from './arrows.js';
import {
  type AnyUnit,
  covers,
  depthOf,
  LEVELS,
  type Level,
  type Lists,
  spanMs,
  specFor,
  specKey,
  unitHolding,
  within,
} from './axes.js';
import { type LayerFacts, layerFacts } from './facts.js';
import type { FetchError, FlowFetcher } from './flow-client.js';
import {
  isLayerId,
  isSliceLayer,
  LAYER_OF_UNIT,
  type LayerId,
  layerFallback,
  UNIT_OF_LAYER,
} from './layers.js';
import { type Resolution, type ResolvedLayer, resolveLayer, scenePayload } from './payload.js';
import { clockOf, slicesAt, startOfSlice } from './slices.js';

const HOUR_MS = 3_600_000;
/** A window asks for this many 时辰 at once: a day of live time (plan 6.5). */
export const WINDOW_SHICHEN = 12;
/** The window is renewed while this much of the held items still lies ahead (four hours: two 时辰). */
export const AHEAD_MS = 4 * HOUR_MS;
/** Units around the selected one whose items are fetched (a sliding window: stepping forward asks for one more). */
const BEHIND = 3;
const AHEAD = 12;
/** The units close enough to the selection that a gap among them asks for a chunk. */
const NEAR_BEHIND = 1;
const NEAR_AHEAD = 3;
const MAX_AT = 64;
/** Items older than this behind the instant are dropped (a long live session). */
const KEEP_MS = 3 * 24 * HOUR_MS;
/** The most items held at once (5.6 KB each): far more than a month of days or two days of 时辰. */
const MAX_HELD = 400;

/** Bounds of the controls the fragment may carry (sandbox values only). */
export const BOUNDS: ControlBounds = {
  bd: { min: 0, max: 400_000 },
  bs: { min: 0, max: 12 },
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

/** A birth date the sandbox reads: `YYYY-MM-DD`, in the years the libraries chart (not a calendar check: the server refuses a day that does not exist). */
export function dateOk(date: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return false;
  const y = Number(m[1]);
  return y >= BIRTH_YEAR_MIN && y <= BIRTH_YEAR_MAX;
}

export interface ZiweiLabDeps {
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

interface Entry {
  from: number;
  to: number;
  item: ZiweiFlowItem;
}

/** Everything the page draws for the layer now. */
export interface LayerView {
  entry: ZiweiFlowItem;
  resolution: Resolution;
  layer: ResolvedLayer | null;
  facts: LayerFacts | null;
  shapes: ArrowShape[];
  slices: Slice[] | undefined;
}

export type Phase = 'before' | 'after';

export class ZiweiLab {
  readonly scene: SceneTime;
  readonly announcer: Announcer;
  readonly motion: Motion;
  readonly viewer: string | undefined;

  // ---- inputs ----
  birth = $state<BirthInput>(sampleBirth());
  /** Which clock the as-of layers are read on: the viewer's own zone, or the birth's. */
  asOf = $state<'viewer' | 'birth'>('viewer');
  extension = $state(false);
  /** The step size: the scrubber that Left and Right move and that Play steps through. Opens at day (plan 5.5). */
  unit = $state<Unit>('day');
  /** The layer drawn. */
  layerId = $state<LayerId>('daily');
  playing = $state<Level | 'liu_fen' | 'liu_miao' | undefined>(undefined);
  speed = $state<1 | 2 | 4>(1);

  // ---- what the server sent ----
  /** The head of the latest answer (natal chart, options, tables); its `items` are empty, the items live in the store. */
  head = $state<ZiweiFlow | undefined>();
  error = $state<FetchError | undefined>();
  busy = $state(false);
  /** The clock was outside the chart's years: the stack starts at the nearest end. */
  outside = $state<Phase | undefined>();
  /** Requests sent, by kind (tests and the page's "what was asked" line). */
  requests = $state({ items: 0, axis: 0 });
  #version = $state(0);
  #entries: Entry[] = [];
  /** Instants already asked for since the last reset: an item that never covers its instant is not asked for again and again. */
  readonly #asked = new Set<number>();
  /** The latest list of each level, kept while the list of a new parent is on its way (the scrubbers stay, and so does the focus in them). */
  readonly #lastLists: Partial<Record<Level, readonly AnyUnit[]>> = {};
  #axes = new Map<string, ZiweiAxis>();

  readonly #deps: ZiweiLabDeps;
  readonly #settle: Settle<number>;
  readonly #writer: ReturnType<typeof createFragmentWriter> | undefined;
  #ctl = new AbortController();
  #running: Promise<void> | undefined;
  #again = false;
  #destroyed = false;
  #retry: (() => void) | undefined;

  constructor(deps: ZiweiLabDeps) {
    this.#deps = deps;
    this.viewer = deps.viewerZone;
    this.motion = deps.motion ?? sharedMotion;
    this.announcer = new Announcer(deps.clock);
    this.#settle = createSettle(deps.clock, () => this.announcer.settled(this.summary()));
    this.#writer = deps.writeFragment ? createFragmentWriter(deps.writeFragment) : undefined;
    if (!this.viewer) this.asOf = 'birth';

    const state = decodeScene(deps.hash ?? '', BOUNDS);
    const mine = state?.lab === 'ziwei' ? state : undefined;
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
    return {
      date: dateOk(this.birth.date),
      shichen: this.birth.shichen !== null,
      gender: this.birth.gender !== null,
      place: this.birth.place !== null,
      zone: true,
    };
  }

  get plan(): ViewPlan {
    return planView(this.extension ? 'ziwei-fine' : 'ziwei-hour', this.known, this.extension);
  }

  /** The item that holds the scene instant: the layers do not change inside it. */
  readonly entry = $derived.by((): ZiweiFlowItem | undefined => {
    void this.#version;
    const ms = this.scene.value;
    return this.#entries.find((e) => e.from <= ms && ms < e.to)?.item;
  });

  /** How far ahead (ms) the held items reach from the instant; 0 when none holds it. */
  readonly ahead = $derived.by((): number => {
    void this.#version;
    return this.#reach(this.scene.value) - this.scene.value;
  });

  /** The lists the scrubbers show and the index chosen in each, from what has arrived. */
  readonly chain = $derived.by(
    (): {
      lists: Lists;
      selected: Partial<Record<Level, number>>;
      missing: ZiweiAxisSpec | undefined;
    } => {
      void this.#version;
      const ms = this.scene.value;
      const depth = depthOf(this.unit);
      const lists: Record<string, readonly AnyUnit[]> = {};
      const selected: Partial<Record<Level, number>> = {};
      let parent: AnyUnit | undefined;
      for (const level of LEVELS.slice(0, depth)) {
        const spec = specFor(level, parent);
        if (!spec) break;
        const axis = this.#axes.get(specKey(spec));
        if (!axis) {
          // Not here yet: the previous lists of this level and the ones below stand in until it comes.
          for (const rest of LEVELS.slice(LEVELS.indexOf(level), depth)) {
            const kept = this.#lastLists[rest];
            if (!kept) break;
            lists[rest] = kept;
            selected[rest] = unitHolding(kept, ms);
          }
          return { lists: lists as Lists, selected, missing: spec };
        }
        const all = (axis as { units: AnyUnit[] }).units;
        const units = level === 'daily' && parent ? within(all as never[], parent) : all;
        const at = unitHolding(units, ms);
        lists[level] = units;
        selected[level] = at;
        parent = units[at];
      }
      return { lists: lists as Lists, selected, missing: undefined };
    },
  );

  /** The 流分 and 流秒 holding the instant (extension on only). */
  readonly slices = $derived.by((): Slice[] | undefined => {
    const e = this.entry;
    if (!this.extension || !this.head || !e) return undefined;
    return slicesAt(this.head, e, this.scene.value, this.asOfTz);
  });

  /** A string that changes exactly when something the picture shows changes: not every second of a live clock. */
  readonly #sig = $derived.by((): string => {
    const e = this.entry;
    if (!e || !this.head) return '';
    const s = isSliceLayer(this.layerId) ? this.slices : undefined;
    return JSON.stringify([
      e.hourly.from,
      this.layerId,
      this.extension,
      s?.map((x) => [x.layer, x.ordinal, x.index, x.stem, x.from]),
    ]);
  });

  readonly #current = $derived.by((): LayerView | undefined => {
    if (this.#sig === '') return undefined;
    return untrack(() => this.#compute());
  });
  #last: LayerView | undefined;

  /** What the page draws: the view of the instant, or the last one drawn while the next is on its way. */
  get view(): LayerView | undefined {
    const v = this.#current;
    if (v) this.#last = v;
    return v ?? this.#last;
  }

  /** True while the view shown is not the one for the instant (its items are still coming). */
  get stale(): boolean {
    return this.#current === undefined && this.#last !== undefined;
  }

  #compute(): LayerView | undefined {
    const flow = this.head;
    const item = this.entry;
    if (!flow || !item) return undefined;
    const slices = isSliceLayer(this.layerId) ? this.slices : undefined;
    const resolution = resolveLayer(flow, item, this.layerId, slices, (id) =>
      t(id === 'liu_fen' ? 'learn.zw.layer.liu_fen.name' : 'learn.zw.layer.liu_miao.name'),
    );
    const layer = resolution.ok ? resolution.layer : null;
    return {
      entry: item,
      resolution,
      layer,
      facts: layer ? layerFacts(flow, layer) : null,
      shapes: layer ? arrowShapes(layer.index, layer.landings) : [],
      slices,
    };
  }

  /** The payload for the picture of the view (the natal chart alone when the layer does not exist). */
  payloadOf(view: LayerView) {
    const flow = this.head;
    if (!flow) return undefined;
    return scenePayload(flow, view.entry, view.layer);
  }

  get blocked(): ViewPlan['blocked'] {
    return this.plan.blocked;
  }

  /** The reason the view cannot run, in words (`BIRTH_TIME_UNKNOWN` for a chart without a 时辰); undefined when it can. */
  blockedText(): string | undefined {
    const b = this.blocked;
    if (!b) return undefined;
    const facts = this.plan.missing.map((f) => t(FACT_KEY[f])).join(', ');
    return t(b.reasonKey, { facts });
  }

  /** The decadal unit chosen is one of the childhood years (童限), not a 大限. */
  get childhood(): boolean {
    const d = this.chain.lists.decadal?.[this.chain.selected.decadal ?? 0];
    return d?.kind === 'childhood';
  }

  /** The first line of "Options in use" the page prints, from the answer. */
  get optionsInUse() {
    const f = this.head;
    if (!f) return undefined;
    return {
      options: f.options,
      school: f.chart_data?.school ?? null,
      pack: f.chart_data?.pack ?? null,
      table: f.chart_data?.transformations ?? f.mutagen_table.id,
      brightness: f.chart_data?.brightness ?? null,
    };
  }

  get clockText(): string {
    const ms = this.scene.value;
    const reading = clockOf(ms, this.asOfTz);
    const text = this.unit === 'slice50s' ? reading : reading.slice(0, 16);
    return `${text.replace('T', ' ')} ${this.asOfTz}`;
  }

  // ---- what the person does ----

  /** A scrubber chose unit `index` of `level`: the instant becomes the unit's own start. */
  select(level: Level, index: number): void {
    const units = this.chain.lists[level] as readonly AnyUnit[] | undefined;
    const unit = units?.[index];
    if (!unit) return;
    this.#grabbed();
    this.scene.set(spanMs(unit).from);
    this.#changed();
  }

  /** One layer up: PageUp and PageDown move the unit above the scrubber by one. */
  selectParent(level: Level, delta: number): void {
    const above = LEVELS[LEVELS.indexOf(level) - 1];
    if (!above) return;
    const at = (this.chain.selected[above] ?? 0) + delta;
    const units = this.chain.lists[above] as readonly AnyUnit[] | undefined;
    if (units && at >= 0 && at < units.length) this.select(above, at);
  }

  /** A slice scrubber chose slice `ordinal` of its parent. */
  selectSlice(layer: 'liu_fen' | 'liu_miao', ordinal: number): void {
    const e = this.entry;
    if (!e || !this.head) return;
    const ms = startOfSlice(this.head, e, this.scene.value, this.asOfTz, layer, ordinal);
    if (ms === undefined) return;
    this.#grabbed();
    this.scene.set(ms);
    this.#changed();
  }

  setUnit(unit: Unit): void {
    this.unit = fallbackUnit(unit, this.extension);
    this.layerId = LAYER_OF_UNIT[this.unit];
    this.setPlaying(undefined);
    // Live starts when 时辰 or finer is chosen (plan 5.5): `#changed` sets the cadence from the unit.
    this.#changed();
  }

  setLayer(layer: LayerId): void {
    this.layerId = layerFallback(layer, this.extension);
    this.#changed();
  }

  setExtension(on: boolean): void {
    this.extension = on;
    this.layerId = layerFallback(this.layerId, on);
    if (!on) {
      this.unit = fallbackUnit(this.unit, false);
      if (this.playing === 'liu_fen' || this.playing === 'liu_miao') this.setPlaying(undefined);
    }
    this.#changed();
  }

  setBirth(patch: Partial<BirthInput>): void {
    // A new 时辰 replaces the clock time a loaded person came with.
    this.birth = {
      ...this.birth,
      ...patch,
      ...('shichen' in patch && !('time' in patch) ? { time: null } : {}),
    };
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

  setPlaying(level: Level | 'liu_fen' | 'liu_miao' | undefined): void {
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
    if (level === 'liu_fen' || level === 'liu_miao') {
      const cur = this.slices?.find((s) => s.layer === level);
      if (!cur || cur.ordinal + 1 >= cur.count) return false;
      this.selectSlice(level, cur.ordinal + 1);
      return true;
    }
    const units = this.chain.lists[level] as readonly AnyUnit[] | undefined;
    const at = this.chain.selected[level] ?? 0;
    if (!units || at + 1 >= units.length) return false;
    this.select(level, at + 1);
    return true;
  }

  retry(): void {
    this.error = undefined;
    this.#pump();
  }

  /** "Read the current state" and the one message after a change settles. Names, indexes and 干支 only (P2). */
  summary(): string {
    const v = this.view;
    if (!v) return t('learn.zw.say.loading');
    if (!v.layer)
      return t('learn.zw.say.outside', { layer: t(`learn.zw.layer.${this.layerId}` as never) });
    const l = v.layer;
    const home = this.head?.natal.palaces[l.index];
    return t('learn.zw.say.layer', {
      layer: t(`learn.zw.layer.${this.layerId}` as never),
      ganzhi: `${l.heavenlyStem}${l.earthlyBranch}`,
      palace: home ? `${home.heavenlyStem}${home.earthlyBranch}` : '',
      hua: l.landings.map((x) => `${x.name}`).join(' / '),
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
    const before = this.#entryAt(previous);
    const after = this.#entryAt(value);
    this.#pump();
    if (this.#destroyed) return;
    // The one polite message (plan 5.5): only when a 时辰 or a coarser layer changed (the 时辰 changes whenever a coarser layer does),
    // at most once a minute (the kit decides), never for a slice or the clock alone.
    if (before && after && before.hourly.from !== after.hourly.from)
      this.announcer.live('shichen', this.summary());
  }

  #entryAt(ms: number): ZiweiFlowItem | undefined {
    return this.#entries.find((e) => e.from <= ms && ms < e.to)?.item;
  }

  #reset(): void {
    this.#ctl.abort();
    this.#ctl = new AbortController();
    this.#entries = [];
    this.#asked.clear();
    for (const k of Object.keys(this.#lastLists)) delete this.#lastLists[k as Level];
    this.#axes.clear();
    this.head = undefined;
    this.error = undefined;
    this.outside = undefined;
    this.#version++;
    this.playing = undefined;
  }

  #restore(s: SceneState, personLoaded = false): void {
    if (s.unit) this.unit = s.unit;
    if (s.extension) this.extension = true;
    this.unit = fallbackUnit(this.unit, this.extension);
    this.layerId = isLayerId(s.layer)
      ? layerFallback(s.layer, this.extension)
      : LAYER_OF_UNIT[this.unit];
    // A loaded person's birth is never read back from a link.
    if (personLoaded) return;
    const c = s.controls ?? {};
    const date = typeof c.bd === 'number' ? formatIsoDate(c.bd) : undefined;
    if (date && /^\d{4}-/.test(date)) this.birth.date = date;
    if (typeof c.bs === 'number') this.birth.shichen = c.bs >= 12 ? null : Math.floor(c.bs);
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
    controls.bs = b.shichen ?? 12;
    controls.bg = b.gender === null ? 2 : GENDERS.indexOf(b.gender);
    if (b.place) {
      controls.blat = b.place.lat;
      controls.blon = b.place.lon;
    }
    this.#writer.update(
      {
        lab: 'ziwei',
        time:
          this.scene.mode === 'live' ? { kind: 'live' } : { kind: 'fixed', at: this.scene.value },
        unit: this.unit,
        extension: this.extension,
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
    if (this.blocked || b.shichen === null || !dateOk(b.date)) return undefined;
    return {
      chart: 'ziwei',
      birth: {
        date: b.date,
        time: b.time && timeOk(b.time) ? b.time : (SHICHEN_TIME[b.shichen] ?? '00:00'),
        tz: b.tz,
        ...(b.place ? { place: b.place } : {}),
      },
      gender: b.gender,
      as_of_tz: this.asOfTz,
    };
  }

  /** The end of the run of held items that starts at `ms` (`ms` itself when none holds it). */
  #reach(ms: number): number {
    let end = ms;
    for (let guard = 0; guard < 500; guard++) {
      const next = this.#entries.find((e) => e.from <= end && end < e.to);
      if (!next) break;
      end = next.to;
    }
    return end;
  }

  #covered(ms: number): boolean {
    return this.#entries.some((e) => e.from <= ms && ms < e.to);
  }

  /**
   * The twelve 时辰 from an instant, two hours apart: a day of live time. Where the 子 hour is two spans (the person's settings may count the
   * late 子 as the same day: 23:00 to 00:00 and 00:00 to 01:00), two hours apart would skip one of them; the instant an hour after any that
   * reads 22 or 23 is asked too, so that the window has no hole under either convention (one more item of a day, never more).
   */
  #window(from: number): number[] {
    const at = Array.from({ length: WINDOW_SHICHEN }, (_, k) => from + k * 2 * HOUR_MS);
    const extra = at
      .filter((m) => /^2[23]$/.test(clockOf(m, this.asOfTz).slice(11, 13)))
      .map((m) => m + HOUR_MS);
    return [...at, ...extra].sort((a, b) => a - b);
  }

  /** What is missing, in the order it is wanted; undefined when nothing is. */
  #nextNeed(): { at: number[] } | { axis: ZiweiAxisSpec } | undefined {
    const ms = this.scene.value;
    if (!this.#covered(ms) && !this.#asked.has(ms)) return { at: this.#window(ms) };
    const chain = this.chain;
    if (chain.missing) return { axis: chain.missing };
    // The items of the units around the selection, so that stepping never waits for the network. Asked for in a chunk, and only when
    // the units close to the selection are missing (a little behind it and a few ahead), so that stepping forward one unit at a time
    // costs one request about every nine steps, not one each.
    const finest = LEVELS[Math.min(depthOf(this.unit), LEVELS.length) - 1];
    const list = finest ? (chain.lists[finest] as readonly AnyUnit[] | undefined) : undefined;
    if (list && finest) {
      const at = chain.selected[finest] ?? 0;
      // A live clock only looks ahead, and the window below keeps it covered: no chunk of its own.
      const live = this.scene.mode === 'live' && this.scene.cadence !== 'none';
      const missing = (from: number, to: number) =>
        list
          .slice(Math.max(0, from), Math.max(0, to) + 1)
          .map((u) => spanMs(u).from)
          .filter((m) => !this.#covered(m) && !this.#asked.has(m));
      // The slices step inside one 时辰, which a held item already covers: they need no neighbours (the next 时辰 is asked for when reached).
      const slices = this.unit === 'slice10m' || this.unit === 'slice50s';
      if (!live && !slices && missing(at - NEAR_BEHIND, at + NEAR_AHEAD).length > 0) {
        const want = missing(at - BEHIND, at + AHEAD);
        if (want.length) return { at: want.slice(0, MAX_AT) };
      }
    }
    // Live: renew the window while the held items still cover the next four hours.
    if (this.scene.mode === 'live' && this.scene.cadence !== 'none') {
      const end = this.#reach(ms);
      if (end - ms < AHEAD_MS && !this.#asked.has(end)) return { at: this.#window(end) };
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
        const body: LearnFlowBody =
          'at' in need
            ? { ...base, at: need.at.map((m) => toOffsetTimestamp(m, this.asOfTz)) }
            : { ...base, axis: need.axis };
        if ('at' in need) {
          this.requests.items++;
          for (const m of need.at) this.#asked.add(m);
        } else this.requests.axis++;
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
        if ('flow' in result) this.#takeItems(result.flow);
        else if ('axis' in need) this.#takeAxis(need, result.axis);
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

  #takeItems(flow: ZiweiFlow): void {
    if (!this.head) this.head = { ...flow, items: [] };
    const ms = this.scene.value;
    for (const item of flow.items) {
      const from = epochMs(item.hourly.from);
      if (this.#entries.some((e) => e.from === from)) continue;
      this.#entries.push({ from, to: epochMs(item.hourly.to), item });
    }
    this.#entries.sort((a, b) => a.from - b.from);
    // A long live session drops what is far behind the clock; a hand on the controls keeps what it asked for (the units around the
    // selection are asked for once and never again), up to a cap that drops the entries farthest from the instant.
    if (this.scene.mode === 'live')
      this.#entries = this.#entries.filter((e) => e.to > ms - KEEP_MS);
    if (this.#entries.length > MAX_HELD) {
      const near = [...this.#entries].sort((a, b) => Math.abs(a.from - ms) - Math.abs(b.from - ms));
      this.#entries = near.slice(0, MAX_HELD).sort((a, b) => a.from - b.from);
      for (const gone of near.slice(MAX_HELD)) this.#asked.delete(gone.from);
    }
    this.#version++;
  }

  #takeAxis(need: { axis: ZiweiAxisSpec }, axis: ZiweiAxis): void {
    this.#axes.set(specKey(need.axis), axis);
    this.#lastLists[axis.layer as Level] = axis.units as readonly AnyUnit[];
    this.#version++;
    this.#checkRange();
  }

  /** When the clock lies outside the chart's years the stack starts at the nearest end, and says so. */
  #checkRange(): void {
    const decadal = this.#axes.get(specKey({ layer: 'decadal' }));
    const units =
      decadal && 'units' in decadal ? (decadal.units as { from: string; to: string }[]) : undefined;
    const first = units?.[0];
    const last = units?.[units.length - 1];
    if (!units || !first || !last) return;
    const ms = this.scene.value;
    if (covers(units, ms)) return;
    const before = ms < epochMs(first.from);
    this.outside = before ? 'before' : 'after';
    const target = before ? epochMs(first.from) : epochMs(last.from);
    this.scene.set(target);
    this.#writeFragment();
  }
}

export type { Gender };
export { BIRTH_YEAR_MAX, BIRTH_YEAR_MIN, UNIT_OF_LAYER };
