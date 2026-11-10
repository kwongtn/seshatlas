// The one polite live region of a lab (plan 5.5, 7). The caller builds the sentence from catalog templates; this decides
// whether it may be spoken. A settle gives one message (never one per frame); a live tick gives at most one per 60 seconds,
// only when a 时辰 or a coarser layer changed, and never for a slice or a minute of the Western clock. Never a verdict.
import type { Clock } from './clock.js';
import { announcesLiveChange, type Unit } from './granularity.js';

export const LIVE_ANNOUNCE_GAP_MS = 60_000;

export class Announcer {
  /** What the live region says now; the sequence number makes the same sentence read again when it is asked for again. */
  message = $state('');
  seq = $state(0);
  /** How many messages were spoken, by source (a test and the "what was said" log read it). */
  spoken = $state({ settle: 0, live: 0, read: 0 });
  #clock: Clock;
  #gap: number;
  #lastLive: number | undefined;

  constructor(clock: Clock, gapMs = LIVE_ANNOUNCE_GAP_MS) {
    this.#clock = clock;
    this.#gap = gapMs;
  }

  #say(text: string, source: 'settle' | 'live' | 'read') {
    this.message = text;
    this.seq++;
    this.spoken[source]++;
  }

  /** One message after a change has settled (the person stopped dragging or typing). */
  settled(text: string): void {
    this.#say(text, 'settle');
  }

  /**
   * A live tick changed `changed` (the finest layer whose value changed; 'minute' for the clock itself). Returns whether
   * the message was spoken: no for a slice or a minute, no inside 60 s of the last live message.
   */
  live(changed: Unit | 'minute', text: string): boolean {
    if (changed === 'minute' || !announcesLiveChange(changed)) return false;
    const now = this.#clock.now();
    if (this.#lastLive !== undefined && now >= this.#lastLive && now - this.#lastLive < this.#gap)
      return false;
    this.#lastLive = now;
    this.#say(text, 'live');
    return true;
  }

  /** The "read the current state" button: spoken on demand, outside the live-tick limit. */
  read(text: string): void {
    this.#say(text, 'read');
  }

  clear(): void {
    this.message = '';
  }
}
