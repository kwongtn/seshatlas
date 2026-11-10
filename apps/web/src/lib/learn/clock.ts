// The clock service (M8.5 plan 5.5). Everything in the learners' section that needs the time asks a `Clock`, so a test
// can drive it and a guard can check that nothing else reads the real one: `realClock` below is the ONLY reader of the
// system time in this folder (clock-guard.test.ts scans the sources and fails otherwise).

export interface Clock {
  /** Epoch milliseconds, the instant. Never a zone: the zone only ever enters when a caller formats the value. */
  now(): number;
  /** Runs `fn` once after `ms` milliseconds of real time; the returned function cancels it. */
  after(ms: number, fn: () => void): () => void;
}

export const realClock: Clock = {
  now: () => Date.now(),
  after(ms, fn) {
    const id = setTimeout(fn, Math.max(0, ms));
    return () => clearTimeout(id);
  },
};

/**
 * The viewer's IANA zone, read once from the browser to pick a default. It is never used for arithmetic and never sent
 * anywhere (P7). There is no geolocation API in this section, ever.
 */
export function viewerZone(): string | undefined {
  if (!read) {
    try {
      read = { zone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined };
    } catch {
      read = { zone: undefined };
    }
  }
  return read.zone;
}
let read: { zone: string | undefined } | undefined;
