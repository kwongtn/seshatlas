import { describe, expect, it, vi } from 'vitest';
import { FakeClock } from './fake-clock.js';
import { createSettle, SETTLE_MS } from './settle.js';

describe('settle', () => {
  it('calls back once, after the quiet period, with the last value', () => {
    const clock = new FakeClock();
    const onSettle = vi.fn();
    const settle = createSettle(clock, onSettle);
    for (let i = 1; i <= 60; i++) {
      settle.change(i);
      clock.advance(16); // a drag: about 60 changes a second
    }
    expect(onSettle).not.toHaveBeenCalled();
    expect(settle.waiting).toBe(true);
    clock.advance(SETTLE_MS - 16 - 1);
    expect(onSettle).not.toHaveBeenCalled();
    clock.advance(1);
    expect(onSettle).toHaveBeenCalledTimes(1);
    expect(onSettle).toHaveBeenCalledWith(60);
    expect(settle.waiting).toBe(false);
    clock.advance(10_000);
    expect(onSettle).toHaveBeenCalledTimes(1);
  });

  it('a new change cancels the wait and starts it again', () => {
    const clock = new FakeClock();
    const onSettle = vi.fn();
    const settle = createSettle(clock, onSettle);
    settle.change('a');
    clock.advance(200);
    settle.change('b');
    clock.advance(200);
    expect(onSettle).not.toHaveBeenCalled();
    clock.advance(50);
    expect(onSettle).toHaveBeenCalledExactlyOnceWith('b');
    expect(clock.pending).toBe(0);
  });

  it('runs again for a later burst', () => {
    const clock = new FakeClock();
    const onSettle = vi.fn();
    const settle = createSettle(clock, onSettle, 100);
    settle.change(1);
    clock.advance(100);
    settle.change(2);
    clock.advance(100);
    expect(onSettle.mock.calls).toEqual([[1], [2]]);
  });

  it('cancel drops a waiting callback; flush runs it now', () => {
    const clock = new FakeClock();
    const onSettle = vi.fn();
    const settle = createSettle(clock, onSettle);
    settle.change(1);
    settle.cancel();
    clock.advance(1000);
    expect(onSettle).not.toHaveBeenCalled();
    expect(clock.pending).toBe(0);
    settle.change(2);
    settle.flush();
    expect(onSettle).toHaveBeenCalledExactlyOnceWith(2);
    clock.advance(1000);
    expect(onSettle).toHaveBeenCalledTimes(1);
    settle.flush(); // nothing waiting
    expect(onSettle).toHaveBeenCalledTimes(1);
  });
});
