// The compare view (MRE.7 C1) against real flows: the 八字 and 紫微 fake servers of the learners' labs answer with the provider output, and the
// Western sky is the recorded exact window of the lab's fixtures. Nothing here opens a network.
import { CaseSettings, type TimeWindow } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { fakeServer as baziServer } from '../../learn/bazi/test-data.js';
import { fixture } from '../../learn/western/test-fixtures.js';
import { fakeServer as ziweiServer } from '../../learn/ziwei/test-data.js';
import ChartCompare from './ChartCompare.svelte';
import type { Deps } from './load.js';

beforeAll(async () => {
  await Promise.all([loadArea('rectifyCompare'), loadArea('charts')]);
});
afterEach(() => {
  i18n.locale = 'en';
});

const HOUR = 3_600_000;
const berlin = { id: 'p1', name: 'Sampleton', lat: 49, lon: 12, tz: 'Europe/Berlin' };
const settings = CaseSettings.parse({ places: [berlin], gender: 'female' });

/** A one-hour window on the Berlin clock (+01:00 in March), centred on `utc`. */
function windowAt(utc: string, place: string | null = 'p1'): TimeWindow {
  const mid = Date.parse(utc);
  const start = mid - HOUR / 2;
  const wall = (ms: number) => new Date(ms + 3600_000).toISOString().slice(0, 19);
  return {
    id: `${start}-${start + HOUR}`,
    start,
    end: start + HOUR,
    variants: [{ civil: 'tz', school: 'common', gender: 'female', place }],
    local: [{ civil: 'tz', place, from: wall(start), to: wall(start + HOUR), offset_s: 3600 }],
    supported_by: [],
  };
}
// The first window sits on the instant of the recorded Western window, so its sky reads exactly; the others only need to be valid.
const W = [
  windowAt('2026-03-01T12:00:00Z'),
  windowAt('2026-03-01T16:00:00Z'),
  windowAt('2026-03-01T20:00:00Z'),
];

function harness() {
  const bazi = baziServer();
  const ziwei = ziweiServer();
  const asked: unknown[] = [];
  const deps: Deps = {
    bazi: bazi.fetch,
    ziwei: ziwei.fetch,
    sky: async (req) => {
      asked.push(req);
      return { ok: true, window: fixture('sandbox-exact').window };
    },
  };
  return { bazi, ziwei, asked, deps };
}

/** The tables as text: caption, then each row's header and cells. Small enough to read, stable enough to snapshot. */
function digest(root: HTMLElement) {
  const mine = [...root.querySelectorAll('table')].filter((t) => !t.closest('.pictures'));
  return mine.map((table) => ({
    table: table.querySelector('caption')?.textContent,
    columns: [...table.querySelectorAll('thead th')].map((th) =>
      th.textContent?.replace(/\s+/g, ' ').trim(),
    ),
    rows: [...table.querySelectorAll('tbody tr')].map((tr) =>
      [...tr.children].map((c) => c.textContent?.replace(/\s+/g, ' ').trim()),
    ),
  }));
}

describe('ChartCompare', () => {
  it('draws each window as its middle minute and lines the facts up in tables', async () => {
    const h = harness();
    const { container } = render(ChartCompare, { windows: W, settings, deps: h.deps });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('ready'), {
      timeout: 20_000,
    });

    // Each window was asked once per chart, as the middle minute of the Berlin clock.
    expect(h.bazi.log.map((b) => b.birth.time)).toEqual(['13:00', '17:00', '21:00']);
    expect(h.bazi.log[0]?.birth).toMatchObject({
      date: '2026-03-01',
      tz: 'Europe/Berlin',
      place: { lat: 49, lon: 12 },
    });
    expect(h.ziwei.log).toHaveLength(3);
    expect(h.asked).toHaveLength(3);

    expect(digest(container)).toMatchInlineSnapshot(`
      [
        {
          "columns": [
            "Window 1 2026-03-01 12:30 to 2026-03-01 13:30",
            "Window 2 2026-03-01 16:30 to 2026-03-01 17:30",
            "Window 3 2026-03-01 20:30 to 2026-03-01 21:30",
          ],
          "rows": [
            [
              "Date and time",
              "2026-03-01 13:00",
              "2026-03-01 17:00",
              "2026-03-01 21:00",
            ],
            [
              "Time zone",
              "Europe/Berlin",
              "Europe/Berlin",
              "Europe/Berlin",
            ],
            [
              "Place",
              "Sampleton",
              "Sampleton",
              "Sampleton",
            ],
            [
              "Gender",
              "Female",
              "Female",
              "Female",
            ],
          ],
          "table": "Drawn as",
        },
        {
          "columns": [
            "Window 1 2026-03-01 12:30 to 2026-03-01 13:30",
            "Window 2 2026-03-01 16:30 to 2026-03-01 17:30",
            "Window 3 2026-03-01 20:30 to 2026-03-01 21:30",
          ],
          "rows": [
            [
              "年柱 · year",
              "丙午",
              "丙午",
              "丙午",
            ],
            [
              "月柱 · month",
              "庚寅",
              "庚寅",
              "庚寅",
            ],
            [
              "日柱 · day",
              "甲戌",
              "甲戌",
              "甲戌",
            ],
            [
              "时柱 · hour",
              "辛未",
              "癸酉",
              "乙亥",
            ],
          ],
          "table": "Four pillars",
        },
        {
          "columns": [
            "Window 1 2026-03-01 12:30 to 2026-03-01 13:30",
            "Window 2 2026-03-01 16:30 to 2026-03-01 17:30",
            "Window 3 2026-03-01 20:30 to 2026-03-01 21:30",
          ],
          "rows": [
            [
              "命宫 life palace",
              "命宫, 未: 天梁",
              "命宫, 巳: no 主星",
              "命宫, 卯: 天同",
            ],
            [
              "身宫 body palace",
              "福德, 酉: 天同",
              "迁移, 亥: 廉贞、贪狼",
              "夫妻, 丑: 天梁",
            ],
            [
              "五行局 · five-element class",
              "金四局",
              "水二局",
              "木三局",
            ],
          ],
          "table": "紫微 chart summary",
        },
        {
          "columns": [
            "Window 1 2026-03-01 12:30 to 2026-03-01 13:30",
            "Window 2 2026-03-01 16:30 to 2026-03-01 17:30",
            "Window 3 2026-03-01 20:30 to 2026-03-01 21:30",
          ],
          "rows": [
            [
              "ASC at the start",
              "Cancer 11°51′",
              "Leo 26°40′",
              "Libra 10°16′",
            ],
            [
              "ASC at the end (not included)",
              "Cancer 23°42′",
              "Virgo 7°30′",
              "Libra 21°10′",
            ],
            [
              "MC at the start",
              "Pisces 12°25′",
              "Taurus 16°25′",
              "Cancer 13°00′",
            ],
            [
              "MC at the end (not included)",
              "Pisces 28°43′",
              "Gemini 1°08′",
              "Cancer 27°06′",
            ],
          ],
          "table": "Ascendant and Midheaven at the ends of the window",
        },
      ]
    `);

    // The chart page's own pictures are there for every window, drawn from the same data: a figure with a scene in each.
    for (const label of [/紫微 chart of window/, /Western chart of window/]) {
      const open = screen.getAllByText(label);
      expect(open).toHaveLength(3);
    }
    expect(container.querySelectorAll('.pictures figure svg').length).toBeGreaterThanOrEqual(6);
  }, 30_000);

  it('two windows ticked draw the 紫微 chart without an error (the flow carries all six periods)', async () => {
    const h = harness();
    const errors: unknown[][] = [];
    const spy = vi.spyOn(console, 'error').mockImplementation((...a) => void errors.push(a));
    const { container } = render(ChartCompare, { windows: W.slice(0, 2), settings, deps: h.deps });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('ready'), {
      timeout: 20_000,
    });
    spy.mockRestore();
    expect(errors).toEqual([]);
    // The boundary's fallback is the lone "n/a" line of a picture that threw: none of the four pictures shows it.
    expect(container.querySelectorAll('.pictures details > p')).toHaveLength(0);
    // The chart's own periods table is there, with the five period rows, in each 紫微 picture.
    expect(container.querySelectorAll('.pictures details').length).toBe(4);
    expect(container.querySelectorAll('.pictures table').length).toBeGreaterThanOrEqual(4);
  }, 30_000);

  it('charts only the windows given, at most three, and says so', async () => {
    const h = harness();
    const extra = windowAt('2026-03-02T12:00:00Z');
    render(ChartCompare, { windows: [...W, extra], settings, deps: h.deps });
    await screen.findByText('Only the first 3 windows are compared.');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('ready'), {
      timeout: 20_000,
    });
    expect(h.bazi.log).toHaveLength(3);
    expect(h.ziwei.log).toHaveLength(3);
    expect(h.asked).toHaveLength(3);
  }, 30_000);

  it('links the terms to the Learn section', async () => {
    const h = harness();
    render(ChartCompare, { windows: W.slice(0, 2), settings, deps: h.deps });
    const bazi = await screen.findByRole('link', { name: /八字 lab/ });
    expect(bazi.getAttribute('href')).toMatch(/\/learn\/bazi$/);
    expect(screen.getByRole('link', { name: /紫微 lab/ }).getAttribute('href')).toMatch(
      /\/learn\/ziwei$/,
    );
    expect(screen.getByRole('link', { name: /Western lab/ }).getAttribute('href')).toMatch(
      /\/learn\/western$/,
    );
  });

  it('keeps the charts that came when one cannot, names the failure and asks again on request', async () => {
    const h = harness();
    let fail = true;
    const deps: Deps = {
      ...h.deps,
      bazi: async (body, signal) =>
        fail ? { ok: false, error: { kind: 'offline' } } : h.bazi.fetch(body, signal),
    };
    render(ChartCompare, { windows: W.slice(0, 1), settings, deps });
    const list = await screen.findByRole('group', { name: 'Charts that could not be drawn' });
    expect(
      within(list).getByText('八字, Window 1: The server could not be reached.'),
    ).toBeInTheDocument();
    // The 紫微 summary still came.
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('ready'), {
      timeout: 20_000,
    });
    expect(screen.getAllByText('Not available').length).toBeGreaterThan(0);

    fail = false;
    await userEvent.click(within(list).getByRole('button', { name: 'Try again' }));
    await waitFor(
      () =>
        expect(screen.queryByRole('group', { name: 'Charts that could not be drawn' })).toBeNull(),
      {
        timeout: 20_000,
      },
    );
  }, 40_000);

  it('a case with no place draws on the UTC+8 clock and asks for no houses', async () => {
    const h = harness();
    const noPlace = CaseSettings.parse({});
    const w = windowAt('2026-03-01T12:00:00Z', null);
    const wall = (ms: number) => new Date(ms + 8 * 3600_000).toISOString().slice(0, 19);
    w.local = [
      { civil: 'tz', place: null, from: wall(w.start), to: wall(w.end), offset_s: 8 * 3600 },
    ];
    render(ChartCompare, { windows: [w], settings: noPlace, deps: h.deps });
    await screen.findByText('Add one in Set-up.', { exact: false });
    await waitFor(() => expect(h.asked).toHaveLength(1), { timeout: 20_000 });
    expect(h.asked[0]).toMatchObject({ exact: true, series: ['bodies'], tz: 'Etc/GMT-8' });
    expect(h.asked[0]).not.toHaveProperty('place');
    expect(h.bazi.log[0]?.birth).toMatchObject({ time: '20:00', tz: 'Etc/GMT-8' });
  }, 30_000);

  it('reads in Simplified Chinese and has no accessibility violations', async () => {
    const h = harness();
    i18n.locale = 'zh-CN';
    const { container } = render(ChartCompare, { windows: W.slice(0, 2), settings, deps: h.deps });
    await screen.findByRole('heading', { name: '比较时间窗' });
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('已排好'), {
      timeout: 20_000,
    });
    expect(await axeViolations(container)).toEqual([]);
  }, 30_000);

  it('says what to do with no window', async () => {
    const h = harness();
    render(ChartCompare, { windows: [], settings, deps: h.deps });
    await screen.findByText('Choose two or three windows to compare.');
    expect(h.bazi.log).toHaveLength(0);
  });
});
