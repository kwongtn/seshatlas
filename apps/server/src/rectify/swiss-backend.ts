// MRE R2a: the Swiss Ephemeris inside a job worker. A worker thread has its own copy of core's ephemeris registry (the boot-time
// `initEphemeris` of the main thread does not reach it), so the worker registers the backend itself, and only for a job that needs it.
import { setEphemerisBackend } from '@seshatlas/core';

/** Registers the Swiss backend in THIS thread. False when the native module will not load: the job is then `UNAVAILABLE`, never run on Moshier. */
export async function installSwissBackend(ephemerisDirs: readonly string[]): Promise<boolean> {
  try {
    const { createSwissBackend } = await import('../ephemeris/swiss.js');
    setEphemerisBackend(await createSwissBackend({ ephemerisDirs }));
    return true;
  } catch {
    return false;
  }
}
