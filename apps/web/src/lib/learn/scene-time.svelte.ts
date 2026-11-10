// The scene-time controller (plan 5.5): a state machine with no UI. Scene time starts at "now" and, while a time of day or
// a layer finer than a day is shown, follows the real clock (live). Grabbing any time control makes it manual at the value it
// had; `followNow` returns to live; `pause` holds it. Ticks are scheduled to the NEXT boundary computed from the clock (not a
// drifting interval), are re-synced after a sleep or a clock change, and do not run while the tab is hidden (one jump to now on
// return, no catch-up). The browser's zone never enters: the value is an instant (epoch ms).
import { untrack } from 'svelte';
import type { Clock } from './clock.js';
import { CADENCE_MS, type Cadence, cadenceOf, type Unit } from './granularity.js';
import { documentVisibility, type Visibility } from './visibility.js';

export type LiveMode = 'live' | 'manual' | 'paused';
export interface LiveLayers {
  /** The selected step unit (null or undefined: none, as in the Western lab). */
  unit?: Unit | null | undefined;
  /** A time of day is shown (the Western lab, a 时辰 or finer layer). */
  timeOfDay?: boolean | undefined;
}
/** Why the value changed: a boundary was reached, the clock jumped (sleep, set back), the tab came back, live was (re)started, the layers changed. */
export type TickReason = 'tick' | 'resync' | 'return' | 'follow' | 'configure';
export interface TickEvent {
  value: number;
  /** The previous value, so a caller can tell which layer changed. */
  previous: number;
  reason: TickReason;
}

export interface SceneTimeOptions {
  clock: Clock;
  visibility?: Visibility;
  layers?: LiveLayers;
  /** Start in this mode; the default is live (the scene opens at now). */
  mode?: LiveMode;
  /** The instant of a manual start (a shared link, a lesson); the default is now. */
  value?: number;
  onTick?: (e: TickEvent) => void;
}

export class SceneTime {
  /** The instant shown, epoch ms. */
  value = $state(0);
  mode = $state<LiveMode>('live');
  layers = $state<LiveLayers>({});
  readonly cadence: Cadence = $derived(cadenceOf(this.layers));
  /** True while a timer is armed (live, a cadence, tab visible). */
  ticking = $state(false);

  #clock: Clock;
  #vis: Visibility;
  #onTick: ((e: TickEvent) => void) | undefined;
  #cancel: (() => void) | undefined;
  #due = 0;
  #unsubscribe: () => void;

  constructor(opts: SceneTimeOptions) {
    this.#clock = opts.clock;
    this.#vis = opts.visibility ?? documentVisibility();
    this.#onTick = opts.onTick;
    this.layers = { ...opts.layers };
    this.mode = opts.mode ?? 'live';
    this.value = opts.value ?? this.#clock.now();
    this.#unsubscribe = this.#vis.subscribe(() => this.#visibilityChanged());
    this.#arm();
  }

  // ---- what the person can do ----

  /** The person took hold of a time control (slider, twin field, step, play, lesson step): manual, at the value it has. */
  grab(): void {
    untrack(() => {
      if (this.mode === 'manual') return;
      this.#disarm();
      this.mode = 'manual';
    });
  }

  /** A time control set a value: grab, then apply it. */
  set(value: number): void {
    this.grab();
    untrack(() => {
      this.value = value;
    });
  }

  /** Back to live: jump to now and follow the clock. */
  followNow(): void {
    untrack(() => {
      this.mode = 'live';
      this.#jump('follow');
      this.#arm();
    });
  }

  /** Hold the value. The same button comes back as Follow now. */
  pause(): void {
    untrack(() => {
      if (this.mode !== 'live') return;
      this.#disarm();
      this.mode = 'paused';
    });
  }

  /** Freeze this moment: live becomes a fixed instant (the value it has) before it is shared. Returns the instant. */
  freeze(): number {
    return untrack(() => {
      if (this.mode === 'live') this.#jump('follow');
      this.grab();
      return this.value;
    });
  }

  /** The layers shown changed (a unit, a time of day): the cadence follows. Live restarts from the clock. */
  configure(layers: LiveLayers): void {
    // Untracked: a lab calls this from an `$effect`, and reading the value it then writes would loop.
    untrack(() => {
      this.layers = { ...layers };
      if (this.mode !== 'live') return;
      this.#disarm();
      this.#jump('configure');
      this.#arm();
    });
  }

  destroy(): void {
    untrack(() => this.#disarm());
    this.#unsubscribe();
  }

  // ---- ticking ----

  #jump(reason: TickReason, now = this.#clock.now()): void {
    const previous = this.value;
    this.value = now;
    this.#onTick?.({ value: now, previous, reason });
  }

  #disarm(): void {
    this.#cancel?.();
    this.#cancel = undefined;
    this.ticking = false;
  }

  /** Live, a cadence, a visible tab: one timer, due at the next boundary of the cadence after the clock's own reading. */
  #arm(): void {
    this.#disarm();
    const period = CADENCE_MS[this.cadence];
    if (this.mode !== 'live' || period === 0 || this.#vis.hidden) return;
    const now = this.#clock.now();
    this.#due = (Math.floor(now / period) + 1) * period;
    this.#cancel = this.#clock.after(this.#due - now, () => this.#fire(period));
    this.ticking = true;
  }

  #fire(period: number): void {
    this.#cancel = undefined;
    this.ticking = false;
    if (this.mode !== 'live' || this.#vis.hidden) return;
    const now = this.#clock.now();
    const off = now - this.#due;
    const tolerance = Math.min(1000, period / 2);
    if (off < 0 && -off <= tolerance) {
      // A hair early (timer jitter against a clock that is not the timer's): wait the rest, no tick.
      this.#cancel = this.#clock.after(-off, () => this.#fire(period));
      this.ticking = true;
      return;
    }
    // Late by more than a tolerance (the machine slept) or early by more (the clock was set back): one resync, never a replay.
    this.#jump(off > tolerance || off < 0 ? 'resync' : 'tick', now);
    this.#arm();
  }

  #visibilityChanged(): void {
    if (this.#vis.hidden) {
      this.#disarm();
      return;
    }
    if (this.mode !== 'live') return;
    this.#jump('return');
    this.#arm();
  }
}
