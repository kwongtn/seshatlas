// What a sky window must cover is what `westernFacts` asks the backend for, and the years it serves are the years the chart serves.
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendBody } from './ephemeris.js';
import { getEphemerisBackend, setEphemerisBackend } from './ephemeris.js';
import { WESTERN_SPAN_MS, westernBackendBodies, westernFacts } from './western.js';

afterEach(() => setEphemerisBackend(null));

/** The bodies `westernFacts` asks for, with a backend that answers nothing. */
function asked(opts: Parameters<typeof westernFacts>[1]): BackendBody[] {
  const seen: BackendBody[] = [];
  const base = getEphemerisBackend();
  setEphemerisBackend({
    ...base,
    body: ({ body }) => {
      seen.push(body);
      return { ok: false, reason: 'unsupported' };
    },
  });
  westernFacts({ occurred_at: '2025-03-01T08:00:00Z', tz: 'UTC' }, opts);
  return [...new Set(seen)];
}

describe('westernBackendBodies', () => {
  it.each([
    ['the defaults', {}],
    ['mean node and mean Lilith', { node: 'mean', lilith: 'mean' }],
    ['true Lilith and Chiron', { lilith: 'true', extra_bodies: ['chiron'] }],
    ['every extra body', { extra_bodies: ['chiron', 'ceres', 'pallas', 'juno', 'vesta'] }],
  ] as const)('%s: the same bodies the chart reads', (_name, opts) => {
    expect(westernBackendBodies(opts).sort()).toEqual(asked(opts).sort());
  });

  it("a bad option is the chart's own typed error", () => {
    expect(() => westernBackendBodies({ extra_bodies: ['pholus'] })).toThrow(/extra_bodies/);
  });
});

describe('WESTERN_SPAN_MS', () => {
  it('is the span the chart refuses outside of: 1000-01-01 included, 3001-01-01 excluded', () => {
    const at = (ms: number) => ({ occurred_at: new Date(ms).toISOString(), tz: 'UTC' });
    expect(() => westernFacts(at(WESTERN_SPAN_MS.from))).not.toThrow();
    expect(() => westernFacts(at(WESTERN_SPAN_MS.to - 1000))).not.toThrow();
    expect(() => westernFacts(at(WESTERN_SPAN_MS.from - 1000))).toThrow(/1000 to 3000/);
    expect(() => westernFacts(at(WESTERN_SPAN_MS.to))).toThrow(/1000 to 3000/);
  });
});
