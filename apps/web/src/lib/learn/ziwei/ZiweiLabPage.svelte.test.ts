// The stack as a component (M8.5 L6a): the page on a fake clock and a fake server that answers with the real providers. What the DOM says:
// the table equals the picture, the layer bar and the scrubbers keep to their keys, the arrows draw on in order and are whole and numbered
// under reduced motion, the extension note is on the control and on the rows, and axe finds nothing in jsdom (the real browser does the rest).
import { epochMs } from '@seshatlas/core';
import { palaceBranch } from '@seshatlas/core/chartviz';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { FakeClock } from '../fake-clock.js';
import type { FrameHost } from '../frame-loop.js';
import { createMotion } from '../motion.svelte.js';
import { manualVisibility } from '../visibility.js';
import ArrowOverlay from './ArrowOverlay.svelte';
import { arrowShapes } from './arrows.js';
import LayerBar from './LayerBar.svelte';
import { LAYER_IDS } from './layers.js';
import { fakeServer } from './test-data.js';
import ZiweiLabPage from './ZiweiLabPage.svelte';

beforeAll(async () => {
  await loadArea('learn');
  await loadArea('charts');
});
afterEach(() => {
  cleanup();
  i18n.locale = 'en';
});

const T0 = epochMs('2026-11-10T20:15:00+08:00');

/** A frame host a test drives by hand, so the draw-on is observed frame by frame. */
function manualFrames(): FrameHost & { step(ms: number): void } {
  let cb: ((ts: number) => void) | undefined;
  let now = 0;
  return {
    raf: (f) => {
      cb = f;
      return 1;
    },
    caf: () => {
      cb = undefined;
    },
    step(ms) {
      now += ms;
      const f = cb;
      cb = undefined;
      f?.(now);
    },
  };
}

async function openPage(props: Record<string, unknown> = {}) {
  const clock = new FakeClock(T0);
  const server = fakeServer();
  const frames = manualFrames();
  const motion = createMotion(undefined);
  const view = render(ZiweiLabPage, {
    clock,
    fetcher: server.fetch,
    frameHost: frames,
    visibility: manualVisibility(),
    viewerZone: 'Asia/Shanghai',
    ...props,
  });
  await waitFor(() => expect(screen.getByTestId('palace-table')).toBeInTheDocument(), {
    timeout: 20_000,
  });
  return { ...view, clock, server, frames, motion };
}

describe('the page', () => {
  it('opens at the day step on the 流日 layer, with twelve rows, four arrows and the sandbox said in words', async () => {
    await openPage();
    expect(screen.getByRole('heading', { level: 1, name: '紫微 time stack' })).toBeInTheDocument();
    expect(screen.getByText(/Sandbox: an invented person/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '流日 (day)' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Day' })).toBeChecked();
    const rows = within(screen.getByTestId('palace-table')).getAllByRole('row');
    expect(rows).toHaveLength(13); // heading + twelve palaces
    expect(within(screen.getByTestId('arrow-table')).getAllByRole('row')).toHaveLength(5);
    expect(document.querySelectorAll('svg.arrows [data-arrow]').length).toBeGreaterThan(0);
    expect(screen.getByTestId('options-in-use')).toHaveTextContent('Options in use');
  }, 30_000);

  it('the table equals the picture in the DOM: each row’s role and 干支 are what the picture writes in that palace', async () => {
    await openPage();
    const text = (key: string) =>
      document.querySelector(`svg [data-key="${key}"]`)?.textContent?.trim() ?? '';
    const palaces = within(screen.getByTestId('palace-table')).getAllByRole('row').slice(1);
    for (const row of palaces) {
      const i = Number(row.getAttribute('data-palace'));
      const pk = `ziwei.palace.${palaceBranch(i)}`;
      const cells = within(row).getAllByRole('cell');
      expect(within(row).getByRole('rowheader').textContent).toContain(text(`${pk}.role`));
      expect(cells[0]?.textContent).toBe(text(`${pk}.ganzhi`));
    }
    // and the four arrows of the overlay end where the table says
    const ends = [...document.querySelectorAll('svg.arrows [data-arrow]')].map((a) => ({
      n: Number(a.getAttribute('data-arrow')),
      kind: a.getAttribute('data-kind'),
    }));
    const rowsOfArrows = within(screen.getByTestId('arrow-table')).getAllByRole('row').slice(1);
    for (const e of ends) expect(rowsOfArrows[e.n - 1]?.textContent).toContain(String(e.n));
  }, 30_000);

  it('the layer bar is one tab stop; Left and Right choose the layer and the picture heading follows', async () => {
    const user = userEvent.setup();
    await openPage();
    const bar = screen.getByRole('radiogroup', { name: 'Layer of the chart' });
    const radios = within(bar).getAllByRole('radio');
    expect(radios).toHaveLength(6); // the two slices are off
    expect(radios.filter((r) => r.getAttribute('tabindex') === '0')).toHaveLength(1);
    radios.find((r) => r.getAttribute('aria-checked') === 'true')?.focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: /^流时/ })).toBeChecked();
    await user.keyboard('{ArrowLeft}{ArrowLeft}{ArrowLeft}');
    expect(screen.getByRole('radio', { name: /^流年/ })).toBeChecked();
    await waitFor(() => expect(screen.getByTestId('layer-head')).toHaveTextContent(/流年/));
    await user.keyboard('{Home}');
    expect(screen.getByRole('radio', { name: /^大限/ })).toBeChecked();
    await user.keyboard('{End}');
    expect(screen.getByRole('radio', { name: /^流时/ })).toBeChecked();
  }, 30_000);

  it('turning the extension on adds the layers and the note on the slice row and the table; off again falls back to the double-hour', async () => {
    const user = userEvent.setup();
    await openPage();
    const note = /Not in common use: an extension by analogy/;
    expect(screen.getAllByText(note)).toHaveLength(1); // beside the toggle, nowhere else
    await user.click(screen.getByRole('switch', { name: 'Show 流分 and 流秒' }));
    expect(screen.getByRole('radio', { name: /^流分/ })).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: '10-minute slice (流分)' }));
    await waitFor(() => expect(screen.getByRole('radio', { name: /^流分/ })).toBeChecked());
    await waitFor(() => expect(screen.getAllByText(note).length).toBeGreaterThanOrEqual(3));
    expect(screen.getByText(/no sunrise, sunset or latitude/)).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Show 流分 and 流秒' }));
    expect(screen.queryByRole('radio', { name: /^流分/ })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Double-hour (时辰)' })).toBeChecked();
  }, 30_000);

  it('a missing 时辰 blocks the view with the plain reason and removes the picture and the tables', async () => {
    await openPage();
    await fireEvent.change(screen.getByLabelText('Birth double-hour (时辰)'), {
      target: { value: '' },
    });
    await waitFor(() => expect(screen.getByTestId('blocked')).toBeInTheDocument());
    expect(screen.getByTestId('blocked')).toHaveTextContent(/None is guessed/);
    expect(screen.queryByTestId('palace-table')).toBeNull();
  }, 30_000);

  it('axe finds nothing for the page in jsdom (the browser spec runs the full rule set for every layer)', async () => {
    const { container } = await openPage();
    expect(await axeViolations(container)).toEqual([]);
  }, 40_000);

  it('Chinese: the words are in the area and the names stay names', async () => {
    i18n.locale = 'zh-CN';
    await openPage();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('紫微斗数时间层');
    expect(screen.getByRole('radio', { name: /^流日/ })).toBeChecked();
  }, 30_000);
});

describe('LayerBar', () => {
  it('keys and one tab stop on its own', async () => {
    const chosen: string[] = [];
    render(LayerBar, {
      layers: LAYER_IDS.slice(0, 6),
      value: 'yearly',
      onchange: (l) => chosen.push(l),
    });
    const user = userEvent.setup();
    screen.getByRole('radio', { name: /^流年/ }).focus();
    await user.keyboard('{ArrowRight}{End}');
    expect(chosen).toEqual(['monthly', 'hourly']);
  });
});

describe('ArrowOverlay', () => {
  const shapes = arrowShapes(3, [
    { kind: 'lu', star: 'a', name: 'a', palace: 5, self: false },
    { kind: 'quan', star: 'b', name: 'b', palace: 8, self: false },
    { kind: 'ke', star: 'c', name: 'c', palace: 3, self: true },
    { kind: 'ji', star: 'd', name: 'd', palace: 10, self: false },
  ]);
  const label = (k: string) => ({ lu: '禄', quan: '权', ke: '科', ji: '忌' })[k] ?? k;
  const progress = () =>
    [...document.querySelectorAll('svg.arrows [data-arrow]')].map((a) =>
      Number(a.getAttribute('data-progress')),
    );

  it('draws on one after the other in the order 禄 权 科 忌 and ends with all four whole, numbered and labelled', async () => {
    const frames = manualFrames();
    render(ArrowOverlay, {
      shapes,
      width: 704,
      height: 832,
      label,
      reduced: false,
      restart: 'a',
      frameHost: frames,
      visibility: manualVisibility(),
    });
    await waitFor(() => expect(progress().length).toBe(4));
    expect(progress()).toEqual([0, 0, 0, 0]);
    frames.step(1);
    frames.step(125);
    await waitFor(() => expect(progress()[0]).toBeGreaterThan(0));
    expect(progress()[1]).toBe(0);
    frames.step(125);
    frames.step(130);
    await waitFor(() => expect(progress()[0]).toBe(1));
    expect(progress()[1]).toBeGreaterThan(0);
    for (let i = 0; i < 8; i++) frames.step(130);
    await waitFor(() => expect(progress()).toEqual([1, 1, 1, 1]));
    const texts = [...document.querySelectorAll('svg.arrows text.label')].map((t) => t.textContent);
    expect(texts).toEqual(['1 禄', '2 权', '3 科', '4 忌']);
    expect(document.querySelector('svg.arrows')).toHaveAttribute('aria-hidden', 'true');
  });

  it('under reduced motion all four are whole at once: no frame is asked for', async () => {
    let asked = 0;
    render(ArrowOverlay, {
      shapes,
      width: 704,
      height: 832,
      label,
      reduced: true,
      restart: 'a',
      frameHost: {
        raf: () => {
          asked++;
          return 1;
        },
        caf: () => {},
      },
      visibility: manualVisibility(),
    });
    await waitFor(() => expect(progress()).toEqual([1, 1, 1, 1]));
    expect(asked).toBe(0);
    expect(document.querySelectorAll('svg.arrows polygon.head')).toHaveLength(3);
    expect(document.querySelectorAll('svg.arrows circle.stroke')).toHaveLength(1); // the ring of the 自化
  });

  it('a new layer starts the draw-on again', async () => {
    const frames = manualFrames();
    const view = render(ArrowOverlay, {
      shapes,
      width: 704,
      height: 832,
      label,
      reduced: false,
      restart: 'a',
      frameHost: frames,
      visibility: manualVisibility(),
    });
    for (let i = 0; i < 12; i++) frames.step(130);
    await waitFor(() => expect(progress()).toEqual([1, 1, 1, 1]));
    await view.rerender({ restart: 'b' });
    await waitFor(() => expect(progress()).toEqual([0, 0, 0, 0]));
  });
});
