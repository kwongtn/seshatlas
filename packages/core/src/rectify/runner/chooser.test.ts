import { describe, expect, it } from 'vitest';
import { intIn, mulberry32, oneOf } from '../testing/prng.js';
import {
  CAPABILITY_IDS,
  type Capability,
  GOLDEN_SEED,
  QuestionId,
  RUNNER_PROVIDES,
  type RunnerKind,
} from '../types.js';
import {
  chooseRunner,
  type HardNeed,
  planDerive,
  type ServerOff,
  type TechniqueNeed,
} from './chooser.js';

const BROWSER: RunnerKind = 'browser-worker';
const SERVER: RunnerKind = 'server';
const ON: Record<RunnerKind, boolean> = { 'browser-worker': true, server: true };
const PILLARS: Capability = 'kernel.pillars';
const ANGLES: Capability = 'kernel.angles';
const ASTRO: Capability = 'ephemeris.astronomy';
const SWISS: Capability = 'ephemeris.swiss';

const PILLAR_Q: HardNeed = { question: QuestionId.parse('birth_pillar'), requires: [PILLARS] };
const MOON_Q: HardNeed = { question: QuestionId.parse('moon_sign'), requires: [ASTRO] };
const NODE_Q: HardNeed = { question: QuestionId.parse('node_sign'), requires: [SWISS] };
const YEAR_Q: HardNeed = { question: QuestionId.parse('year_range'), requires: [] };

// Columns: requires of nothing, pillars, astronomy, swiss, pillars with swiss.
const COLUMNS: (readonly Capability[])[] = [[], [PILLARS], [ASTRO], [SWISS], [PILLARS, SWISS]];

// One row per server switch and order: the runner each column gets, or the reason it is blocked.
const TABLE: [ServerOff, RunnerKind[], string[]][] = [
  [null, [BROWSER, SERVER], [BROWSER, BROWSER, BROWSER, SERVER, SERVER]],
  [
    'operator',
    [BROWSER, SERVER],
    [BROWSER, BROWSER, BROWSER, 'server_disabled_by_operator', 'server_disabled_by_operator'],
  ],
  [
    'person',
    [BROWSER, SERVER],
    [BROWSER, BROWSER, BROWSER, 'server_disabled_by_person', 'server_disabled_by_person'],
  ],
  [null, [SERVER, BROWSER], [SERVER, SERVER, SERVER, SERVER, SERVER]],
  [
    'operator',
    [SERVER, BROWSER],
    [BROWSER, BROWSER, BROWSER, 'server_disabled_by_operator', 'server_disabled_by_operator'],
  ],
  [
    'person',
    [SERVER, BROWSER],
    [BROWSER, BROWSER, BROWSER, 'server_disabled_by_person', 'server_disabled_by_person'],
  ],
  [null, [BROWSER], [BROWSER, BROWSER, BROWSER, 'no_runner_provides', 'no_runner_provides']],
  ['operator', [BROWSER], [BROWSER, BROWSER, BROWSER, 'no_runner_provides', 'no_runner_provides']],
  ['person', [BROWSER], [BROWSER, BROWSER, BROWSER, 'no_runner_provides', 'no_runner_provides']],
  [null, [SERVER], [SERVER, SERVER, SERVER, SERVER, SERVER]],
  [
    'operator',
    [SERVER],
    [
      'no_runner_provides',
      'server_disabled_by_operator',
      'server_disabled_by_operator',
      'server_disabled_by_operator',
      'server_disabled_by_operator',
    ],
  ],
  [
    'person',
    [SERVER],
    [
      'no_runner_provides',
      'server_disabled_by_person',
      'server_disabled_by_person',
      'server_disabled_by_person',
      'server_disabled_by_person',
    ],
  ],
];

describe('chooseRunner over server switch x runner order x requires', () => {
  for (const [serverOff, order, cells] of TABLE) {
    it(`switch ${serverOff ?? 'none'}, order ${order.join(' then ')}`, () => {
      COLUMNS.forEach((requires, i) => {
        const r = chooseRunner({ requires, order, available: ON, serverOff });
        expect(r.ok ? r.runner : r.reason, `requires ${requires.join(' + ') || 'nothing'}`).toBe(
          cells[i],
        );
      });
    });
  }
});

describe('chooseRunner: what blocks, and what it names', () => {
  it('names the blocked capability, not one the browser already has', () => {
    const r = chooseRunner({
      requires: [PILLARS, SWISS],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: 'operator',
    });
    expect(r).toEqual({ ok: false, requires: SWISS, reason: 'server_disabled_by_operator' });
  });

  it('uses the server when the browser is not available here', () => {
    const r = chooseRunner({
      requires: [PILLARS],
      order: [BROWSER, SERVER],
      available: { 'browser-worker': false, server: true },
      serverOff: null,
    });
    expect(r).toEqual({ ok: true, runner: SERVER });
  });

  it('with no browser and the server off, the server switch is the reason', () => {
    const r = chooseRunner({
      requires: [PILLARS],
      order: [BROWSER, SERVER],
      available: { 'browser-worker': false, server: true },
      serverOff: 'person',
    });
    expect(r).toEqual({ ok: false, requires: PILLARS, reason: 'server_disabled_by_person' });
  });

  it('a need that names nothing, with no usable runner, has no capability to name', () => {
    const r = chooseRunner({
      requires: [],
      order: [BROWSER],
      available: { 'browser-worker': false, server: true },
      serverOff: null,
    });
    expect(r).toEqual({ ok: false, requires: null, reason: 'no_runner_provides' });
  });
});

describe('planDerive: techniques', () => {
  const swissTechnique: TechniqueNeed = { id: 'transit.nodes', requires: [SWISS] };

  it('a technique that needs the Swiss ephemeris is listed unavailable when the server is off', () => {
    const plan = planDerive({
      hard: [],
      techniques: [swissTechnique],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: 'operator',
    });
    expect(plan.soft).toEqual([]);
    expect(plan.unavailable).toEqual([
      {
        what: 'technique',
        id: 'transit.nodes',
        requires: SWISS,
        reason: 'server_disabled_by_operator',
      },
    ]);
  });

  it('the same technique runs on the server when the server is on', () => {
    const plan = planDerive({
      hard: [],
      techniques: [swissTechnique],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: null,
    });
    expect(plan.soft).toEqual([{ technique: 'transit.nodes', runner: SERVER, serves: [SWISS] }]);
    expect(plan.unavailable).toEqual([]);
  });

  it('a declared alternative runs on the browser when the server is off, and says what it serves', () => {
    const plan = planDerive({
      hard: [],
      techniques: [{ ...swissTechnique, accepts: [ASTRO] }],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: 'operator',
    });
    expect(plan.soft).toEqual([{ technique: 'transit.nodes', runner: BROWSER, serves: [ASTRO] }]);
    expect(plan.unavailable).toEqual([]);
  });

  it('the first runner of the order wins, even with an alternative, over an exact runner after it', () => {
    const plan = planDerive({
      hard: [],
      techniques: [{ ...swissTechnique, accepts: [ASTRO] }],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: null,
    });
    expect(plan.soft).toEqual([{ technique: 'transit.nodes', runner: BROWSER, serves: [ASTRO] }]);
  });

  it('with the server first, the exact runner wins', () => {
    const plan = planDerive({
      hard: [],
      techniques: [{ ...swissTechnique, accepts: [ASTRO] }],
      order: [SERVER, BROWSER],
      available: ON,
      serverOff: null,
    });
    expect(plan.soft).toEqual([{ technique: 'transit.nodes', runner: SERVER, serves: [SWISS] }]);
  });

  it('an alternative replaces one required capability, the others must still be provided', () => {
    const plan = planDerive({
      hard: [],
      techniques: [{ id: 'transit.angles', requires: [ANGLES, SWISS], accepts: [ASTRO] }],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: 'operator',
    });
    expect(plan.soft).toEqual([
      { technique: 'transit.angles', runner: BROWSER, serves: [ANGLES, ASTRO] },
    ]);
  });

  it('a technique that names no requires is refused, never listed by accident', () => {
    expect(() =>
      planDerive({
        hard: [],
        techniques: [{ id: 'bad', requires: [] }],
        order: [BROWSER],
        available: ON,
        serverOff: null,
      }),
    ).toThrow(RangeError);
  });
});

describe('planDerive: hard stage', () => {
  it('runs on the browser and names the question that needs the server when it is off', () => {
    const plan = planDerive({
      hard: [PILLAR_Q, NODE_Q],
      techniques: [],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: 'operator',
    });
    expect(plan.hard).toBe(BROWSER);
    expect(plan.unavailable).toEqual([
      { what: 'question', id: 'node_sign', requires: SWISS, reason: 'server_disabled_by_operator' },
    ]);
  });

  it('runs on the server when a question needs the Swiss ephemeris and the server is on', () => {
    const plan = planDerive({
      hard: [PILLAR_Q, MOON_Q, NODE_Q],
      techniques: [],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: null,
    });
    expect(plan.hard).toBe(SERVER);
    expect(plan.unavailable).toEqual([]);
  });

  it('with no hard question the stage runs on the first usable runner', () => {
    const plan = planDerive({
      hard: [],
      techniques: [],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: null,
    });
    expect(plan.hard).toBe(BROWSER);
    expect(plan.unavailable).toEqual([]);
  });

  it('when every hard question needs the server and it is off, the stage still runs and names each question', () => {
    const plan = planDerive({
      hard: [NODE_Q],
      techniques: [],
      order: [BROWSER, SERVER],
      available: ON,
      serverOff: 'person',
    });
    expect(plan.hard).toBe(BROWSER);
    expect(plan.unavailable).toEqual([
      { what: 'question', id: 'node_sign', requires: SWISS, reason: 'server_disabled_by_person' },
    ]);
  });

  it('with no usable runner, the question is named with the switch that blocks it', () => {
    const plan = planDerive({
      hard: [PILLAR_Q],
      techniques: [],
      order: [SERVER],
      available: ON,
      serverOff: 'operator',
    });
    expect(plan.hard).toBeNull();
    expect(plan.unavailable).toEqual([
      {
        what: 'question',
        id: 'birth_pillar',
        requires: PILLARS,
        reason: 'server_disabled_by_operator',
      },
    ]);
  });

  // shortcut: a date-only question with no usable runner names no capability, so it gets no row and hard is null; the web must say that no runner is available, lift this when the contract gives a reason for the stage
  it('a date-only question with no usable runner is not listed, and hard is null', () => {
    const plan = planDerive({
      hard: [YEAR_Q],
      techniques: [],
      order: [SERVER],
      available: ON,
      serverOff: 'operator',
    });
    expect(plan.hard).toBeNull();
    expect(plan.unavailable).toEqual([]);
  });
});

describe('planDerive and chooseRunner: invariants over a seeded sweep', () => {
  it('a served need runs on the first usable runner that provides it; a blocked one names a capability no usable runner has', () => {
    const next = mulberry32(GOLDEN_SEED);
    const orders: RunnerKind[][] = [[BROWSER, SERVER], [SERVER, BROWSER], [BROWSER], [SERVER]];
    const switches: ServerOff[] = [null, 'operator', 'person'];
    for (let i = 0; i < 400; i++) {
      const order = oneOf(next, orders);
      const serverOff = oneOf(next, switches);
      const available: Record<RunnerKind, boolean> = {
        'browser-worker': intIn(next, 0, 4) > 0,
        server: intIn(next, 0, 4) > 0,
      };
      const requires = CAPABILITY_IDS.filter(() => intIn(next, 0, 2) === 0);
      const usable = order.filter((r) => available[r] && (r !== SERVER || serverOff === null));
      const firstServing = usable.find((x) =>
        requires.every((c) => RUNNER_PROVIDES[x].includes(c)),
      );
      const r = chooseRunner({ requires, order, available, serverOff });
      if (r.ok) {
        expect(r.runner).toBe(firstServing);
        continue;
      }
      expect(firstServing).toBeUndefined();
      if (r.reason !== 'no_runner_provides')
        expect(r.reason).toBe(`server_disabled_by_${serverOff}`);
      const blocked = r.requires;
      if (blocked === null) {
        expect(requires).toHaveLength(0);
      } else {
        expect(requires).toContain(blocked);
        expect(usable.some((x) => RUNNER_PROVIDES[x].includes(blocked))).toBe(false);
      }
    }
  });

  it('every hard question runs on the plan runner or is named; no technique is dropped', () => {
    const next = mulberry32(GOLDEN_SEED + 1);
    const orders: RunnerKind[][] = [[BROWSER, SERVER], [SERVER, BROWSER], [BROWSER], [SERVER]];
    const switches: ServerOff[] = [null, 'operator', 'person'];
    for (let i = 0; i < 300; i++) {
      const hard = [PILLAR_Q, MOON_Q, NODE_Q].filter(() => intIn(next, 0, 1) === 0);
      const techniques: TechniqueNeed[] = [
        {
          id: 'tech.a',
          requires: [SWISS],
          ...(intIn(next, 0, 1) === 0 ? { accepts: [ASTRO] } : {}),
        },
        { id: 'tech.b', requires: [ASTRO, ANGLES] },
      ];
      const order = oneOf(next, orders);
      const serverOff = oneOf(next, switches);
      const plan = planDerive({ hard, techniques, order, available: ON, serverOff });
      for (const q of hard) {
        if (plan.unavailable.some((u) => u.what === 'question' && u.id === q.question)) continue;
        const hardRunner = plan.hard;
        if (hardRunner === null) expect(q.requires).toHaveLength(0);
        else expect(q.requires.every((c) => RUNNER_PROVIDES[hardRunner].includes(c))).toBe(true);
      }
      for (const t of techniques) {
        const served = plan.soft.filter((s) => s.technique === t.id);
        const named = plan.unavailable.filter((u) => u.what === 'technique' && u.id === t.id);
        expect(served.length + named.length).toBe(1);
        for (const s of served)
          expect(s.serves.every((c) => RUNNER_PROVIDES[s.runner].includes(c))).toBe(true);
      }
    }
  });
});
