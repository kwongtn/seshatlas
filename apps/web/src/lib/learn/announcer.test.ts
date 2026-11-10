// The live region policy (plan 5.5, 7): one message per settle, at most one per 60 s for live ticks, none for a slice or a
// minute, and the "read the current state" hook on demand.
import { describe, expect, it } from 'vitest';
import { Announcer, LIVE_ANNOUNCE_GAP_MS } from './announcer.svelte.js';
import { FakeClock } from './fake-clock.js';

const make = () => {
  const clock = new FakeClock(1_800_000_000_000);
  return { clock, announcer: new Announcer(clock) };
};

describe('Announcer', () => {
  it('a settle gives its message once', () => {
    const { announcer } = make();
    announcer.settled('Ascendant 12 degrees Cancer 34 minutes');
    expect(announcer.message).toBe('Ascendant 12 degrees Cancer 34 minutes');
    expect(announcer.spoken).toEqual({ settle: 1, live: 0, read: 0 });
  });

  it('at most one live message per 60 seconds', () => {
    const { clock, announcer } = make();
    expect(announcer.live('shichen', 'first')).toBe(true);
    for (let i = 0; i < 59; i++) {
      clock.advance(1000);
      expect(announcer.live('shichen', `again ${i}`), `after ${i + 1} s`).toBe(false);
    }
    expect(announcer.message).toBe('first');
    clock.advance(1000);
    expect(announcer.live('day', 'second')).toBe(true);
    expect(announcer.message).toBe('second');
    expect(announcer.spoken.live).toBe(2);
    expect(LIVE_ANNOUNCE_GAP_MS).toBe(60_000);
  });

  it('a layer change over a day of live ticks gives at most one message a minute', () => {
    const { clock, announcer } = make();
    let said = 0;
    for (let s = 0; s < 24 * 3600; s += 5) {
      if (announcer.live('shichen', `tick ${s}`)) said++;
      clock.advance(5000);
    }
    expect(said).toBeLessThanOrEqual(24 * 60);
    expect(said).toBe(24 * 60);
  });

  it('is silent for the 10-minute and 50-second slices and for a Western minute change', () => {
    const { announcer } = make();
    expect(announcer.live('slice10m', 'a slice')).toBe(false);
    expect(announcer.live('slice50s', 'a slice')).toBe(false);
    expect(announcer.live('minute', 'a minute')).toBe(false);
    expect(announcer.message).toBe('');
    expect(announcer.spoken).toEqual({ settle: 0, live: 0, read: 0 });
    // A refused slice does not start the 60 s wait.
    expect(announcer.live('shichen', 'a double-hour')).toBe(true);
  });

  it('a clock set back does not silence the region for an hour', () => {
    const { clock, announcer } = make();
    announcer.live('shichen', 'one');
    clock.setWall(clock.wall - 3600_000);
    expect(announcer.live('shichen', 'two')).toBe(true);
  });

  it('read-the-current-state speaks on demand, outside the live limit', () => {
    const { announcer } = make();
    announcer.live('shichen', 'live');
    announcer.read('summary');
    expect(announcer.message).toBe('summary');
    announcer.read('summary');
    expect(announcer.spoken.read).toBe(2);
    const seq = announcer.seq;
    announcer.read('summary');
    expect(announcer.seq).toBe(seq + 1); // the same sentence is a new message
  });

  it('a settle is not held back by a live message', () => {
    const { announcer } = make();
    announcer.live('shichen', 'live');
    announcer.settled('settled');
    expect(announcer.message).toBe('settled');
  });

  it('clear empties the region', () => {
    const { announcer } = make();
    announcer.settled('x');
    announcer.clear();
    expect(announcer.message).toBe('');
  });
});
