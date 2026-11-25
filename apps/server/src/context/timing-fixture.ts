// Shared set-up of the MM.4a server tests (timing-*.test.ts): Swiss Ephemeris in its built-in Moshier mode (the houses and the Ascendant
// exist), one person born at a test place, and the timing view switched on through the settings route as a person does. All birth data
// are test values, never a real person.
import type { ChartSettingsView, EntityTiming, EntityView } from '@seshatlas/core';
import { setEphemerisBackend } from '@seshatlas/core';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';

/** Fixture birth B of docs/handoffs/mm-4a-status.md section 5: 1990-06-15 12:00 UT at lat 51.5, lon 0 (Ascendant 175.42 degrees, Virgo). */
export const B = {
  calendar: 'solar',
  datetime: '1990-06-15T12:00:00+00:00',
  tz: 'UTC',
  time_known: 'exact',
  location: { lat: 51.5, lon: 0 },
} as const;

export interface Fixture {
  s: TestServer;
  c: TestClient;
  entityId: string;
  close: () => Promise<void>;
}

/** A server on the Swiss backend, a signed-in owner whose chart exports leave unredacted, and one entity born as B. The switch is OFF. */
export async function openFixture(env: Record<string, string> = {}): Promise<Fixture> {
  setEphemerisBackend(await createSwissBackend({}));
  const s = await testServer(env);
  const c = s.client;
  await c.setup();
  const cur = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', { ...doc, redaction_defaults: { clipboard: 'none', file: 'none' } }),
  );
  const entityId = await addPerson(c, 'Tim Timing', B);
  return {
    s,
    c,
    entityId,
    close: async () => {
      setEphemerisBackend(null);
      await s.close();
    },
  };
}

export async function addPerson(c: TestClient, name: string, birth: unknown): Promise<string> {
  return (
    await c.ok<EntityView>(
      c.post('/api/entities', { type: 'person', name, gender: 'female', birth }),
      201,
    )
  ).id;
}

/** Sets (or, with null, clears) keys of the `western_timing` group the way the Charts form does. */
export const setTiming = (c: TestClient, group: Record<string, unknown>) =>
  c.ok<ChartSettingsView>(c.patch('/api/settings/charts', { western_timing: group }));
export const switchOn = (c: TestClient) => setTiming(c, { enabled: true });
export const switchOff = (c: TestClient) => setTiming(c, { enabled: null });

export type Query = Record<string, string | number | undefined>;
export const timingPath = (entityId: string, q: Query) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined) p.set(k, String(v));
  return `/api/entities/${entityId}/charts/timing?${p}`;
};

/** The view, as the owner's page asks for it. */
export async function timing(
  f: Pick<Fixture, 'c' | 'entityId'>,
  q: Query,
  entityId = f.entityId,
): Promise<EntityTiming> {
  return f.c.ok<EntityTiming>(f.c.get(timingPath(entityId, q)));
}

/** The payload of a computed view; fails the test with the typed state otherwise. */
export async function computed(f: Pick<Fixture, 'c' | 'entityId'>, q: Query) {
  const r = await timing(f, q);
  if (r.status !== 'ok') throw new Error(`not computable: ${r.code} ${r.message}`);
  return r;
}

/** The parts of a payload that the tests read. */
export interface Payload {
  as_of: string;
  options: Record<string, unknown>;
  labels: Record<string, unknown>;
  transit: unknown[];
  transit_unavailable: unknown[];
  transit_to_natal: unknown;
  natal: {
    status: string;
    at: string;
    bodies: {
      body: string;
      longitude: number;
      sign: string;
      retrograde: boolean;
      house?: number;
    }[];
    angles: { body: string; longitude: number; sign: string; house?: number }[];
    houses: { status: string; cusps?: { sign: string; longitude: number }[] };
    aspects: unknown[];
  };
  technique: {
    technique: string;
    target: string;
    instant: string | null;
    options: Record<string, unknown>;
    passes?: {
      body: string;
      list: { n: number; instant: string; direction: string }[];
      chosen: number;
    };
    arc?: { kind: string; degrees: number };
    profection?: { age: number; house: number; sign: string; ruler: string };
  };
}
export const payloadOf = (r: EntityTiming) =>
  (r.status === 'ok' ? r.payload : null) as unknown as Payload;

/** `longitude` (rounded to 0.01 in the payload) of a body or angle of the payload's chart. */
export const lon = (p: Payload, id: string) =>
  [...p.natal.bodies, ...p.natal.angles].find((x) => x.body === id)?.longitude as number;
