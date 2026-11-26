// MM.6 (SPEC 12.12; status file sections 7.1 to 7.7), the Swiss backend through the server's own path: the pack of the
// registry, the options the settings give and `chartsAsOf`. Nothing here is a published value. The five vectors of 7.4 come
// from an MIT test file of unknown provenance ("a test vector from an MIT test file, not a published value"), the design
// instants of 7.3 and the Brussels derived items of 7.6 were computed in the evidence step ("computed, not a published
// value"). Every instant is a UTC instant, never a zone and a local time, so no engine's time-zone database is read (P3).
// A cell that differs is reported, never adjusted to pass. The data files are the bundled ones (the run of the evidence step).
import type { EntityBirth, HumanDesignPayload } from '@seshatlas/core';
import { setEphemerisBackend } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { bundledEphemerisDir } from '../ephemeris/files.js';
import { createSwissBackend } from '../ephemeris/swiss.js';
import { type TestServer, testServer } from '../test/harness.js';
import type { ChartSource } from './chart-options.js';
import { type ChartEntry, chartsAsOf, noonOf } from './charts.js';

let s: TestServer;
const SOURCE: ChartSource = {
  tz: 'UTC',
  late_zi_next_day: false,
  ui_locale: 'en',
  charts: { human_design: { enabled: true } },
};
const WHEN = { at: noonOf('2026-11-26', 'UTC'), tz: 'UTC' };

beforeAll(async () => {
  setEphemerisBackend(
    await createSwissBackend({ ephemerisDirs: [bundledEphemerisDir() as string] }),
  );
  s = await testServer();
}, 60_000);
afterAll(() => {
  setEphemerisBackend(null);
  return s.close();
});

const birthAt = (utc: string, time_known: EntityBirth['time_known'] = 'exact'): EntityBirth => ({
  datetime: utc.replace('Z', '+00:00'),
  tz: 'UTC',
  time_known,
});
const entryOf = async (
  utc: string,
  charts: ChartSource['charts'] = SOURCE.charts,
): Promise<ChartEntry> => {
  const entries = await chartsAsOf(
    s.ctx,
    { ...SOURCE, charts },
    { birth: birthAt(utc), gender: null, type: 'person', property: null, spellings: null },
    WHEN,
    { force: true },
  );
  const e = entries.find((x) => x.state.provider_id === 'human-design');
  if (!e) throw new Error('no human-design entry');
  return e;
};
const payloadOf = async (utc: string, charts?: ChartSource['charts']) => {
  const e = await entryOf(utc, charts);
  expect(e.state, utc).toMatchObject({ status: 'ok', code: null, reason: null });
  return e.snapshot?.payload as HumanDesignPayload;
};
const labels = (cells: HumanDesignPayload['birth']) =>
  cells.map((c) => `${c.gate}.${c.line}`).join(' ');

/** The order of 7.4: sun, earth, moon, north node, south node, mercury to pluto. */
const BODIES = [
  'sun',
  'earth',
  'moon',
  'north_node',
  'south_node',
  'mercury',
  'venus',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
];

// Section 7.4: gate.line of the 13 bodies at birth (P) and at the design moment (D), 130 cells in all.
const VECTORS = [
  {
    name: 'Brussels 1992-12-09 00:35 local',
    utc: '1992-12-08T23:35:00Z',
    P: '26.1 45.1 20.5 26.5 45.5 14.3 60.5 56.1 48.2 13.1 54.2 54.3 43.6',
    D: '47.3 22.3 63.4 11.5 12.5 64.5 48.5 15.2 6.2 19.6 38.5 54.2 43.2',
  },
  {
    name: 'Chicago 1969-03-11 03:00 local',
    utc: '1969-03-11T09:00:00Z',
    P: '22.4 47.4 26.5 25.3 46.3 30.4 42.6 9.1 46.5 42.4 46.5 14.5 6.2',
    D: '26.6 45.6 48.2 17.3 18.3 11.5 41.4 32.1 18.1 51.4 46.6 14.3 6.3',
  },
  {
    name: 'Los Angeles 1960-09-12 07:35 local',
    utc: '1960-09-12T14:35:00Z',
    P: '47.3 22.3 35.6 64.5 63.5 46.3 48.3 12.3 11.3 38.3 4.5 28.6 40.1',
    D: '45.6 26.6 19.1 47.3 22.3 53.1 45.3 42.4 10.2 54.2 7.6 28.5 59.4',
  },
  {
    name: 'Boise 1974-08-02 12:00 local (the IANA offset UTC-6)',
    utc: '1974-08-02T18:00:00Z',
    P: '33.3 19.3 41.4 26.2 45.2 62.5 53.1 59.4 63.6 39.4 32.4 9.2 18.1',
    D: '24.5 44.5 46.1 26.4 45.4 24.3 36.6 52.4 63.1 15.4 32.5 9.4 18.1',
  },
  {
    name: 'Warsaw 1970-06-04 04:00 local',
    utc: '1970-06-04T03:00:00Z',
    P: '35.2 5.2 35.3 37.1 40.1 23.1 39.6 15.4 50.1 2.4 18.1 14.5 6.3',
    D: '63.4 64.4 49.4 63.1 64.1 55.1 36.3 3.4 28.4 27.4 18.5 34.1 6.4',
  },
] as const;

describe('a test vector from an MIT test file, not a published value (status 7.4): 130 of 130 cells, start 302.0, true node', () => {
  it.each(VECTORS)('$name: 26 of 26 cells, gate and line', async (v) => {
    const p = await payloadOf(v.utc);
    expect(p.birth.map((c) => c.body)).toEqual(BODIES);
    expect(p.design.map((c) => c.body)).toEqual(BODIES);
    expect(labels(p.birth), 'at birth').toBe(v.P);
    expect(labels(p.design), 'at the design moment').toBe(v.D);
    expect(p.library.name).toBe('swisseph');
    expect(p.options).toEqual({ node: 'true', school: 'default' });
  });

  it('every cell of every vector is a whole cell: gate 1 to 64, line, colour, tone 1 to 6, base 1 to 5', async () => {
    for (const v of VECTORS) {
      const p = await payloadOf(v.utc);
      for (const c of [...p.birth, ...p.design]) {
        expect(c.gate).toBeGreaterThanOrEqual(1);
        expect(c.gate).toBeLessThanOrEqual(64);
        for (const k of ['line', 'colour', 'tone'] as const) {
          expect(c[k]).toBeGreaterThanOrEqual(1);
          expect(c[k]).toBeLessThanOrEqual(6);
        }
        expect(c.base).toBeGreaterThanOrEqual(1);
        expect(c.base).toBeLessThanOrEqual(5);
      }
      // The Earth and the South Node are half a wheel from the Sun and the North Node: the same line, colour, tone and base.
      for (const set of [p.birth, p.design])
        for (const [a, b] of [
          [0, 1],
          [3, 4],
        ] as const) {
          const x = set[a];
          const y = set[b];
          expect(y).toMatchObject({
            line: x?.line,
            colour: x?.colour,
            tone: x?.tone,
            base: x?.base,
          });
        }
    }
  });
});

describe('the design moment, to the millisecond (computed, not a published value; status 7.3)', () => {
  // Swiss, the data files for 1800 to 2399 and the built-in mode outside them; the two methods of the evidence step agree.
  const ROWS = [
    ['1992-12-08T23:35:00Z', '1992-09-11T15:51:17.044Z'],
    ['1990-01-03T12:00:00Z', '1989-10-08T03:53:01.601Z'],
    ['1990-07-04T12:00:00Z', '1990-04-04T07:09:56.802Z'],
    ['1990-04-20T12:00:00Z', '1990-01-22T10:36:05.594Z'], // the target longitude wraps through 0
    ['2000-01-01T12:00:00Z', '1999-10-06T01:48:52.492Z'],
    ['1000-04-30T12:00:00Z', '1000-01-31T06:16:16.971Z'], // near the lower end of the span
    ['2999-12-31T12:00:00Z', '2999-10-04T08:43:30.974Z'], // the upper end
  ] as const;

  it.each(ROWS)('born %s: the design moment is %s', async (utc, design) => {
    const p = await payloadOf(utc);
    expect(p.design_instant).toBe(design);
    const days = (Date.parse(utc) - Date.parse(p.design_instant)) / 86_400_000;
    expect(days).toBeGreaterThan(86.5); // the Sun stands 86.6 to 92.0 days behind
    expect(days).toBeLessThan(92.1);
  });
});

describe('the Brussels chart, every derived item (computed, not a published value; status 7.1, 7.2 and 7.6)', () => {
  let p: HumanDesignPayload;
  beforeAll(async () => {
    p = await payloadOf('1992-12-08T23:35:00Z');
  });

  it('the Sun at birth is 26.1.1.6.5 and at the design moment 47.3 (colour 2, tone 5, base 4)', () => {
    expect(p.birth[0]).toEqual({ body: 'sun', gate: 26, line: 1, colour: 1, tone: 6, base: 5 });
    expect(p.design[0]).toEqual({ body: 'sun', gate: 47, line: 3, colour: 2, tone: 5, base: 4 });
  });

  it('defined channels and centres, type, authority, profile, areas and the cross', () => {
    expect(p.design_instant).toBe('1992-09-11T15:51:17.044Z');
    expect(p.channels).toEqual(['11-56', '12-22', '47-64']);
    expect(p.centres).toEqual(['centre-1', 'centre-2', 'centre-3', 'centre-7']);
    expect(p.type_id).toBe('type-4');
    expect(p.authority_id).toBe('authority-1');
    expect(p.profile).toBe('1/3');
    expect(p.definition_id).toBe('definition-1');
    expect(p.cross).toEqual({ angle_id: 'angle-1', gates: [26, 45, 47, 22] });
    expect(p.approximate_time).toBe(false);
  });

  it('the payload keys are in the order of SPEC 12.12, then the flag a render needs', () => {
    expect(Object.keys(p)).toEqual([
      'design_instant',
      'birth',
      'design',
      'centres',
      'channels',
      'type_id',
      'authority_id',
      'profile',
      'definition_id',
      'cross',
      'library',
      'options',
      'pack',
      'approximate_time',
    ]);
    expect(p.pack).toMatchObject({ pack: 'human-design-default@1.0.0', school: 'default' });
    expect(p.pack.hash).toMatch(/^[0-9a-f]{8,}$/);
  });

  it('the two other schools of the built-in pack agree on this chart, and the school is recorded', async () => {
    for (const school of ['type-narrow', 'authority-by-channel']) {
      const q = await payloadOf('1992-12-08T23:35:00Z', {
        human_design: { enabled: true, school },
      });
      expect(q.pack.school).toBe(school);
      expect([q.type_id, q.authority_id], school).toEqual(['type-4', 'authority-1']);
      expect(labels(q.birth)).toBe(labels(p.birth));
    }
  });

  it('the mean node changes the node cells only, and says so in the options', async () => {
    const q = await payloadOf('1992-12-08T23:35:00Z', {
      human_design: { enabled: true, node: 'mean' },
    });
    expect(q.options.node).toBe('mean');
    // the other eleven bodies do not depend on the node
    for (const body of BODIES.filter((b) => !b.endsWith('_node'))) {
      expect(q.birth.find((c) => c.body === body)).toEqual(p.birth.find((c) => c.body === body));
      expect(q.design.find((c) => c.body === body)).toEqual(p.design.find((c) => c.body === body));
    }
    expect(q.design_instant).toBe(p.design_instant);
  });
});

describe('determinism (P3)', () => {
  it('the same inputs, options, library and pack give a byte-identical payload and text, computed twice', async () => {
    const a = await entryOf('1992-12-08T23:35:00Z');
    const b = await entryOf('1992-12-08T23:35:00Z');
    expect(a.fresh && b.fresh, 'both computed, neither read from the cache').toBe(true);
    expect(JSON.stringify(b.snapshot?.payload)).toBe(JSON.stringify(a.snapshot?.payload));
    expect(b.snapshot?.rendered_text).toEqual(a.snapshot?.rendered_text);
    expect(b.snapshot?.input_hash).toBe(a.snapshot?.input_hash);
  });

  it('the payload does not depend on the day it is read, and the input hash moves with the node and the school', async () => {
    const entry = async (charts?: ChartSource['charts'], at = WHEN.at) =>
      (
        await chartsAsOf(
          s.ctx,
          { ...SOURCE, charts: charts ?? SOURCE.charts },
          {
            birth: birthAt('1992-12-08T23:35:00Z'),
            gender: null,
            type: 'person',
            property: null,
            spellings: null,
          },
          { at, tz: 'UTC' },
        )
      ).find((x) => x.state.provider_id === 'human-design')?.snapshot;
    const base = await entry();
    expect(base?.input_hash).toBeTruthy();
    // the key head carries the as-of instant (as the other chart providers' do), the facts do not depend on it
    expect(JSON.stringify((await entry(undefined, noonOf('2031-01-02', 'UTC')))?.payload)).toBe(
      JSON.stringify(base?.payload),
    );
    expect((await entry({ human_design: { enabled: true, node: 'mean' } }))?.input_hash).not.toBe(
      base?.input_hash,
    );
    expect(
      (await entry({ human_design: { enabled: true, school: 'type-narrow' } }))?.input_hash,
    ).not.toBe(base?.input_hash);
  });
});
