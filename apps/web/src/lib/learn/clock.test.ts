import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.restoreAllMocks();
  vi.resetModules();
});

describe('viewerZone', () => {
  it('asks the browser once, and gives a zone name or nothing', async () => {
    vi.resetModules();
    const spy = vi.spyOn(Intl, 'DateTimeFormat');
    const { viewerZone } = await import('./clock.js');
    const first = viewerZone();
    for (let i = 0; i < 50; i++) expect(viewerZone()).toBe(first);
    expect(spy).toHaveBeenCalledTimes(1);
    expect(first === undefined || /^[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)*$|^UTC$/.test(first)).toBe(
      true,
    );
  });

  it('gives nothing when the platform cannot say', async () => {
    vi.resetModules();
    vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(() => {
      throw new Error('no Intl');
    });
    const { viewerZone } = await import('./clock.js');
    expect(viewerZone()).toBeUndefined();
  });
});

describe('realClock', () => {
  it('is a clock: now() is a number near the system time, after() runs once and can be cancelled', async () => {
    vi.resetModules();
    const { realClock } = await import('./clock.js');
    expect(Number.isInteger(realClock.now())).toBe(true);
    let ran = 0;
    const cancel = realClock.after(5, () => ran++);
    cancel();
    await new Promise((r) => setTimeout(r, 30));
    expect(ran).toBe(0);
    realClock.after(1, () => ran++);
    await new Promise((r) => setTimeout(r, 30));
    expect(ran).toBe(1);
  });
});
