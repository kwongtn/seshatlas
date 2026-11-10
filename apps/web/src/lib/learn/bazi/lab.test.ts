// The state of the 八字 time stack on a fake clock and a fake server that answers with the real provider (M8.5 L6b): what is asked for and
// when, which unit holds the instant at every level, constraints between lists, the 节 month and 立春 year edges, a late 子, a birth without a
// time, the live window, play, the fragment, errors. The request counts are the contract of plan 6.5: about one window a day of live time, none
// inside one 时辰.
import { epochMs } from '@seshatlas/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadArea } from '../../i18n/index.svelte.js';
import { FakeClock } from '../fake-clock.js';
import type { BaziBirth } from '../sandbox.js';
import { manualVisibility } from '../visibility.js';
import { AHEAD_MS, BaziLab } from './lab.svelte.js';
import type { Level, Unit } from './spans.js';
import { fakeServer } from './test-data.js';

beforeAll(async () => {
  await loadArea('learn');
  await loadArea('charts');
});

const T0 = epochMs('2026-11-10T20:15:00+08:00');
const MIN = 60_000;

function open(
  opts: {
    start?: number;
    hash?: string;
    viewer?: string | undefined;
    server?: ReturnType<typeof fakeServer>;
    write?: (h: string) => void;
    birth?: BaziBirth;
  } = {},
) {
  const clock = new FakeClock(opts.start ?? T0);
  const server = opts.server ?? fakeServer();
  const visibility = manualVisibility();
  const lab = new BaziLab({
    clock,
    send: server.fetch,
    visibility,
    viewerZone: 'viewer' in opts ? opts.viewer : 'Asia/Shanghai',
    hash: opts.hash ?? '',
    ...(opts.write ? { writeFragment: opts.write } : {}),
    ...(opts.birth ? { birth: opts.birth } : {}),
  });
  return { clock, server, visibility, lab };
}
const units = (lab: BaziLab, level: Level): readonly Unit[] => lab.chain.lists[level] ?? [];
const holds = (u: Unit | undefined, ms: number) => !!u && u.from <= ms && ms < u.to;

describe('opening: day steps, the clock at now, every level holding the instant', () => {
  it('opens live at now with the day step, asks for the instant, then the lists top down, then the days around it', async () => {
    const { lab, server } = open();
    expect(lab.unit).toBe('day');
    expect(lab.layerId).toBe('liuri');
    expect(lab.scene.mode).toBe('live');
    expect(lab.scene.cadence).toBe('none'); // a day does not tick
    await lab.whenIdle();
    expect(lab.error).toBeUndefined();
    // A day step does not tick, so the first request is the one instant (a live scene would ask for a day of hours).
    expect(server.atCalls[0]).toEqual([T0]);
    // Then one list per level down to the day, each from the unit above it.
    expect(lab.requests.lists).toBe(4);
    for (const level of ['dayun', 'liunian', 'liuyue', 'liuri'] as const) {
      const at = lab.chain.selected[level];
      expect(holds(units(lab, level)[at ?? -1], T0), level).toBe(true);
    }
    expect(units(lab, 'liushi')).toHaveLength(0);
    expect(lab.entry?.liu_ri.ganzhi).toBeTruthy();
    // every request is one batch of at most 64 instants, to the flow route only, for 八字
    for (const b of server.log) {
      expect(b.chart).toBe('bazi');
      expect((b.at ?? []).length).toBeLessThanOrEqual(64);
      expect(b.axis).toBeUndefined();
    }
  });

  it('asks nothing for the 时辰 list until the step is a 时辰, and then once', async () => {
    const { lab } = open();
    await lab.whenIdle();
    const before = lab.requests.lists;
    expect(units(lab, 'liushi')).toHaveLength(0);
    lab.setUnit('shichen');
    await lab.whenIdle();
    expect(lab.requests.lists).toBe(before + 1);
    // the clock now ticks on the minute, and the cells the lists made already cover the next four hours: no window is needed yet
    expect(lab.ahead).toBeGreaterThanOrEqual(AHEAD_MS);
    expect(units(lab, 'liushi').length).toBeGreaterThanOrEqual(12);
    expect(units(lab, 'liushi').length).toBeLessThanOrEqual(13);
    expect(lab.scene.cadence).toBe('minute');
    expect(lab.scene.mode).toBe('live');
    expect(lab.layerId).toBe('liushi');
  });

  it('sends the birth as typed, the time as typed, and the as-of zone on every request', async () => {
    const { lab, server } = open({ viewer: 'America/New_York' });
    await lab.whenIdle();
    expect(lab.asOf).toBe('viewer');
    for (const b of server.log) {
      expect(b.birth).toEqual({
        date: '1990-03-15',
        time: '08:30',
        tz: 'Asia/Shanghai',
        place: { lat: 30, lon: 120 },
      });
      expect(b.gender).toBe('female');
      expect(b.as_of_tz).toBe('America/New_York');
    }
    // the first instant is written with the offset of the as-of zone
    expect((server.log[0]?.at ?? [])[0]).toMatch(/-0[45]:00$/);
  });

  it('without a viewer zone the birth zone is the clock; the choice can be changed and asks the whole stack again', async () => {
    const { lab, server } = open({ viewer: undefined });
    await lab.whenIdle();
    expect(lab.asOf).toBe('birth');
    expect(lab.asOfTz).toBe('Asia/Shanghai');
    expect(server.log[0]?.as_of_tz).toBe('Asia/Shanghai');
    const n = server.calls;
    lab.setAsOf('viewer'); // no viewer zone: nothing changes
    await lab.whenIdle();
    expect(server.calls).toBe(n);
  });
});

describe('scrubbing: each unit, and a lower list inside the unit above', () => {
  it('choosing a year moves the instant to its start; the months below are that year’s and tile it', async () => {
    const { lab } = open();
    await lab.whenIdle();
    const years = units(lab, 'liunian');
    const at = lab.chain.selected.liunian ?? 0;
    const next = years[at + 1] as Unit;
    lab.select('liunian', at + 1);
    await lab.whenIdle();
    expect(lab.scene.mode).toBe('manual');
    expect(lab.scene.value).toBe(next.from);
    expect(lab.entry?.liu_nian.year).toBe(next.year);
    const months = units(lab, 'liuyue');
    expect(months).toHaveLength(12);
    expect(months[0]?.from).toBe(next.from);
    expect(months[11]?.to).toBe(next.to);
    const days = units(lab, 'liuri');
    expect(days[0]?.from).toBeLessThanOrEqual(next.from);
    expect(days[0]?.to).toBeGreaterThan(next.from);
  });

  it('the year turns at 立春, not on 1 January: one second before it is the year before', async () => {
    const lichun = epochMs('2026-02-04T04:02:08+08:00');
    const before = open({ start: lichun - 1000 });
    const at = open({ start: lichun });
    await Promise.all([before.lab.whenIdle(), at.lab.whenIdle()]);
    expect(before.lab.entry?.liu_nian.year).toBe(2025);
    expect(at.lab.entry?.liu_nian.year).toBe(2026);
    expect(at.lab.entry?.liu_nian.from).toBe('2026-02-04T04:02:08+08:00');
    // and the list of years has the same edge, from the server, with no calendar in the browser
    const years = units(at.lab, 'liunian');
    expect(years.find((u) => u.year === 2026)?.from).toBe(lichun);
    expect(years.find((u) => u.year === 2025)?.to).toBe(lichun);
  });

  it('a month list holds its 节 day first or last: the day that holds the 节 moment is in both lists', async () => {
    const { lab } = open();
    await lab.whenIdle();
    const months = units(lab, 'liuyue');
    const at = lab.chain.selected.liuyue ?? 0;
    const month = months[at] as Unit;
    const days = units(lab, 'liuri');
    // the first day of the list begins before the month does or exactly with it; the instant of the month's start is inside it
    expect(holds(days[0], month.from)).toBe(true);
    lab.select('liuyue', at); // the month's own start
    await lab.whenIdle();
    expect(lab.scene.value).toBe(month.from);
    expect(epochMs(lab.entry?.liu_yue.from ?? '')).toBe(month.from);
    const prev = months[at - 1] as Unit;
    lab.select('liuyue', at - 1);
    await lab.whenIdle();
    expect(lab.scene.value).toBe(prev.from);
    const prevDays = units(lab, 'liuri');
    const last = prevDays[prevDays.length - 1] as Unit;
    // the last day of the earlier month is the day that holds the next month's first moment
    expect(holds(last, month.from)).toBe(true);
  });

  it('Page Up and Page Down move the unit one list up', async () => {
    const { lab } = open();
    await lab.whenIdle();
    const year = lab.chain.selected.liunian ?? 0;
    lab.selectParent('liuyue', 1);
    await lab.whenIdle();
    expect(lab.chain.selected.liunian).toBe(year + 1);
    lab.selectParent('liuyue', -1);
    await lab.whenIdle();
    expect(lab.chain.selected.liunian).toBe(year);
    lab.selectParent('dayun', 1); // the top list has nothing above it
    expect(lab.chain.selected.liunian).toBe(year);
  });

  it('the 大运 list: the stretch before the first cycle and every cycle; choosing one starts it', async () => {
    const { lab } = open();
    lab.setUnit('decade');
    await lab.whenIdle();
    const cycles = units(lab, 'dayun');
    expect(cycles[0]?.index).toBeNull();
    expect(cycles.slice(1).map((c) => c.index)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    const now = lab.chain.selected.dayun ?? 0;
    expect(cycles[now]?.index).toBe(lab.entry?.da_yun.index);
    lab.select('dayun', 1);
    await lab.whenIdle();
    expect(lab.scene.value).toBe(cycles[1]?.from);
    expect(lab.entry?.da_yun.index).toBe(0);
    // the stretch before the first cycle starts at the birth
    lab.select('dayun', 0);
    await lab.whenIdle();
    expect(lab.entry?.da_yun.index).toBeNull();
    expect(lab.phase).toBe('before_first');
    expect(lab.entry?.xiao_yun?.age).toBeLessThanOrEqual(3);
  });

  it('a stepped unit is held before it is reached: stepping through a month of days asks for about one chunk per nine steps', async () => {
    const { lab, server } = open();
    await lab.whenIdle();
    const n0 = server.calls;
    const at = lab.chain.selected.liuri ?? 0;
    const days = units(lab, 'liuri');
    for (let k = 1; k <= 6 && at + k < days.length; k++) {
      lab.select('liuri', at + k);
      expect(lab.entry, `day +${k} is held`).toBeDefined(); // no wait for the network
      await lab.whenIdle();
    }
    expect(server.calls - n0).toBeLessThanOrEqual(2);
    const flat = server.atCalls.flat();
    expect(new Set(flat).size).toBe(flat.length); // no instant asked twice
  });

  it('typing nothing a list cannot name: a unit that does not exist is not chosen', async () => {
    const { lab } = open();
    await lab.whenIdle();
    const was = lab.scene.value;
    lab.select('liunian', 999);
    expect(lab.scene.value).toBe(was);
    expect(lab.scene.mode).toBe('live');
  });
});

describe('inputs: optional, never guessed', () => {
  it('no gender: the view is blocked with its reason and nothing is asked', async () => {
    const { lab, server } = open();
    await lab.whenIdle();
    const n = server.calls;
    lab.setBirth({ gender: null });
    await lab.whenIdle();
    expect(lab.blocked?.code).toBe('NEEDS_FACTS');
    expect(lab.blockedText()).toContain('gender');
    expect(server.calls).toBe(n);
    expect(lab.head).toBeUndefined();
    lab.setBirth({ gender: 'male' });
    await lab.whenIdle();
    expect(server.calls).toBeGreaterThan(n);
    expect(lab.head?.gender_used).toBe('male');
  });

  it('a birth without a time: no hour pillar, an approximate 起运, said in words, and the request has no time', async () => {
    const { lab, server } = open();
    lab.setBirth({ time: null });
    await lab.whenIdle();
    expect(server.log.at(-1)?.birth.time).toBeUndefined();
    expect(lab.head?.birth.time_known).toBe('none');
    expect(lab.head?.pillars.hour).toBeNull();
    expect(lab.head?.da_yun.approximate).toBe(true);
    expect(lab.optionsInUse?.noTime).toBe(true);
    expect(lab.optionsInUse?.vary).toBeInstanceOf(Array);
    expect(lab.entry?.xiao_yun).toBeNull();
    expect(lab.layersShown).not.toContain('xiaoyun');
    expect(lab.error).toBeUndefined();
  });

  it('a different birth: the whole stack is asked again for that person', async () => {
    const { lab, server } = open();
    await lab.whenIdle();
    const n = server.calls;
    lab.setBirth({ date: '1984-02-04' });
    await lab.whenIdle();
    expect(server.calls).toBeGreaterThanOrEqual(n + 5);
    expect(lab.head?.pillars.year.ganzhi).toBe('癸亥');
    for (const b of server.log.slice(n)) expect(b.birth.date).toBe('1984-02-04');
  });

  it('a late 子: with the person’s option, 23:30 is already the next day', async () => {
    const plain = open({ start: epochMs('2026-11-10T23:30:00+08:00') });
    const late = open({
      start: epochMs('2026-11-10T23:30:00+08:00'),
      server: fakeServer({ late_zi_next_day: true }),
    });
    await Promise.all([plain.lab.whenIdle(), late.lab.whenIdle()]);
    expect(plain.lab.entry?.liu_ri.ganzhi).not.toBe(late.lab.entry?.liu_ri.ganzhi);
    expect(late.lab.entry?.liu_ri.from).toBe('2026-11-10T23:00:00+08:00');
    expect(plain.lab.entry?.liu_ri.to).toBe('2026-11-11T00:00:00+08:00');
    expect(late.lab.optionsInUse?.options.late_zi_next_day).toBe(true);
    // both read the 子 hour as one span
    expect(plain.lab.entry?.liu_shi.from).toBe('2026-11-10T23:00:00+08:00');
    expect(late.lab.entry?.liu_shi.to).toBe('2026-11-11T01:00:00+08:00');
  });

  it('typed errors become a message and a retry: the offline case, a refusal, and a rate limit that waits', async () => {
    const server = fakeServer();
    server.fail = () => ({ ok: false, error: { kind: 'offline' } });
    const { lab, clock } = open({ server });
    await lab.whenIdle();
    expect(lab.error).toEqual({ kind: 'offline' });
    const n = server.calls;
    server.fail = undefined;
    lab.retry();
    await lab.whenIdle();
    expect(lab.error).toBeUndefined();
    expect(server.calls).toBeGreaterThan(n);
    // 429: waits as told, once, then tries again
    const s2 = fakeServer();
    let first = true;
    s2.fail = () => {
      if (!first) return undefined;
      first = false;
      return { ok: false, error: { kind: 'rate_limited', retryAfterS: 3 } };
    };
    const b = open({ server: s2 });
    await b.lab.whenIdle();
    expect(b.lab.error?.kind).toBe('rate_limited');
    b.clock.advance(3000);
    await b.lab.whenIdle();
    expect(b.lab.error).toBeUndefined();
    expect(b.lab.head).toBeDefined();
    void clock;
  });
});

describe('live follow (plan 5.5, 6.5)', () => {
  it('opens at the day step without ticking, and starts following the clock when the 时辰 step is chosen', async () => {
    const { lab, clock } = open();
    await lab.whenIdle();
    const was = lab.scene.value;
    clock.advance(10 * MIN);
    expect(lab.scene.value).toBe(was);
    lab.setUnit('shichen');
    await lab.whenIdle();
    clock.advance(3 * MIN);
    expect(lab.scene.value).toBe(clock.wall - (clock.wall % MIN));
  });

  it('three days of ticks on the minute ask for NOTHING inside one 时辰 and for about one window a day', async () => {
    const { lab, clock, server } = open();
    lab.setUnit('shichen');
    await lab.whenIdle();
    const counts: { t: number; calls: number }[] = [];
    for (let minute = 0; minute < 3 * 24 * 60; minute++) {
      clock.advance(MIN);
      await lab.whenIdle();
      counts.push({ t: clock.wall, calls: server.calls });
    }
    const changes = counts.filter(
      (c, i) => i > 0 && c.calls !== (counts[i - 1] as { calls: number }).calls,
    );
    // Windows: the first, then one about every 20 hours; the lists: dayun, 流年, 流月, 流日, 流时 once, then a new 流时 list a day, a day list a month.
    const windows = lab.requests.cover;
    expect(windows).toBeLessThanOrEqual(1 + 4);
    expect(lab.requests.lists).toBeLessThanOrEqual(5 + 3 + 2);
    // Between two requests many minutes pass.
    const gaps = changes.map((c, i) => c.t - (i === 0 ? T0 : (changes[i - 1] as { t: number }).t));
    expect(gaps.filter((g) => g < 3 * MIN).length).toBeLessThanOrEqual(8); // the lists that follow a window or a day
    // The held items cover the next four hours at every minute.
    expect(lab.ahead).toBeGreaterThanOrEqual(AHEAD_MS - MIN);
    expect(lab.scene.value).toBe(clock.wall - (clock.wall % MIN));
  }, 180_000);

  it('one hour of ticks inside one 时辰 makes no request at all', async () => {
    const { lab, clock, server } = open({ start: epochMs('2026-11-10T19:00:30+08:00') });
    lab.setUnit('shichen');
    await lab.whenIdle();
    const n = server.calls;
    for (let i = 0; i < 59; i++) {
      clock.advance(MIN);
      await lab.whenIdle();
    }
    expect(clock.wall).toBeLessThan(epochMs('2026-11-10T21:00:00+08:00'));
    expect(server.calls).toBe(n);
  });

  it('the item is the same object inside a 时辰, so the picture is rebuilt only when a layer changes', async () => {
    const { lab, clock } = open({ start: epochMs('2026-11-10T20:00:30+08:00') });
    lab.setUnit('shichen');
    await lab.whenIdle();
    const seen = new Set<unknown>([lab.entry]);
    for (let i = 0; i < 119; i++) {
      clock.advance(MIN);
      await lab.whenIdle();
      seen.add(lab.entry);
    }
    // two hours cross one 时辰 edge: two items, never one per minute
    expect(seen.size).toBeLessThanOrEqual(3);
    expect(seen.size).toBeGreaterThanOrEqual(2);
  });

  it('grabbing a control makes it manual; Follow now returns to live; the hidden tab makes no ticks', async () => {
    const { lab, clock, visibility } = open();
    lab.setUnit('shichen');
    await lab.whenIdle();
    visibility.set(true);
    const hidden = lab.scene.value;
    clock.advance(10 * MIN);
    expect(lab.scene.value).toBe(hidden);
    visibility.set(false);
    expect(lab.scene.value).toBe(clock.wall - (clock.wall % MIN) || clock.wall);
    lab.select('liushi', 0);
    expect(lab.scene.mode).toBe('manual');
    const frozen = lab.scene.value;
    clock.advance(5 * MIN);
    expect(lab.scene.value).toBe(frozen);
    lab.scene.followNow();
    expect(lab.scene.mode).toBe('live');
  });

  it('announces a change of layer at most once a minute', async () => {
    const { lab, clock } = open({ start: epochMs('2026-11-10T18:30:00+08:00') });
    lab.setUnit('shichen');
    await lab.whenIdle();
    for (let m = 0; m < 6 * 60; m++) {
      clock.advance(MIN);
      await lab.whenIdle();
    }
    // six hours cross three 时辰 edges, an hour or more apart
    expect(lab.announcer.spoken.live).toBeGreaterThanOrEqual(2);
    expect(lab.announcer.spoken.live).toBeLessThanOrEqual(4);
    expect(lab.announcer.message).toContain('大运');
  }, 120_000);
});

describe('the step size: 八字 stops at the hour pillar', () => {
  it('offers no step below 时辰: a slice from a stale link falls back to it, and the two slices are listed off with the reason', async () => {
    const { lab } = open({ hash: '#s=1&lab=bazi&u=slice10m' });
    await lab.whenIdle();
    expect(lab.unit).toBe('shichen');
    const off = lab.plan.units.filter((u) => !u.enabled).map((u) => u.unit);
    expect(off).toEqual(['slice10m', 'slice50s']);
    expect(lab.plan.extensionToggle).toBe(false);
    lab.setUnit('slice50s');
    expect(lab.unit).toBe('shichen');
    for (const b of (await Promise.resolve(open())).server.log)
      expect(JSON.stringify(b)).not.toMatch(/liu_fen|liu_miao/);
  });

  it('the layer follows the step size, and the 小运 is a layer of its own', async () => {
    const { lab } = open();
    await lab.whenIdle();
    for (const [unit, layer] of [
      ['decade', 'dayun'],
      ['year', 'liunian'],
      ['month', 'liuyue'],
      ['day', 'liuri'],
      ['shichen', 'liushi'],
    ] as const) {
      lab.setUnit(unit);
      expect(lab.layerId).toBe(layer);
    }
    lab.setLayer('xiaoyun');
    expect(lab.layerId).toBe('xiaoyun');
    expect(lab.layersShown).toContain('xiaoyun');
    expect(lab.shown?.xiao_yun?.age).toBeGreaterThan(0);
  });
});

describe('play: one unit forward a second, stops at the end, never starts by itself', () => {
  it('steps by the injected clock, speeds up with the preset, and stops at the end of the list', async () => {
    const { lab, clock } = open();
    await lab.whenIdle();
    expect(lab.playing).toBeUndefined();
    clock.advance(10_000);
    expect(lab.playing).toBeUndefined();
    const at = lab.chain.selected.liuyue ?? 0;
    lab.setUnit('month');
    await lab.whenIdle();
    lab.setPlaying('liuyue');
    clock.advance(1000);
    await lab.whenIdle();
    expect(lab.chain.selected.liuyue).toBe(Math.min(at + 1, 11));
    lab.speed = 4;
    lab.setPlaying('liuyue'); // restart with the new speed
    for (let i = 0; i < 40; i++) {
      clock.advance(250);
      await lab.whenIdle();
    }
    expect(lab.chain.selected.liuyue).toBe(11);
    expect(lab.playing).toBeUndefined(); // it stopped by itself and did not loop
    expect(lab.scene.mode).toBe('manual');
  });
});

describe('the fragment', () => {
  it('writes the layer, the step and a live flag; a fixed instant after a grab; the birth only as day number and minutes', async () => {
    const writes: string[] = [];
    const { lab } = open({ write: (h) => writes.push(h) });
    await lab.whenIdle();
    lab.setUnit('shichen');
    await lab.whenIdle();
    const live = writes.at(-1) ?? '';
    expect(live).toContain('lab=bazi');
    expect(live).toMatch(/u=shichen/);
    expect(live).not.toContain('1990');
    expect(live).not.toContain('08:30');
    lab.select('liushi', 3);
    await lab.whenIdle();
    const fixed = writes.at(-1) ?? '';
    expect(fixed).not.toBe(live);
    expect(fixed).toMatch(/t=/);
  });

  it('a fixed link opens manual at that instant, with its layer, step and birth', async () => {
    const writes: string[] = [];
    const a = open({ write: (h) => writes.push(h) });
    await a.lab.whenIdle();
    a.lab.setBirth({ date: '1984-02-04', time: '23:30', gender: 'male' });
    a.lab.setUnit('month');
    await a.lab.whenIdle();
    a.lab.select('liuyue', 4);
    await a.lab.whenIdle();
    const hash = writes.at(-1) ?? '';
    const at = a.lab.scene.value;
    const b = open({ hash });
    await b.lab.whenIdle();
    expect(b.lab.scene.mode).toBe('manual');
    expect(b.lab.scene.value).toBe(at);
    expect(b.lab.unit).toBe('month');
    expect(b.lab.layerId).toBe('liuyue');
    expect(b.lab.birth.date).toBe('1984-02-04');
    expect(b.lab.birth.time).toBe('23:30');
    expect(b.lab.birth.gender).toBe('male');
  });

  it('an unreadable or foreign fragment is ignored', async () => {
    const { lab } = open({ hash: '#s=1&lab=ziwei&u=month' });
    expect(lab.unit).toBe('day');
    const b = open({ hash: '#garbage' });
    expect(b.lab.unit).toBe('day');
  });
});

describe('a loaded person (the shell reads a stored birth into memory)', () => {
  const BIRTH: BaziBirth = {
    date: '1987-11-17',
    time: '05:43',
    gender: 'male',
    tz: 'Asia/Shanghai',
    place: { lat: 13.4567, lon: 101.7654 },
  };

  it('asks about the stored birth', async () => {
    const { lab, server } = open({ birth: BIRTH });
    await lab.whenIdle();
    expect(lab.error).toBeUndefined();
    expect(server.log[0]).toMatchObject({
      chart: 'bazi',
      birth: { date: '1987-11-17', time: '05:43', tz: 'Asia/Shanghai' },
      gender: 'male',
    });
  });

  it('the birth is not in the fragment, however it is edited, and a fragment in the address is not read as a birth', async () => {
    const written: string[] = [];
    const { lab } = open({
      birth: BIRTH,
      write: (h) => written.push(h),
      hash: '#s=1&lab=bazi&c.bd=7378&c.bt=510&c.bg=0&c.blat=30&c.blon=120&zone=Asia/Shanghai',
    });
    expect(lab.birth.date).toBe('1987-11-17');
    expect(lab.birth.time).toBe('05:43');
    await lab.whenIdle();
    lab.setBirth({ time: '06:10' });
    lab.setBirth({ gender: 'female' });
    lab.scene.pause();
    lab.modeChanged();
    expect(written.length).toBeGreaterThan(0);
    for (const h of written) {
      expect(h, h).toMatch(/^#s=1&lab=bazi/);
      expect(h).not.toMatch(/c\.|zone|at=|13\.4567|101\.7654|1987|05:43|06:10/);
    }
  });

  it('no time means no hour pillar, said in words; no gender blocks the view and asks nothing', async () => {
    const noTime = open({ birth: { ...BIRTH, time: null } });
    await noTime.lab.whenIdle();
    expect(noTime.lab.known.time).toBe(false);
    expect(noTime.server.log[0]?.birth).not.toHaveProperty('time');
    const noGender = open({ birth: { ...BIRTH, gender: null } });
    await noGender.lab.whenIdle();
    expect(noGender.lab.blocked).toBeTruthy();
    expect(noGender.server.log).toEqual([]);
  });
});
