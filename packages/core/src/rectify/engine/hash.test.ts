import { describe, expect, it } from 'vitest';
import { intIn, mulberry32 } from '../testing/prng.js';
import { type DeriveInput, GOLDEN_SEED } from '../types.js';
import { answered, clock, inert, inputOf, settingsOf, yearPillar } from './e2a.fixtures.js';
import { canonicalJson, deriveInputHash } from './hash.js';

const moon = answered({ kind: 'sign', sign: 4 });
const clone = (i: DeriveInput): DeriveInput => structuredClone(i);
const soft = (over: Parameters<typeof inputOf>[0] = {}) =>
  inputOf({ stage: 'soft', technique_ids: ['transit'], ...over });
const window12 = {
  id: '1-2',
  start: 1,
  end: 2,
  variants: [{ civil: 'tz', school: 'common', gender: 'female' as const, place: 'p1' }],
  local: [],
  supported_by: [],
};

describe('canonicalJson', () => {
  it('sorts keys, drops undefined properties and has no whitespace', () => {
    expect(canonicalJson({ b: 1, a: [2, { d: undefined, c: 'x' }, undefined], é: null })).toBe(
      '{"a":[2,{"c":"x"},null],"b":1,"é":null}',
    );
    expect(canonicalJson('a"b')).toBe('"a\\"b"');
    expect(canonicalJson(undefined)).toBe('null');
  });

  it('is independent of key order, to any depth (seeded)', () => {
    const next = mulberry32(GOLDEN_SEED);
    const keys = ['k0', 'k1', 'k2', 'k3', 'k4', 'k5'];
    const make = (order: string[]) =>
      Object.fromEntries(
        order.map((k) => [k, Object.fromEntries(order.map((j) => [j, `${k}${j}`]))]),
      );
    const base = canonicalJson(make(keys));
    for (let n = 0; n < 20; n++) {
      const order = [...keys];
      for (let i = order.length - 1; i > 0; i--) {
        const j = intIn(next, 0, i);
        [order[i], order[j]] = [order[j] as string, order[i] as string];
      }
      expect(canonicalJson(make(order))).toBe(base);
    }
  });
});

type Change = [string, (i: DeriveInput) => void];

describe('deriveInputHash', () => {
  const base = inputOf();
  const h0 = deriveInputHash(base);

  it('is a sha256 hex that survives a JSON round trip and does not depend on answer key order', () => {
    expect(h0).toMatch(/^[0-9a-f]{64}$/);
    expect(deriveInputHash(JSON.parse(JSON.stringify(base)))).toBe(h0);
    const a = inputOf({ answers: { clock: answered(clock), year_pillar: answered(yearPillar) } });
    const b = inputOf({ answers: { year_pillar: answered(yearPillar), clock: answered(clock) } });
    expect(deriveInputHash(a)).toBe(deriveInputHash(b));
  });

  // Each row changes one field of the payload of contracts 4.9 and says whether the hash must move.
  const moves: Change[] = [
    [
      'engine_version',
      (i) => {
        i.engine_version = '9.9.9';
      },
    ],
    [
      'settings.range',
      (i) => {
        i.settings.range = { from: '1980-01-01', to: '1990-12-31', entered_as: 'solar' };
      },
    ],
    [
      'settings.range entered_as',
      (i) => {
        if (i.settings.range) i.settings.range.entered_as = 'lunar';
      },
    ],
    [
      'settings.places',
      (i) => {
        if (i.settings.places[0]) i.settings.places[0].lat = 4;
      },
    ],
    [
      'settings.gender',
      (i) => {
        i.settings.gender = 'male';
      },
    ],
    [
      'settings.civil',
      (i) => {
        i.settings.civil.push({ id: 'm', kind: 'manual_offset', minutes: 480 });
      },
    ],
    [
      'settings.schools',
      (i) => {
        if (i.settings.schools[0]) i.settings.schools[0].true_solar_time = true;
      },
    ],
    [
      'settings.ignored_answers',
      (i) => {
        i.settings.ignored_answers.push('clock');
      },
    ],
    [
      'answer value',
      (i) => {
        i.answers.clock = answered({ kind: 'clock', from: '08:00', to: '11:00' });
      },
    ],
    [
      'answer precision',
      (i) => {
        i.answers.clock = answered(clock, { precision: '15min' });
      },
    ],
    [
      'answer confidence',
      (i) => {
        i.answers.clock = answered(clock, { confidence: 'think_so' });
      },
    ],
    [
      'a new answer',
      (i) => {
        i.answers.moon = moon;
      },
    ],
    [
      'pack.ref',
      (i) => {
        i.pack.ref = 'rectification-test@1.0.1';
      },
    ],
    [
      'pack.hash',
      (i) => {
        i.pack.hash = 'fedcba9876543210';
      },
    ],
    [
      'tz segments',
      (i) => {
        i.tz.places.p1 = [{ from: 0, to: 10, offset_s: 28_800 }];
      },
    ],
    [
      'capabilities used',
      (i) => {
        i.capabilities = i.capabilities.filter((c) => c !== 'civil.tz');
      },
    ],
  ];
  const stays: Change[] = [
    [
      'tz.source',
      (i) => {
        i.tz.source = { kind: 'browser', data_version: '2025b', hash: 'a'.repeat(64) };
      },
    ],
    [
      'settings.tz_source',
      (i) => {
        i.settings.tz_source = { kind: 'manual' };
      },
    ],
    [
      'settings.runner_order',
      (i) => {
        i.settings.runner_order = ['server'];
      },
    ],
    [
      'settings.soft (hard stage)',
      (i) => {
        i.settings.soft = { enabled: true, techniques: ['transit'] };
      },
    ],
    [
      'settings.max_charts (hard stage)',
      (i) => {
        i.settings.max_charts = 1;
      },
    ],
    [
      'limits',
      (i) => {
        i.limits.max_charts = 3;
      },
    ],
    [
      'answered_at',
      (i) => {
        if (i.answers.clock) i.answers.clock.answered_at = '2027-01-01T00:00:00+08:00';
      },
    ],
    [
      'answer history',
      (i) => {
        i.answers.clock?.history.push({
          state: 'skipped',
          answered_at: '2026-01-01T00:00:00+08:00',
        });
      },
    ],
    [
      'a skipped answer',
      (i) => {
        i.answers.moon = inert('skipped');
      },
    ],
    [
      'an unknown answer',
      (i) => {
        i.answers.hour = inert('unknown');
      },
    ],
    [
      'a declined answer',
      (i) => {
        i.answers.dark = inert('declined');
      },
    ],
    [
      'a cleared answer',
      (i) => {
        i.answers.asc = inert('cleared');
      },
    ],
    [
      'windows (hard stage)',
      (i) => {
        i.windows = [];
      },
    ],
    [
      'technique_ids (hard stage)',
      (i) => {
        i.technique_ids = ['transit'];
      },
    ],
    [
      'pack questions',
      (i) => {
        i.pack.questions.pop();
      },
    ],
    [
      'pack name',
      (i) => {
        i.pack.name = { en: 'other' };
      },
    ],
    [
      'a capability no answer uses',
      (i) => {
        i.capabilities.push('ephemeris.swiss');
      },
    ],
  ];

  it.each(moves)('moves with %s', (_name, change) => {
    const i = clone(base);
    change(i);
    expect(deriveInputHash(i)).not.toBe(h0);
  });

  it.each(stays)('stays the same with %s', (_name, change) => {
    const i = clone(base);
    change(i);
    expect(deriveInputHash(i)).toBe(h0);
  });

  it('the ignored list is a set: its order does not matter', () => {
    const sorted = inputOf({ settings: settingsOf({ ignored_answers: ['clock', 'hour'] }) });
    const reversed = inputOf({ settings: settingsOf({ ignored_answers: ['hour', 'clock'] }) });
    expect(deriveInputHash(sorted)).toBe(deriveInputHash(reversed));
  });

  it('the browser and the server give one hash while only shared capabilities are used', () => {
    const a = inputOf({ runner: 'browser-worker' });
    const b = inputOf({ runner: 'server' });
    expect(a.capabilities).not.toEqual(b.capabilities);
    expect(deriveInputHash(a)).toBe(deriveInputHash(b));
  });

  describe('the soft stage', () => {
    const s0 = deriveInputHash(soft());
    const softMoves: Change[] = [
      [
        'settings.soft',
        (i) => {
          i.settings.soft = { enabled: true, techniques: ['transit'] };
        },
      ],
      [
        'settings.max_charts',
        (i) => {
          i.settings.max_charts = 1;
        },
      ],
      [
        'technique_ids',
        (i) => {
          i.technique_ids = ['transit', 'ziwei_flow'];
        },
      ],
      [
        'windows',
        (i) => {
          i.windows = [window12];
        },
      ],
      [
        'stage',
        (i) => {
          i.stage = 'hard';
        },
      ],
    ];
    it.each(softMoves)('moves with %s', (_name, change) => {
      const i = clone(soft());
      change(i);
      expect(deriveInputHash(i)).not.toBe(s0);
    });

    it('does not depend on the order of technique ids or window ids', () => {
      const a = soft({ technique_ids: ['transit', 'ziwei_flow'] });
      const b = soft({ technique_ids: ['ziwei_flow', 'transit'] });
      expect(deriveInputHash(a)).toBe(deriveInputHash(b));
      const w2 = { ...window12, id: '3-4' };
      const c = soft();
      const d = soft();
      c.windows = [window12, w2];
      d.windows = [w2, window12];
      expect(deriveInputHash(c)).toBe(deriveInputHash(d));
    });

    it('one technique run with ephemeris.astronomy and with ephemeris.swiss never share a hash', () => {
      const browser = soft({ runner: 'browser-worker' });
      const server = soft({ runner: 'server' });
      expect(deriveInputHash(browser)).not.toBe(deriveInputHash(server));
    });
  });
});
