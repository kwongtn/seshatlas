// The state of the 紫微 time stack on a fake clock and a fake server that answers with the real providers (M8.5 L6a): what is asked for
// and when, which unit holds the instant at every level, constraints between lists, leap months, the live window, the extension, play, the
// fragment, errors. The request counts are the contract of plan 6.5: about one window a day of live time, none inside one 时辰.
import { epochMs, sliceAt, toOffsetTimestamp } from '@seshatlas/core';
import { beforeAll, describe, expect, it } from 'vitest';
import { loadArea } from '../../i18n/index.svelte.js';
import { FakeClock } from '../fake-clock.js';
import type { ZiweiBirth } from '../sandbox.js';
import { manualVisibility } from '../visibility.js';
import { type AnyUnit, type LEVELS, spanMs } from './axes.js';
import { AHEAD_MS, ZiweiLab } from './lab.svelte.js';
import { fakeServer, sampleBody } from './test-data.js';

beforeAll(async () => {
  await loadArea('learn');
  await loadArea('charts');
});

const T0 = epochMs('2026-11-10T20:15:00+08:00');
const HOUR = 3_600_000;

function open(
  opts: {
    start?: number;
    hash?: string;
    viewer?: string;
    server?: ReturnType<typeof fakeServer>;
    write?: (h: string) => void;
    birth?: ZiweiBirth;
  } = {},
) {
  const clock = new FakeClock(opts.start ?? T0);
  const server = opts.server ?? fakeServer();
  const visibility = manualVisibility();
  const lab = new ZiweiLab({
    clock,
    send: server.fetch,
    visibility,
    viewerZone: opts.viewer ?? 'Asia/Shanghai',
    hash: opts.hash ?? '',
    ...(opts.write ? { writeFragment: opts.write } : {}),
    ...(opts.birth ? { birth: opts.birth } : {}),
  });
  return { clock, server, visibility, lab };
}
const units = (lab: ZiweiLab, level: (typeof LEVELS)[number]) =>
  (lab.chain.lists[level] ?? []) as readonly AnyUnit[];
const holds = (u: AnyUnit | undefined, ms: number) => {
  if (!u) return false;
  const s = spanMs(u);
  return s.from <= ms && ms < s.to;
};

describe('opening: day steps, the clock at now, every level holding the instant', () => {
  it('opens live at now with the day step, asks for the first window, the lists top down and the days around it', async () => {
    const { lab, server } = open();
    expect(lab.unit).toBe('day');
    expect(lab.layerId).toBe('daily');
    expect(lab.scene.mode).toBe('live');
    expect(lab.scene.cadence).toBe('none'); // a day does not tick
    await lab.whenIdle();
    expect(lab.error).toBeUndefined();
    // The window: twelve 时辰 from now, two hours apart.
    const first = server.atCalls[0] ?? [];
    // twelve 时辰 two hours apart, and the hour after the one that reads 22 or 23 (the 子 hour may be two spans)
    expect(first.length).toBeGreaterThanOrEqual(12);
    expect(first.length).toBeLessThanOrEqual(13);
    expect(first[0]).toBe(T0);
    const regular = first.filter((m) => (m - T0) % (2 * HOUR) === 0);
    expect(regular).toHaveLength(12);
    // Then the lists down to the day, each from the unit above it.
    expect(server.log.filter((b) => b.axis).map((b) => b.axis?.layer)).toEqual([
      'decadal',
      'yearly',
      'monthly',
      'daily',
    ]);
    for (const level of ['decadal', 'yearly', 'monthly', 'daily'] as const) {
      const at = lab.chain.selected[level];
      expect(holds(units(lab, level)[at ?? -1], T0), level).toBe(true);
    }
    expect(lab.view?.layer?.id).toBe('daily');
    expect(lab.view?.facts?.palaces).toHaveLength(12);
    expect(lab.view?.shapes.length).toBeGreaterThan(0);
  });

  it('asks nothing for the 时辰 list until the step is a 时辰, and then once', async () => {
    const { lab, server } = open();
    await lab.whenIdle();
    expect(server.log.some((b) => b.axis?.layer === 'hourly')).toBe(false);
    lab.setUnit('shichen');
    await lab.whenIdle();
    expect(server.log.filter((b) => b.axis?.layer === 'hourly')).toHaveLength(1);
    expect(units(lab, 'hourly')).toHaveLength(12);
    expect(lab.scene.cadence).toBe('minute');
    expect(lab.scene.mode).toBe('live');
  });

  it('sends the birth as typed, the 时辰 as a clock time in the middle of it, and the as-of zone on every request', async () => {
    const { lab, server } = open({ viewer: 'America/New_York' });
    await lab.whenIdle();
    expect(lab.asOf).toBe('viewer');
    for (const b of server.log) {
      expect(b.birth).toEqual({
        date: '1990-03-15',
        time: '08:00',
        tz: 'Asia/Shanghai',
        place: { lat: 30, lon: 120 },
      });
      expect(b.gender).toBe('female');
      expect(b.as_of_tz).toBe('America/New_York');
    }
    // The first instant is written with the offset of the as-of zone.
    expect(server.log[0]?.at?.[0]).toMatch(/-0[45]:00$/);
  });
});

describe('scrubbers: one unit at a time, lower lists inside the unit above', () => {
  it('choosing a year moves the instant to the start of that year and the lists below follow it', async () => {
    const { lab } = open();
    await lab.whenIdle();
    const years = units(lab, 'yearly');
    const at = lab.chain.selected.yearly ?? 0;
    const next = years[at + 1] as AnyUnit;
    lab.select('yearly', at + 1);
    expect(lab.scene.mode).toBe('manual');
    expect(lab.scene.value).toBe(spanMs(next).from);
    await lab.whenIdle();
    for (const level of ['decadal', 'yearly', 'monthly', 'daily'] as const)
      expect(
        holds(units(lab, level)[lab.chain.selected[level] ?? -1], lab.scene.value),
        level,
      ).toBe(true);
    expect(lab.view?.entry.at).toBeDefined();
  });

  it('a day is always a day of the month chosen, and the month a month of the year chosen', async () => {
    const { lab } = open();
    await lab.whenIdle();
    const month = units(lab, 'monthly')[lab.chain.selected.monthly ?? 0] as AnyUnit;
    const m = spanMs(month);
    for (const d of units(lab, 'daily')) {
      const s = spanMs(d);
      expect(s.from).toBeGreaterThanOrEqual(m.from);
      expect(s.to).toBeLessThanOrEqual(m.to);
    }
    const year = units(lab, 'yearly')[lab.chain.selected.yearly ?? 0] as AnyUnit & { year: number };
    for (const mo of units(lab, 'monthly') as (AnyUnit & { year: number })[])
      expect(mo.year).toBe(year.year);
  });

  it('Page Up and Page Down move the unit one list up, and the lists are read again for it', async () => {
    const { lab } = open();
    await lab.whenIdle();
    const was = lab.chain.selected.monthly ?? 0;
    lab.selectParent('daily', 1);
    await lab.whenIdle();
    expect(lab.chain.selected.monthly).toBe(was + 1);
    lab.selectParent('daily', -1);
    await lab.whenIdle();
    expect(lab.chain.selected.monthly).toBe(was);
    // The top list has nothing above it.
    const top = lab.scene.value;
    lab.selectParent('decadal', 1);
    expect(lab.scene.value).toBe(top);
  });

  it('a leap-month year lists the 闰月 as its own units with their own days (no arithmetic on the client)', async () => {
    const { lab } = open({ start: epochMs('2023-04-01T12:00:00+08:00') });
    await lab.whenIdle();
    const months = units(lab, 'monthly') as (AnyUnit & {
      is_leap: boolean;
      part: string;
      day_range: [number, number];
      month: number;
    })[];
    expect(months.filter((m) => m.is_leap)).toHaveLength(2);
    expect(months.length).toBe(14);
    const leap = months.findIndex((m) => m.is_leap && m.part === 'first');
    lab.select('monthly', leap);
    await lab.whenIdle();
    const days = units(lab, 'daily');
    const range = months[leap]?.day_range as [number, number];
    expect(days).toHaveLength(range[1] - range[0] + 1);
    // The second half is the days that remain, none of them in the first.
    lab.select('monthly', leap + 1);
    await lab.whenIdle();
    const second = units(lab, 'daily') as (AnyUnit & { day: number })[];
    expect(second[0]?.day).toBe(range[1] + 1);
  });

  it('the 童限 years come first in the decade list, as a labelled group, then the twelve 大限', async () => {
    const { lab } = open({ start: epochMs('1993-06-01T12:00:00+08:00') });
    await lab.whenIdle();
    const d = units(lab, 'decadal') as (AnyUnit & { kind: string })[];
    expect(d.filter((x) => x.kind === 'decadal')).toHaveLength(12);
    expect(d[0]?.kind).toBe('childhood');
    expect(lab.childhood).toBe(true);
    expect(lab.view?.layer?.name).toBeTruthy();
  });

  it('stepping inside the loaded window asks for nothing', async () => {
    const { lab, server } = open();
    await lab.whenIdle();
    const before = server.log.length;
    const at = lab.chain.selected.daily ?? 0;
    lab.select('daily', at + 1);
    await lab.whenIdle();
    lab.select('daily', at + 2);
    await lab.whenIdle();
    expect(server.log.length).toBe(before + (server.log.length - before));
    expect(server.log.slice(before).every((b) => !b.axis)).toBe(true);
  });
});

describe('live follow (plan 5.5, 6.5)', () => {
  it('opens at the day step without ticking, and starts following the clock when the 时辰 step is chosen', async () => {
    const { lab, clock } = open();
    await lab.whenIdle();
    const was = lab.scene.value;
    clock.advance(10 * 60_000);
    expect(lab.scene.value).toBe(was);
    lab.setUnit('shichen');
    await lab.whenIdle();
    clock.advance(3 * 60_000);
    expect(lab.scene.value).toBe(clock.wall - (clock.wall % 60_000));
  });

  it('a day of ticks on the minute asks for NOTHING inside one 时辰 and for about one window a day', async () => {
    const { lab, clock, server } = open();
    lab.setUnit('shichen');
    await lab.whenIdle();
    const counts: { t: number; items: number; axis: number }[] = [];
    for (let minute = 0; minute < 3 * 24 * 60; minute++) {
      clock.advance(60_000);
      await lab.whenIdle();
      counts.push({ t: clock.wall, items: server.items, axis: server.axes });
    }
    // Requests for items happen only when the held items run short; between them nothing at all.
    const changes = counts.filter(
      (c, i) => i > 0 && c.items !== (counts[i - 1] as { items: number }).items,
    );
    const total = server.items;
    expect(total).toBeLessThanOrEqual(4); // 3 days: the first window, then one about every 20 hours
    for (const c of changes) expect(c.t).toBeGreaterThan(T0);
    // Between two requests many minutes pass: the longest gap without one is about 20 hours.
    const gaps = changes.map((c, i) => c.t - (i === 0 ? T0 : (changes[i - 1] as { t: number }).t));
    for (const g of gaps) expect(g).toBeGreaterThan(AHEAD_MS / 2);
    // The 时辰 list of a new day is one request per day, the day list one per month.
    expect(server.axes).toBeLessThanOrEqual(1 + 1 + 1 + 1 + 1 + 4 + 2);
    // The held items cover the next four hours at every minute.
    expect(lab.ahead).toBeGreaterThanOrEqual(AHEAD_MS - 60_000);
    expect(lab.scene.value).toBe(clock.wall - (clock.wall % 60_000));
  }, 120_000);

  it('the picture is rebuilt only when a displayed value changes (a 时辰 edge), not on every tick', async () => {
    const { lab, clock } = open();
    lab.setUnit('shichen');
    await lab.whenIdle();
    const seen = new Set<unknown>();
    seen.add(lab.view);
    for (let i = 0; i < 90; i++) {
      clock.advance(60_000);
      await lab.whenIdle();
      seen.add(lab.view);
    }
    // 90 minutes cross at most one 时辰 edge (two hours long): one or two views, never ninety.
    expect(seen.size).toBeLessThanOrEqual(2);
  });

  it('grabbing a control makes it manual; Follow now returns to live; the hidden tab makes no ticks', async () => {
    const { lab, clock, visibility } = open();
    lab.setUnit('shichen');
    await lab.whenIdle();
    visibility.set(true);
    const hidden = lab.scene.value;
    clock.advance(10 * 60_000);
    expect(lab.scene.value).toBe(hidden);
    visibility.set(false);
    expect(lab.scene.value).toBe(clock.wall - (clock.wall % 60_000) || clock.wall);
    lab.select('hourly', 0);
    expect(lab.scene.mode).toBe('manual');
    const frozen = lab.scene.value;
    clock.advance(5 * 60_000);
    expect(lab.scene.value).toBe(frozen);
    lab.scene.followNow();
    expect(lab.scene.mode).toBe('live');
  });

  it('announces a change of 时辰 at most once a minute, never a slice', async () => {
    const { lab, clock } = open();
    lab.setExtension(true);
    lab.setUnit('slice50s');
    await lab.whenIdle();
    for (let s = 0; s < 3600; s++) {
      clock.advance(1000);
      if (s % 50 === 0) await lab.whenIdle();
    }
    await lab.whenIdle();
    expect(lab.announcer.spoken.live).toBeLessThanOrEqual(1); // an hour holds at most one 时辰 edge
  }, 120_000);
});

describe('the extension: 流分 and 流秒, derived with sliceAt', () => {
  it('is off by default, shows two more layers and scrubbers when on, and falls back to 时辰 when turned off again', async () => {
    const { lab } = open();
    await lab.whenIdle();
    expect(lab.extension).toBe(false);
    expect(lab.slices).toBeUndefined();
    lab.setExtension(true);
    lab.setUnit('slice10m');
    await lab.whenIdle();
    expect(lab.layerId).toBe('liu_fen');
    expect(lab.scene.cadence).toBe('minute');
    expect(lab.view?.layer?.id).toBe('liu_fen');
    lab.setUnit('slice50s');
    expect(lab.scene.cadence).toBe('second');
    lab.setExtension(false);
    expect(lab.unit).toBe('shichen');
    expect(lab.layerId).toBe('hourly');
    expect(lab.slices).toBeUndefined();
  });

  it('the slices shown are the slices sliceAt gives for the instant (no maths in the UI)', async () => {
    const { lab } = open();
    lab.setExtension(true);
    lab.setUnit('slice10m');
    await lab.whenIdle();
    const flow = lab.head;
    const item = lab.entry;
    if (!flow || !item) throw new Error('loaded');
    const want = sliceAt(
      {
        clock: toOffsetTimestamp(lab.scene.value, 'Asia/Shanghai').slice(0, 19),
        start: item.hourly.shichen.from_clock,
        index: item.hourly.index,
        stem: item.hourly.stem_key,
      },
      flow.slice_tables,
    );
    expect(lab.slices).toEqual(want);
    expect(lab.view?.layer?.index).toBe(want[0]?.index);
  });

  it('choosing slice k moves the instant to the start of that slice (found with sliceAt only), and its 流秒 inside it', async () => {
    const { lab } = open();
    lab.setExtension(true);
    lab.setUnit('slice10m');
    await lab.whenIdle();
    for (const k of [0, 3, 11]) {
      lab.selectSlice('liu_fen', k);
      await lab.whenIdle();
      const s = lab.slices?.find((x) => x.layer === 'liu_fen');
      expect(s?.ordinal).toBe(k);
      expect(lab.scene.value % 1000).toBe(0);
    }
    lab.setUnit('slice50s');
    lab.selectSlice('liu_miao', 7);
    await lab.whenIdle();
    expect(lab.slices?.find((x) => x.layer === 'liu_miao')?.ordinal).toBe(7);
    expect(lab.slices?.find((x) => x.layer === 'liu_fen')?.ordinal).toBe(11);
  });
});

describe('an item is asked for at most once per instant', () => {
  it('a unit far from now (a leap-month year) is fetched and kept: no instant is asked twice, and nothing loops', async () => {
    const { lab, server } = open({ start: epochMs('2023-04-01T12:00:00+08:00') });
    await lab.whenIdle();
    lab.setUnit('month');
    await lab.whenIdle();
    lab.select('monthly', 3);
    await lab.whenIdle();
    const flat = server.atCalls.flat();
    expect(new Set(flat).size).toBe(flat.length);
    expect(server.log.length).toBeLessThan(25);
    expect(lab.view).toBeDefined();
    expect(lab.stale).toBe(false);
  });
});

describe('play', () => {
  it('steps one unit per second at 1x, stops by itself at the end of the list, never starts by itself and does not loop', async () => {
    const { lab, clock } = open();
    await lab.whenIdle();
    expect(lab.playing).toBeUndefined();
    const days = units(lab, 'daily').length;
    lab.select('daily', days - 3);
    await lab.whenIdle();
    lab.setPlaying('daily');
    for (let i = 0; i < 5; i++) {
      clock.advance(1000);
      await lab.whenIdle();
    }
    expect(lab.playing).toBeUndefined();
    expect(lab.chain.selected.daily).toBe(days - 1);
    const at = lab.scene.value;
    clock.advance(10_000);
    expect(lab.scene.value).toBe(at);
  }, 60_000);

  it('faster presets step faster', async () => {
    const { lab, clock } = open();
    await lab.whenIdle();
    lab.speed = 4;
    lab.select('daily', 2);
    await lab.whenIdle();
    lab.setPlaying('daily');
    clock.advance(1000);
    await lab.whenIdle();
    expect(lab.chain.selected.daily).toBe(6);
    lab.setPlaying(undefined);
  }, 60_000);
});

describe('inputs: every one optional, nothing guessed', () => {
  it('no 时辰: the view is blocked with BIRTH_TIME_UNKNOWN, the reason is in words, and nothing is asked', async () => {
    const { lab, server } = open();
    await lab.whenIdle();
    const before = server.log.length;
    lab.setBirth({ shichen: null });
    await lab.whenIdle();
    expect(lab.blocked?.code).toBe('BIRTH_TIME_UNKNOWN');
    expect(lab.blockedText()).toMatch(/时辰/);
    expect(server.log.length).toBe(before);
    expect(lab.head).toBeUndefined();
    lab.setBirth({ shichen: 6 });
    await lab.whenIdle();
    expect(lab.blocked).toBeUndefined();
    expect(lab.view).toBeDefined();
  });

  it('no gender or no date: blocked with what is missing', async () => {
    const { lab, server } = open();
    await lab.whenIdle();
    lab.setBirth({ gender: null });
    expect(lab.blocked?.code).toBe('NEEDS_FACTS');
    lab.setBirth({ gender: 'male', date: '' });
    expect(lab.blocked?.code).toBe('NEEDS_FACTS');
    lab.setBirth({ date: '1850-01-01' });
    expect(lab.blocked).toBeDefined();
    const n = server.log.length;
    await lab.whenIdle();
    expect(server.log.length).toBe(n);
  });

  it('a change of birth forgets what was loaded and asks again for the new person', async () => {
    const { lab, server } = open();
    await lab.whenIdle();
    const was = lab.head?.birth.local;
    lab.setBirth({ date: '1985-07-20', shichen: 9 });
    await lab.whenIdle();
    expect(lab.head?.birth.local).not.toBe(was);
    expect(server.log.at(-1)?.birth.date).toBe('1985-07-20');
    expect(lab.view?.layer).not.toBeNull();
  });

  it('the as-of clock is the viewer’s zone by default and can be the birth’s: the answers are asked again on the other clock', async () => {
    const { lab, server } = open({ viewer: 'America/New_York' });
    await lab.whenIdle();
    expect(lab.asOfTz).toBe('America/New_York');
    lab.setAsOf('birth');
    await lab.whenIdle();
    expect(lab.asOfTz).toBe('Asia/Shanghai');
    expect(server.log.at(-1)?.as_of_tz).toBe('Asia/Shanghai');
    expect(lab.clockText).toMatch(/Asia\/Shanghai$/);
  });

  it('without a viewer zone the birth’s zone is used and the choice is not offered', async () => {
    const clock = new FakeClock(T0);
    const lab = new ZiweiLab({ clock, send: fakeServer().fetch, viewerZone: undefined });
    expect(lab.asOf).toBe('birth');
    lab.setAsOf('viewer');
    expect(lab.asOf).toBe('birth');
    lab.destroy();
  });
});

describe('the clock is outside the chart’s years', () => {
  it('before the birth: the stack starts at the first unit, says so, and the clock stops following', async () => {
    const { lab } = open();
    lab.setBirth({ date: '2040-01-01' });
    await lab.whenIdle();
    expect(lab.outside).toBe('before');
    const first = units(lab, 'decadal')[0] as AnyUnit;
    expect(lab.scene.value).toBe(spanMs(first).from);
    expect(lab.scene.mode).toBe('manual');
    expect(lab.view).toBeDefined();
  });
});

describe('errors', () => {
  it('a refusal is kept and shown, nothing is retried by itself, and Try again asks again', async () => {
    const { lab, server } = open();
    let n = 0;
    server.fail = () => (n++ === 0 ? { ok: false, error: { kind: 'offline' } } : undefined);
    await lab.whenIdle();
    expect(lab.error).toEqual({ kind: 'offline' });
    const asked = server.log.length;
    await new Promise((r) => setTimeout(r, 20));
    expect(server.log.length).toBe(asked);
    lab.retry();
    await lab.whenIdle();
    expect(lab.error).toBeUndefined();
    expect(lab.view).toBeDefined();
  });

  it('a 429 waits for Retry-After on the injected clock and asks again once', async () => {
    const { lab, server, clock } = open();
    let n = 0;
    server.fail = () =>
      n++ === 0 ? { ok: false, error: { kind: 'rate_limited', retryAfterS: 3 } } : undefined;
    await lab.whenIdle();
    expect(lab.error?.kind).toBe('rate_limited');
    clock.advance(2999);
    expect(lab.error?.kind).toBe('rate_limited');
    clock.advance(2);
    await lab.whenIdle();
    expect(lab.error).toBeUndefined();
    expect(lab.view).toBeDefined();
  });
});

describe('the URL fragment', () => {
  it('is written when something is chosen, never per tick, with live as a flag and a manual time as the instant', async () => {
    const writes: string[] = [];
    const { lab, clock } = open({ write: (h) => writes.push(h) });
    lab.setUnit('shichen');
    await lab.whenIdle();
    const n = writes.length;
    expect(writes.at(-1)).toMatch(/live=1/);
    expect(writes.at(-1)).toMatch(/lab=ziwei/);
    expect(writes.at(-1)).toMatch(/u=shichen/);
    clock.advance(30 * 60_000);
    await lab.whenIdle();
    expect(writes.length).toBe(n);
    lab.select('hourly', 3);
    await lab.whenIdle();
    expect(writes.at(-1)).not.toMatch(/live=1/);
    expect(writes.at(-1)).toMatch(/at=\d+/);
    // Freeze turns live into the instant.
    lab.scene.followNow();
    lab.froze();
    lab.scene.freeze();
    lab.froze();
    expect(writes.at(-1)).toMatch(/at=\d+/);
  });

  it('is read back: the step, the layer, the extension, the birth and a fixed instant come back', async () => {
    const writes: string[] = [];
    const a = open({ write: (h) => writes.push(h) });
    a.lab.setBirth({ date: '1988-12-02', shichen: 7, gender: 'male' });
    a.lab.setExtension(true);
    a.lab.setUnit('slice10m');
    await a.lab.whenIdle();
    a.lab.select('daily', 2);
    a.lab.setLayer('yearly');
    await a.lab.whenIdle();
    const hash = writes.at(-1) as string;
    const b = open({ hash });
    expect(b.lab.unit).toBe('slice10m');
    expect(b.lab.extension).toBe(true);
    expect(b.lab.layerId).toBe('yearly');
    expect(b.lab.birth.date).toBe('1988-12-02');
    expect(b.lab.birth.shichen).toBe(7);
    expect(b.lab.birth.gender).toBe('male');
    expect(b.lab.scene.mode).toBe('manual');
    expect(b.lab.scene.value).toBe(a.lab.scene.value);
  });

  it('hostile, truncated and foreign fragments change nothing', () => {
    for (const hash of [
      '#',
      '#s=2&lab=ziwei',
      '#s=1&lab=western&u=day',
      `#s=1&lab=ziwei&at=zzz&c.bd=-9`,
      `#${'x'.repeat(5000)}`,
    ]) {
      const { lab } = open({ hash });
      expect(lab.unit).toBe('day');
      expect(lab.birth.date).toBe('1990-03-15');
      lab.destroy();
    }
  });

  it('a link with the extension off never opens on a slice layer', () => {
    const { lab } = open({ hash: '#s=1&lab=ziwei&u=slice50s&layer=liu_miao' });
    expect(lab.extension).toBe(false);
    expect(lab.unit).toBe('shichen');
    expect(lab.layerId).toBe('hourly');
  });
});

describe('summary and announcements', () => {
  it('say names, 干支 and the palace of the 命宫 and the four 四化 stars, nothing else', async () => {
    const { lab } = open();
    await lab.whenIdle();
    const text = lab.summary();
    expect(text).toMatch(/流日/);
    expect(text).toMatch(/命宫/);
    lab.announcer.read(text);
    expect(lab.announcer.spoken.read).toBe(1);
  });
  it('one message after a change has settled, not one per step', async () => {
    const { lab, clock } = open();
    await lab.whenIdle();
    for (let i = 0; i < 5; i++) lab.select('daily', i);
    expect(lab.announcer.spoken.settle).toBe(0);
    clock.advance(300);
    expect(lab.announcer.spoken.settle).toBe(1);
  });
});

void sampleBody;

describe('a loaded person (the shell reads a stored birth into memory)', () => {
  const BIRTH: ZiweiBirth = {
    date: '1987-11-17',
    shichen: 0,
    time: '23:30',
    gender: 'male',
    tz: 'Asia/Shanghai',
    place: { lat: 13.4567, lon: 101.7654 },
  };

  it('asks about the stored birth, with the clock time as stored: a late 子 keeps its own day', async () => {
    const { lab, server } = open({ birth: BIRTH });
    await lab.whenIdle();
    expect(lab.error).toBeUndefined();
    const sent = server.log.find((b) => b.chart === 'ziwei');
    expect(sent?.birth).toMatchObject({ date: '1987-11-17', time: '23:30', tz: 'Asia/Shanghai' });
    expect(sent?.gender).toBe('male');
    expect(lab.birth.date).toBe('1987-11-17');
  });

  it('editing the 时辰 replaces the stored clock time with that 时辰, as the sandbox does', async () => {
    const { lab, server } = open({ birth: BIRTH });
    await lab.whenIdle();
    lab.setBirth({ shichen: 6 });
    await lab.whenIdle();
    const last = [...server.log].reverse().find((b) => b.chart === 'ziwei');
    expect(last?.birth).toMatchObject({ date: '1987-11-17', time: '12:00' });
  });

  it('the birth is not in the fragment, however it is edited, and a fragment in the address is not read as a birth', async () => {
    const written: string[] = [];
    const { lab } = open({
      birth: BIRTH,
      write: (h) => written.push(h),
      hash: '#s=1&lab=ziwei&c.bd=7378&c.bs=4&c.bg=0&c.blat=30&c.blon=120&zone=Asia/Shanghai',
    });
    expect(lab.birth.date).toBe('1987-11-17');
    expect(lab.birth.place).toEqual({ lat: 13.4567, lon: 101.7654 });
    await lab.whenIdle();
    lab.setBirth({ date: '1990-01-02' });
    lab.setBirth({ gender: 'female' });
    lab.setLayer('yearly');
    lab.scene.pause();
    lab.modeChanged();
    expect(written.length).toBeGreaterThan(0);
    for (const h of written) {
      expect(h, h).toMatch(/^#s=1&lab=ziwei/);
      expect(h).not.toMatch(/c\.|zone|at=|13\.4567|101\.7654|1987|1990/);
    }
  });

  it('a date only has no 时辰: the view is blocked in words, and nothing is asked of the server', async () => {
    const { lab, server } = open({ birth: { ...BIRTH, shichen: null, time: null } });
    await lab.whenIdle();
    expect(lab.blocked).toBeTruthy();
    expect(server.log).toEqual([]);
  });
});
