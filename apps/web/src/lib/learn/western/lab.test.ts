import type { SkyWindowRequest } from '@seshatlas/core';
import { afterEach, describe, expect, it } from 'vitest';
import { dayNumber } from '../axis-format.js';
import { DATE_MAX } from '../sandbox.js';
import { decodeScene } from '../scene-fragment.js';
import { BOUNDS, type WesternLab } from './lab.svelte.js';
import { exactAnswer, flush, makeLab, NOON } from './lab-harness.js';
import { fixture } from './test-fixtures.js';
import type { FetchResult, WindowFetcher } from './window-client.js';

const open: WesternLab[] = [];
const start = async (over: Parameters<typeof makeLab>[0] = {}) => {
  const h = makeLab(over);
  open.push(h.lab);
  h.lab.start();
  await h.settleAll();
  return h;
};
afterEach(() => {
  for (const l of open.splice(0)) l.destroy();
});

describe('opening the lab', () => {
  it('opens live at now, asks for ONE time window, and draws the chart from it', async () => {
    const { lab, server } = await start();
    expect(lab.scene.mode).toBe('live');
    expect(lab.scene.value).toBe(NOON);
    expect(server.count('time')).toBe(1);
    expect(server.count('exact')).toBe(0);
    expect(lab.wheel?.payload.natal?.status).toBe('ok');
    expect(lab.committed?.ms).toBe(NOON); // the committed chart is the one the lab opened on
    expect(lab.isExact).toBe(false);
    expect(lab.loading).toBe(false);
    // the request is what the plan says: bodies and houses, the place, the person's house system, no steps
    const req = server.sent[0]?.req;
    expect(req).toMatchObject({
      series: ['bodies', 'houses'],
      place: { lat: 49, lon: 12 },
      span_s: 36 * 3600,
    });
    expect(Object.keys(req ?? {})).not.toContain('step_s');
    expect(Object.keys(req ?? {})).not.toContain('tz');
  });

  it('the clock of the place is derived from the instant: Berlin is an hour ahead in March', async () => {
    const { lab } = await start();
    expect([lab.civil.hour, lab.civil.minute]).toEqual([13, 0]);
    expect(lab.day).toBe(dayNumber(2026, 3, 1));
  });
});

describe('live ticks make no server call', () => {
  it('one hour of minute ticks: one window, no exact request, no latitude or date window', async () => {
    const { lab, clock, server, settleAll } = await start();
    const before = lab.view?.readout.bodies.find((b) => b.id === 'asc')?.lon;
    for (let i = 0; i < 60; i++) {
      clock.advance(60_000);
      await settleAll(2);
    }
    expect(lab.scene.value).toBe(NOON + 3_600_000);
    expect(server.sent.length).toBeLessThanOrEqual(2);
    expect(server.count('exact')).toBe(0);
    expect(server.count('latitude')).toBe(0);
    expect(server.count('date')).toBe(0);
    const after = lab.view?.readout.bodies.find((b) => b.id === 'asc')?.lon as number;
    expect(Math.abs(((after - (before as number) + 540) % 360) - 180)).toBeGreaterThan(10); // the Ascendant swept about 15 degrees
    expect(lab.isExact).toBe(false); // the readout says "interpolated"
  });

  it('a hidden tab ticks nothing and asks for nothing', async () => {
    const { lab, clock, visibility, server, settleAll } = await start();
    visibility.set(true);
    clock.advance(10 * 60_000);
    await settleAll();
    expect(lab.scene.value).toBe(NOON);
    expect(server.sent.length).toBe(1);
  });
});

describe('moving a control', () => {
  it('grabbing makes the scene manual at the value it has, holds the wheel bare, and settles 250 ms after the last move', async () => {
    const { lab, clock, settleAll } = await start();
    lab.grab('time');
    lab.setMinutes(lab.minutes + 10);
    expect(lab.scene.mode).toBe('manual');
    expect(lab.held).toBe(true);
    expect(lab.moving).toBe(true);
    await settleAll();
    expect(lab.scene.value).toBe(NOON + 600_000);
    clock.advance(200);
    expect(lab.held).toBe(true);
    clock.advance(60);
    expect(lab.held).toBe(false);
  });

  it('on settle ONE exact request replaces the interpolated numbers (an exact tick) and nothing else is sent meanwhile', async () => {
    const { lab, clock, server, settleAll } = await start();
    lab.grab('time');
    lab.setMinutes(13 * 60 + 10);
    lab.setMinutes(13 * 60 + 11);
    lab.setMinutes(13 * 60); // back to the instant of the recorded exact answer
    await settleAll();
    expect(server.count('exact')).toBe(0);
    clock.advance(260);
    await settleAll();
    expect(server.count('exact')).toBe(1);
    expect(server.sent.at(-1)?.req).toMatchObject({ exact: true, place: { lat: 49, lon: 12 } });
    expect(lab.isExact).toBe(true);
    // the numbers of the readout are now the server's own, to the second
    const asc = lab.view?.readout.bodies.find((b) => b.id === 'asc');
    expect(asc?.dms.seconds).toBeGreaterThanOrEqual(0);
  });

  it('a hold that goes on keeps the wheel bare and sends no exact request', async () => {
    const { lab, clock, server, settleAll } = await start();
    lab.grab('time');
    for (let i = 1; i <= 40; i++) {
      lab.setMinutes(13 * 60 + i);
      clock.advance(30);
      await settleAll(1);
    }
    expect(lab.held).toBe(true);
    expect(server.count('exact')).toBe(0);
    clock.advance(260);
    await settleAll();
    expect(lab.held).toBe(false);
    expect(server.count('exact')).toBe(1);
  });

  it('the text twin of the ghost reads to the second from the unrounded longitudes', async () => {
    const { lab, clock, settleAll } = await start();
    lab.grab('time');
    lab.setMinutes(13 * 60 + 30);
    clock.advance(260);
    await settleAll();
    const sun = lab.view?.moved.find((m) => m.body === 'sun');
    expect(sun?.exactSeconds).toBe(true);
    expect(sun?.arc?.sign).toBe(1); // the Sun moves forward
    const asc = lab.view?.moved.find((m) => m.body === 'asc');
    expect((asc?.arc?.degrees ?? 0) + (asc?.arc?.minutes ?? 0) / 60).toBeGreaterThan(5); // half an hour is about 7 degrees of Ascendant
    lab.setGhost(false);
    clock.advance(260);
    lab.grab('time');
    lab.setMinutes(13 * 60 + 31);
    await settleAll();
    expect(lab.view?.moved).toEqual([]);
  });

  it('committing a chart moves the ghost to it', async () => {
    const { lab, clock, settleAll } = await start();
    lab.grab('time');
    lab.setMinutes(13 * 60 + 30);
    clock.advance(260);
    await settleAll();
    expect(lab.committed?.ms).toBe(NOON);
    lab.commit();
    expect(lab.committed?.ms).toBe(NOON + 30 * 60_000);
  });
});

describe("the person's own chart settings", () => {
  it('start the house system, and the orb preset and the minor aspects reach the chart', async () => {
    const { lab, server } = await start({
      chartSettings: () => ({ house_system: 'koch', minor_aspects: true }),
    });
    expect(lab.system).toBe('koch');
    expect(server.sent[0]?.req.options).toEqual({ house_system: 'koch' });
    expect(lab.wheel?.payload.options.minor_aspects).toBe(true);
    expect(lab.wheel?.payload.options.houses).toBe('koch');
  });

  it('a preset the built-in data does not have is left out, not an error', async () => {
    const { lab } = await start({
      chartSettings: () => ({ orb_preset: 'from-a-pack', orbs: { nonsense: 3 } }),
    });
    expect(lab.failure).toBeUndefined();
    expect(lab.wheel?.payload.natal?.status).toBe('ok');
  });
});

describe('the other controls', () => {
  it('the latitude slider is served by a latitude window up to 60 degrees, and by the exact route beyond', async () => {
    const { lab, clock, server, settleAll } = await start();
    lab.grab('lat');
    lab.setLat(55);
    await settleAll();
    expect(server.count('latitude')).toBe(1);
    expect(lab.loading).toBe(false);
    expect(lab.wheel?.payload.natal?.status === 'ok' && lab.wheel.payload.natal.houses.status).toBe(
      'ok',
    );
    lab.setLat(55.5);
    lab.setLat(56);
    await settleAll();
    expect(server.count('latitude')).toBe(1); // inside the same window: no new request
    lab.setLat(70);
    await settleAll();
    expect(server.sent.at(-1)?.req.exact).toBe(true);
    clock.advance(300);
    await settleAll();
  });

  it('a place change that the held window cannot serve asks for another time window once the control is released', async () => {
    const { lab, clock, server, settleAll } = await start();
    lab.grab('lat');
    lab.setLat(52);
    clock.advance(300);
    await settleAll(10);
    expect(
      server.sent.some(
        ({ req }) => !req.exact && (req.axis ?? 'time') === 'time' && req.place?.lat === 52,
      ),
    ).toBe(true);
  });

  it('the house system is a new window (the numbers of another system are not an interpolation of this one)', async () => {
    const { lab, server, settleAll } = await start();
    lab.setSystem('koch');
    await settleAll();
    expect(server.sent.at(-1)?.req.options).toEqual({ house_system: 'koch' });
  });

  it('only the date known: noon, no place, no houses, and the request has no place', async () => {
    const { lab, server, settleAll } = await start();
    lab.setTimeKnown(false);
    await settleAll();
    const n = lab.wheel?.payload.natal;
    expect(n?.status === 'ok' && n.houses.status).toBe('unavailable');
    expect(lab.civil.minutes).toBe(13 * 60); // the scene time is kept; the chart is read at noon of its day
    expect(lab.instant).toBe(Date.UTC(2026, 2, 1, 11));
    expect(server.sent.at(-1)?.req.place).toBeUndefined();
  });

  it('only the date known: the Moon is given as a range over the civil day, and no sidereal time without a place', async () => {
    const { lab, settleAll } = await start();
    expect(lab.view?.ramc).toBeGreaterThan(0); // a place: the sidereal time is shown
    expect(lab.view?.moonBand).toBeUndefined();
    lab.setZone('UTC'); // the recorded window starts at 00:00 UTC: the whole civil day of the scene is inside it
    lab.setTimeKnown(false);
    await settleAll();
    expect(lab.view?.ramc).toBeUndefined();
    const band = lab.view?.moonBand;
    expect(band?.span).toBeGreaterThan(11); // the Moon moves about 12 to 15 degrees in a day
    expect(band?.span).toBeLessThan(16);
  });

  it('a new zone keeps the clock reading and moves the instant; a what-if offset does too', async () => {
    const { lab } = await start();
    const clockReading = [lab.civil.day, lab.civil.minutes];
    lab.setZone('Asia/Kuala_Lumpur');
    expect([lab.civil.day, lab.civil.minutes]).toEqual(clockReading);
    expect(lab.scene.value).toBe(Date.UTC(2026, 2, 1, 5));
    lab.setWhatIf(true);
    expect(lab.offsetH).toBe(8);
    expect(lab.scene.value).toBe(Date.UTC(2026, 2, 1, 5)); // switching on moves nothing
    lab.setOffsetH(0);
    expect([lab.civil.day, lab.civil.minutes]).toEqual(clockReading);
    expect(lab.scene.value).toBe(Date.UTC(2026, 2, 1, 13));
  });

  it('a gap in the clock is read after the gap, and the lab says so', async () => {
    const { lab } = await start();
    lab.setDay(dayNumber(2026, 3, 29));
    lab.setMinutes(2 * 60 + 30);
    expect(lab.clockIssue).toBe('gap');
    expect(lab.civil.minutes).toBe(3 * 60 + 30);
  });
});

describe('failures are said in words and the last chart stays', () => {
  it('offline: the exact request fails and is said so, the interpolated chart stays, nothing is sent in a loop', async () => {
    let down = false;
    const { lab, clock, server, settleAll } = await start({
      answer: () => (down ? { ok: false, error: { kind: 'offline' } } : undefined),
    });
    down = true;
    lab.grab('time');
    lab.setMinutes(13 * 60 + 5);
    clock.advance(260);
    await settleAll();
    expect(lab.error).toEqual({ kind: 'offline' });
    expect(lab.wheel?.payload.natal?.status).toBe('ok');
    expect(lab.isExact).toBe(false);
    const n = server.sent.length;
    await settleAll(8);
    clock.advance(1000);
    await settleAll(8);
    expect(server.sent.length).toBe(n); // the same refusal is not sent again for a while
    down = false;
    lab.retry();
    await settleAll();
    expect(lab.error).toBeUndefined();
    expect(lab.isExact).toBe(true);
  });

  it('a date the lab has no window for while offline keeps the last chart on screen and says why', async () => {
    let down = false;
    const { lab, clock, settleAll } = await start({
      answer: () => (down ? { ok: false, error: { kind: 'offline' } } : undefined),
    });
    const drawn = lab.wheel?.payload.as_of;
    down = true;
    lab.grab('date');
    lab.setDay(lab.day + 400);
    clock.advance(300);
    await settleAll();
    expect(lab.error).toEqual({ kind: 'offline' });
    expect(lab.wheel?.payload.as_of).toBe(drawn);
    expect(lab.loading).toBe(true);
  });

  it('429: waits as long as the server said, then asks once more', async () => {
    let limited = true;
    const { lab, clock, server, settleAll } = await start({
      start: NOON,
      answer: (req) =>
        req.exact && limited
          ? { ok: false, error: { kind: 'rate_limited', retryAfterS: 3 } }
          : undefined,
    });
    lab.grab('time');
    lab.setMinutes(13 * 60 + 5);
    clock.advance(260);
    await settleAll();
    expect(lab.error).toEqual({ kind: 'rate_limited', retryAfterS: 3 });
    const sent = server.count('exact');
    clock.advance(2900);
    await settleAll();
    expect(server.count('exact')).toBe(sent);
    limited = false;
    clock.advance(200);
    await settleAll();
    expect(server.count('exact')).toBe(sent + 1);
  });

  it('a request that is no longer needed is aborted (one in flight)', async () => {
    const { lab, frames, server, settleAll } = await start();
    lab.grab('date');
    lab.setDay(lab.day + 400);
    frames.run(2);
    expect(server.sent.at(-1)?.req.axis).toBe('date');
    const first = server.sent.at(-1);
    lab.setDay(lab.day + 4000);
    frames.run(2);
    expect(first?.signal.aborted).toBe(true);
    await settleAll(1);
    expect(server.sent.filter((s) => !s.signal.aborted).length).toBeLessThanOrEqual(2);
  });
});

describe('a held key that outruns the server', () => {
  it('keeps the request on its way while the cursor stays inside it: nothing is aborted and asked again at every press', async () => {
    const pending: {
      req: SkyWindowRequest;
      signal: AbortSignal;
      resolve: (r: FetchResult) => void;
    }[] = [];
    const fetcher: WindowFetcher = (req, signal) =>
      new Promise((resolve) => pending.push({ req, signal, resolve }));
    const { lab, frames, settleAll } = makeLab({ fetch: fetcher });
    open.push(lab);
    lab.start();
    frames.run();
    await flush();
    pending[0]?.resolve({ ok: true, window: fixture('sandbox-time').window });
    await settleAll();
    lab.grab('date');
    for (let i = 0; i < 30; i++) {
      lab.setDay(lab.day + 1);
      frames.run(2);
      await flush();
    }
    const dates = pending.filter((p) => p.req.axis === 'date');
    expect(dates).toHaveLength(1);
    expect(dates[0]?.signal.aborted).toBe(false);
    expect(pending.filter((p) => p.signal.aborted)).toHaveLength(0);
    // when it lands, the chart is drawn from it
    dates[0]?.resolve({ ok: true, window: fixture('sandbox-date').window });
    await settleAll();
    expect(lab.loading).toBe(false);
  });
});

describe('the scene in the URL fragment', () => {
  it('a live scene writes the live flag, once; a stop writes the instant after Follow now is left', async () => {
    const written: string[] = [];
    const { lab, clock, settleAll } = await start({ writeFragment: (h) => written.push(h) });
    lab.grab('time');
    lab.setMinutes(13 * 60 + 5);
    clock.advance(260);
    await settleAll();
    const s = decodeScene(written.at(-1) ?? '', BOUNDS);
    expect(s).toMatchObject({
      lab: 'western',
      time: { kind: 'fixed', at: NOON + 300_000 },
      zone: 'Europe/Berlin',
    });
    expect(s?.controls).toMatchObject({ lat: 49, lon: 12, hs: 0 });
    expect(written.at(-1)).not.toMatch(/place|birth|name|geo/);
  });

  it('opens from a fragment: the instant, the zone, the controls and the ghost switch', async () => {
    const hash =
      '#s=1&lab=western&mode=chart&at=1772366400000&zone=Asia%2FTokyo&c.lat=35.5&c.lon=139&c.hs=2&c.ghost=0';
    const { lab } = await start({ hash });
    expect(lab.scene.mode).toBe('manual');
    expect(lab.scene.value).toBe(1772366400000);
    expect([lab.zoneId, lab.lat, lab.lon, lab.system, lab.ghostOn]).toEqual([
      'Asia/Tokyo',
      35.5,
      139,
      'whole-sign',
      false,
    ]);
  });

  it('an instant outside the days that are computed is moved to the nearest one, and says so', async () => {
    const hash = `#s=1&lab=western&at=${Date.UTC(3000, 11, 31, 20)}`;
    const { lab, server } = await start({ hash });
    expect(lab.clamped).toBe(true);
    expect(lab.day).toBe(DATE_MAX);
    expect(
      server.sent.every(
        ({ req }) => Date.parse(req.from) + (req.span_s ?? 0) * 1000 < Date.UTC(3001, 0, 1),
      ),
    ).toBe(true);
  });

  it('a fragment of another lab, or none, leaves the sandbox defaults', async () => {
    for (const hash of ['', '#s=1&lab=ziwei&c.lat=10', '#nonsense']) {
      const { lab } = await start({ hash });
      expect([lab.lat, lab.lon, lab.scene.mode]).toEqual([49, 12, 'live']);
    }
  });
});

describe('one polite message per stop, never per frame or per tick', () => {
  it('a stop speaks once; live minute ticks never speak', async () => {
    const { lab, clock, settleAll } = await start();
    lab.say = (c) => `asc ${c.asc?.degrees}`;
    for (let i = 0; i < 5; i++) {
      clock.advance(60_000);
      await settleAll(2);
    }
    expect(lab.announcer.spoken.settle + lab.announcer.spoken.live).toBe(0);
    lab.grab('time');
    for (let i = 1; i <= 20; i++) {
      lab.setMinutes(13 * 60 + i);
      clock.advance(20);
      await settleAll(1);
    }
    expect(lab.announcer.spoken.settle).toBe(0);
    clock.advance(260);
    await settleAll();
    expect(lab.announcer.spoken.settle).toBe(1);
  });
});

describe('changed cells', () => {
  it('are marked on a stop and fade away; above two a second they are not marked', async () => {
    const { lab, clock, settleAll } = await start();
    lab.grab('time');
    lab.setMinutes(13 * 60 + 60);
    clock.advance(260);
    await settleAll();
    expect(lab.changed.size).toBeGreaterThan(0);
    clock.advance(1000);
    expect(lab.changed.size).toBe(0);
    // four stops in about a second: at most two are marked
    let marks = 0;
    for (let i = 0; i < 4; i++) {
      const before = lab.changed;
      lab.grab('time');
      lab.setMinutes(15 * 60 + i * 60);
      clock.advance(260);
      await settleAll();
      if (lab.changed !== before && lab.changed.size) marks++;
    }
    expect(marks).toBeLessThanOrEqual(2);
  });

  it('stay marked under reduced motion (no fade) until the next stop', async () => {
    const { lab, clock, settleAll } = await start({ motion: { reduced: true } as never });
    lab.grab('time');
    lab.setMinutes(13 * 60 + 60);
    clock.advance(260);
    await settleAll();
    expect(lab.changed.size).toBeGreaterThan(0);
    clock.advance(5000);
    expect(lab.changed.size).toBeGreaterThan(0);
  });
});

describe('a loaded person (the shell reads a stored birth into memory)', () => {
  // 13:00 on the Berlin clock is the instant of the recorded windows, so the fixtures answer.
  const BIRTH = {
    date: '2026-03-01',
    minutes: 13 * 60,
    zone: 'Europe/Berlin',
    place: { lat: 49, lon: 12 },
  };

  it('opens manual at the birth instant, on the birth clock and place, and asks the server for the exact numbers once', async () => {
    const { lab, server } = await start({ birth: BIRTH });
    expect(lab.scene.mode).toBe('manual');
    expect(lab.scene.value).toBe(NOON);
    expect(lab.zoneId).toBe('Europe/Berlin');
    expect([lab.civil.hour, lab.civil.minute]).toEqual([13, 0]);
    expect(lab.timeKnown).toBe(true);
    expect(lab.placeKnown).toBe(true);
    expect([lab.lat, lab.lon]).toEqual([49, 12]);
    expect(server.count('exact')).toBe(1);
    expect(lab.isExact).toBe(true);
    expect(lab.wheel?.payload.natal?.status).toBe('ok');
  });

  it('the fragment carries no instant, no control and no zone: the birth is nowhere in the URL', async () => {
    const written: string[] = [];
    const { lab, settleAll } = await start({
      birth: { ...BIRTH, place: { lat: 13.4567, lon: 101.7654 } },
      writeFragment: (h) => written.push(h),
    });
    lab.setLat(14.25);
    lab.setZone('Asia/Tokyo');
    lab.setGhost(false);
    await settleAll();
    expect(written.length).toBeGreaterThan(0);
    for (const h of written) {
      expect(h, h).toBe(`#s=1&lab=western&mode=chart`);
      expect(h).not.toMatch(/at=|c\.|zone|13\.4567|101\.7654|1772/);
    }
  });

  it('a link in the address is not read back when a person is loaded', async () => {
    const hash =
      '#s=1&lab=western&mode=chart&at=1000000000000&zone=Asia/Tokyo&c.lat=10&c.lon=20&c.known=0';
    const { lab } = await start({ birth: BIRTH, hash });
    expect(lab.zoneId).toBe('Europe/Berlin');
    expect([lab.lat, lab.lon]).toEqual([49, 12]);
    expect(lab.timeKnown).toBe(true);
    expect(lab.scene.value).toBe(NOON);
  });

  it('a date only is read at noon on the birth clock with no place: planets only, and the request says so', async () => {
    const { lab, server } = await start({ birth: { ...BIRTH, minutes: null } });
    expect(lab.timeKnown).toBe(false);
    expect(lab.civil.day).toBe(dayNumber(2026, 3, 1));
    expect(server.sent.every(({ req }) => !req.series.includes('houses') && !req.place)).toBe(true);
    expect(lab.wheel?.payload.natal?.status).toBe('ok');
  });

  it('a time without a place keeps the time and draws planets only: no houses are asked for', async () => {
    const { lab, server } = await start({ birth: { ...BIRTH, place: null } });
    expect(lab.timeKnown).toBe(true);
    expect(lab.placeKnown).toBe(false);
    expect([lab.civil.hour, lab.civil.minute]).toEqual([13, 0]);
    expect(server.sent.length).toBeGreaterThan(0);
    expect(server.sent.every(({ req }) => !req.series.includes('houses') && !req.place)).toBe(true);
    expect(lab.view?.ramc).toBeUndefined();
  });

  it('a latitude beyond the slider is moved to the nearest end, not refused', async () => {
    const { lab } = await start({ birth: { ...BIRTH, place: { lat: 89.9, lon: -179.99 } } });
    expect([lab.lat, lab.lon]).toEqual([89, -179.99]);
  });
});

describe('the browser and the server on the offset of the zone', () => {
  // March 1st in Berlin is UTC+1 (3600 s). The exact answer says what the server's own tz data gives at the instant.
  const serverSays =
    (utc_offset_s: number, tz = 'Europe/Berlin') =>
    (req: SkyWindowRequest): FetchResult | undefined =>
      req.exact
        ? {
            ok: true,
            window: { ...exactAnswer(req), tz, offsets: [{ from_jd: 0, utc_offset_s }] },
          }
        : undefined;

  it('the exact request carries the zone of the place, and no other request does', async () => {
    const { server } = await start({
      answer: serverSays(3600),
      hash: `#s=1&lab=western&at=${NOON}`,
    });
    expect(server.sent.filter(({ req }) => req.exact).map(({ req }) => req.tz)).toEqual([
      'Europe/Berlin',
    ]);
    expect(
      server.sent.filter(({ req }) => !req.exact).every(({ req }) => req.tz === undefined),
    ).toBe(true);
  });

  it('the same offset is no note', async () => {
    const { lab } = await start({ answer: serverSays(3600), hash: `#s=1&lab=western&at=${NOON}` });
    expect(lab.isExact).toBe(true);
    expect(lab.zoneClash).toBeUndefined();
  });

  it('another offset from the server is one note with both numbers, and it goes when the clock is a fixed offset', async () => {
    const { lab, settleAll } = await start({
      answer: serverSays(7200),
      hash: `#s=1&lab=western&at=${NOON}`,
    });
    expect(lab.isExact).toBe(true);
    expect(lab.zoneClash).toEqual({ browser: 3600, server: 7200 });
    lab.setWhatIf(true);
    await settleAll();
    expect(lab.zoneClash).toBeUndefined();
  });

  it('an answer for another zone is not compared with this one', async () => {
    const { lab } = await start({
      answer: serverSays(7200, 'Asia/Tokyo'),
      hash: `#s=1&lab=western&at=${NOON}`,
    });
    expect(lab.isExact).toBe(true);
    expect(lab.zoneClash).toBeUndefined();
  });
});
