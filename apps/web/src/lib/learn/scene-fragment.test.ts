// The fragment (`#s=...`): round trips, the live flag versus a frozen instant, hostile and truncated input, and no way to
// write a real person's birth data.
import { describe, expect, it, vi } from 'vitest';
import {
  createFragmentWriter,
  decodeScene,
  encodeScene,
  FRAGMENT_VERSION,
  freezeScene,
  MAX_CONTROLS,
  MAX_FRAGMENT,
  MAX_INSTANT,
  MIN_INSTANT,
  type SceneState,
} from './scene-fragment.js';

const MANUAL: SceneState = {
  lab: 'ziwei',
  mode: 'periods',
  time: { kind: 'fixed', at: 1_700_000_000_000 },
  zone: 'Asia/Kuala_Lumpur',
  unit: 'shichen',
  extension: true,
  controls: { lat: 51.5074, lon: -0.1278, houseSystem: 2 },
  layer: 'liunian',
  lesson: 'lesson-3',
  step: 4,
};

describe('round trips', () => {
  it('a manual scene comes back as it went (the instant is written)', () => {
    const hash = encodeScene(MANUAL);
    expect(hash.startsWith(`#s=${FRAGMENT_VERSION}&`)).toBe(true);
    expect(hash).toContain('at=1700000000000');
    expect(hash).not.toContain('live');
    expect(decodeScene(hash)).toEqual(MANUAL);
  });

  it('the fragment is read with or without the leading #', () => {
    expect(decodeScene(encodeScene(MANUAL).slice(1))).toEqual(MANUAL);
  });

  it("a live scene writes a flag and no instant; the link opens live at the recipient's now", () => {
    const live: SceneState = {
      lab: 'western',
      mode: 'sky',
      time: { kind: 'live' },
      controls: { lat: 3.1 },
    };
    const hash = encodeScene(live);
    expect(hash).toContain('live=1');
    expect(hash).not.toContain('&at=');
    expect(decodeScene(hash)).toEqual(live);
  });

  it('freezing this moment turns the flag into the instant', () => {
    const live: SceneState = { lab: 'western', time: { kind: 'live' } };
    const frozen = freezeScene(live, 1_600_000_000_000);
    expect(frozen.time).toEqual({ kind: 'fixed', at: 1_600_000_000_000 });
    const hash = encodeScene(frozen);
    expect(hash).toContain('&at=1600000000000');
    expect(hash).not.toContain('live');
    expect(decodeScene(hash)?.time).toEqual({ kind: 'fixed', at: 1_600_000_000_000 });
  });

  it('writes the same text for the same state (stable key order)', () => {
    const a = encodeScene({ lab: 'western', controls: { b: 2, a: 1 } });
    const b = encodeScene({ lab: 'western', controls: { a: 1, b: 2 } });
    expect(a).toBe(b);
  });

  it('a scene with only a lab round trips', () => {
    expect(decodeScene(encodeScene({ lab: 'western' }))).toEqual({ lab: 'western' });
  });

  it('negative and fractional control values and the far instants keep their value', () => {
    const state: SceneState = {
      lab: 'western',
      time: { kind: 'fixed', at: MIN_INSTANT },
      controls: { lon: -179.999999, offset: -12.5 },
    };
    expect(decodeScene(encodeScene(state))).toEqual(state);
    expect(
      decodeScene(encodeScene({ lab: 'western', time: { kind: 'fixed', at: MAX_INSTANT } }))?.time,
    ).toEqual({
      kind: 'fixed',
      at: MAX_INSTANT,
    });
  });
});

describe('lessons are never live', () => {
  it('a lesson scene refuses the live flag on write and on read', () => {
    const hash = encodeScene({ lab: 'western', time: { kind: 'live' }, lesson: 'l1', step: 2 });
    expect(hash).not.toContain('live');
    expect(decodeScene('#s=1&lab=western&lesson=l1&step=2&live=1')?.time).toBeUndefined();
    expect(decodeScene('#s=1&lab=western&lesson=l1&step=2&at=1700000000000')?.time).toEqual({
      kind: 'fixed',
      at: 1_700_000_000_000,
    });
  });

  it('a step without a lesson is dropped', () => {
    expect(decodeScene('#s=1&lab=western&step=3')?.step).toBeUndefined();
    expect(encodeScene({ lab: 'western', step: 3 })).not.toContain('step');
  });
});

describe('a real person is never encodable', () => {
  it('the state has no field for birth data, and extra fields are not written', () => {
    const sneaky = {
      lab: 'western',
      birth: { date: '1990-05-17', time: '08:30', place: 'Springfield' },
      name: 'Alex Example',
      entity_id: 'e-123',
    } as unknown as SceneState;
    const hash = encodeScene(sneaky);
    expect(hash).toBe('#s=1&lab=western');
    expect(hash).not.toMatch(/1990|08|Springfield|Alex|e-123|birth|name|entity/);
  });

  it('with a person loaded no control value, no zone and no fixed instant is written', () => {
    const hash = encodeScene(MANUAL, { personLoaded: true });
    expect(hash).not.toMatch(/c\.|lat|lon|zone|Kuala|at=|1700000000000/);
    expect(decodeScene(hash)?.time).toBeUndefined();
    // a live scene keeps its flag: it names no instant
    expect(
      decodeScene(encodeScene({ lab: 'western', time: { kind: 'live' } }, { personLoaded: true }))
        ?.time,
    ).toEqual({ kind: 'live' });
    expect(decodeScene(hash)?.controls).toBeUndefined();
    expect(decodeScene(hash)?.zone).toBeUndefined();
    expect(decodeScene(hash)?.lab).toBe('ziwei');
  });

  it('a fragment that carries birth-like keys reads back without them', () => {
    const state = decodeScene(
      '#s=1&lab=western&birth=1990-05-17&name=Alex&place=Springfield&lat=51.5&email=a%40b.c',
    );
    expect(state).toEqual({ lab: 'western' });
  });
});

describe('hostile, truncated and old fragments never crash and never leak', () => {
  it.each([
    ['empty', ''],
    ['only a hash', '#'],
    ['not ours', '#help'],
    ['no version', '#lab=western'],
    ['old version', '#s=0&lab=western'],
    ['a version from the future', '#s=2&lab=western'],
    ['a text version', '#s=one&lab=western'],
    ['no lab', '#s=1&mode=sky'],
    ['a lab that is not an id', '#s=1&lab=West%20ern'],
    ['a lab with script', '#s=1&lab=%3Cscript%3Ealert(1)%3C%2Fscript%3E'],
    ['a lab with a path', '#s=1&lab=../../etc/passwd'],
    ['an upper-case lab', '#s=1&lab=Western'],
    ['a long lab', `#s=1&lab=${'a'.repeat(200)}`],
    ['truncated in a key', '#s=1&la'],
    ['truncated in a percent escape', '#s=1&lab=western&zone=Asia%2'],
    ['garbage', '#%%%%&&&===&s=1'],
  ])('%s gives undefined or an empty-ish scene, never an exception', (_, hash) => {
    expect(() => decodeScene(hash)).not.toThrow();
    const state = decodeScene(hash);
    if (state) expect(state.lab).toMatch(/^[a-z][a-z0-9_-]{0,47}$/);
  });

  it('too long a fragment is ignored whole', () => {
    expect(decodeScene(`#s=1&lab=western&layer=${'a'.repeat(MAX_FRAGMENT)}`)).toBeUndefined();
    expect(decodeScene('#s=1&lab=western'.padEnd(MAX_FRAGMENT + 1, '&'))).toBeUndefined();
  });

  it('a state too big to write falls back to the version alone, never a fragment longer than the cap', () => {
    const controls = Object.fromEntries(
      Array.from({ length: 200 }, (_, i) => [`c${'x'.repeat(20)}${i}`, 1e12 + i]),
    );
    const hash = encodeScene({ lab: 'western', controls });
    expect(hash.length).toBeLessThanOrEqual(MAX_FRAGMENT);
  });

  it('drops unknown keys and bad values, keeps the good ones', () => {
    const state = decodeScene(
      [
        '#s=1',
        'lab=western',
        'mode=sky',
        'evil=1',
        '__proto__=x',
        'u=hour',
        'x=2',
        'at=banana',
        'zone=Not%2FA_Zone',
        'layer=Bad%20Layer',
        'c.lat=51.5',
        'c.__proto__=1',
        'c.a-b=1',
        'c.big=1e99',
        'c.nan=NaN',
        'c.inf=Infinity',
        'c.hex=0x10',
      ].join('&'),
    );
    expect(state).toEqual({ lab: 'western', mode: 'sky', controls: { lat: 51.5 } });
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.getPrototypeOf(state?.controls ?? {})).toBe(Object.prototype);
  });

  it('checks the instant against the supported years', () => {
    expect(decodeScene(`#s=1&lab=western&at=${MIN_INSTANT - 1}`)?.time).toBeUndefined();
    expect(decodeScene(`#s=1&lab=western&at=${MAX_INSTANT + 1}`)?.time).toBeUndefined();
    expect(decodeScene('#s=1&lab=western&at=12.5')?.time).toBeUndefined();
    expect(decodeScene('#s=1&lab=western&at=99999999999999999999')?.time).toBeUndefined();
    expect(decodeScene(`#s=1&lab=western&at=${MIN_INSTANT}`)?.time).toEqual({
      kind: 'fixed',
      at: MIN_INSTANT,
    });
  });

  it("checks control values against the lab's bounds, and drops ids the lab does not know", () => {
    const bounds = { lat: { min: -90, max: 90 }, lon: { min: -180, max: 180 } };
    const state = decodeScene('#s=1&lab=western&c.lat=91&c.lon=-0.1&c.zzz=1', bounds);
    expect(state?.controls).toEqual({ lon: -0.1 });
    expect(decodeScene('#s=1&lab=western&c.lat=90', bounds)?.controls).toEqual({ lat: 90 });
    expect(decodeScene('#s=1&lab=western&c.lat=-90.0001', bounds)?.controls).toBeUndefined();
  });

  it('caps the number of controls and repeated keys count once', () => {
    const many = Array.from({ length: MAX_CONTROLS + 10 }, (_, i) => `c.k${i}=${i}`).join('&');
    const controls = decodeScene(`#s=1&lab=western&${many}`)?.controls ?? {};
    expect(Object.keys(controls)).toHaveLength(MAX_CONTROLS);
    expect(decodeScene('#s=1&lab=western&c.lat=1&c.lat=2')?.controls).toEqual({ lat: 1 });
  });

  it("checks the zone against the platform's zones", () => {
    expect(decodeScene('#s=1&lab=western&zone=Europe%2FLondon')?.zone).toBe('Europe/London');
    expect(decodeScene('#s=1&lab=western&zone=Mars%2FOlympus_Mons')?.zone).toBeUndefined();
    expect(decodeScene(`#s=1&lab=western&zone=${'A'.repeat(80)}`)?.zone).toBeUndefined();
    expect(decodeScene('#s=1&lab=western&zone=%3Cb%3E')?.zone).toBeUndefined();
  });

  it('writing refuses what reading would refuse', () => {
    const hash = encodeScene({
      lab: 'West ern',
      mode: 'Bad',
      zone: 'Nowhere/Land',
      unit: 'hour' as never,
      controls: { 'bad id': 1, ok: Number.NaN, fine: 3 },
      layer: 'X Y',
    });
    expect(hash).toBe('#s=1&c.fine=3');
    expect(decodeScene(hash)).toBeUndefined();
  });
});

describe('the URL is not rewritten per tick', () => {
  it('a live scene that ticks writes once, and a changed control writes again', () => {
    const write = vi.fn();
    const writer = createFragmentWriter(write);
    const live: SceneState = { lab: 'western', time: { kind: 'live' }, controls: { lat: 3.1 } };
    for (let tick = 0; tick < 120; tick++) writer.update({ ...live });
    expect(write).toHaveBeenCalledTimes(1);
    expect(write).toHaveBeenLastCalledWith(encodeScene(live));
    expect(writer.update({ ...live, controls: { lat: 3.2 } })).toBe(true);
    expect(write).toHaveBeenCalledTimes(2);
    // Freezing writes the instant once.
    expect(writer.update(freezeScene(live, 1_700_000_000_000))).toBe(true);
    expect(writer.update(freezeScene(live, 1_700_000_000_000))).toBe(false);
    expect(write).toHaveBeenCalledTimes(3);
  });
});
