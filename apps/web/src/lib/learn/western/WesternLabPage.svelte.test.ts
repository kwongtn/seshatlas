// The Western lab as a page: the controls, the wheel (bare while a control is held, the labelled figure at rest), the readout tables,
// the notes, the live region, and axe, in English and Chinese. The server is a fake that answers with real recorded windows.
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { tick } from 'svelte';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { i18n, loadArea, setUiLocale } from '../../i18n/index.svelte.js';
import { FakeClock } from '../fake-clock.js';
import { manualVisibility } from '../visibility.js';
import { Frames, fakeServer, flush, NOON } from './lab-harness.js';
import WesternLabPage from './WesternLabPage.svelte';

beforeAll(async () => {
  await loadArea('learn');
  await loadArea('charts');
});
afterEach(async () => {
  await setUiLocale('en');
  i18n.locale = 'en';
});

async function open(over: { hash?: string; answer?: Parameters<typeof fakeServer>[0] } = {}) {
  const clock = new FakeClock(NOON);
  const frames = new Frames();
  const server = fakeServer(over.answer);
  const user = userEvent.setup({ advanceTimers: (ms) => clock.advance(ms) });
  const view = render(WesternLabPage, {
    hash: over.hash ?? '',
    clock,
    fetcher: server.fetcher,
    frameHost: frames,
    visibility: manualVisibility(),
    viewerZone: 'Asia/Kuala_Lumpur',
  });
  const settle = async (rounds = 6) => {
    for (let i = 0; i < rounds; i++) {
      frames.run();
      await flush();
      await tick();
    }
  };
  await settle();
  return { ...view, clock, frames, server, user, settle };
}

describe('the page', () => {
  it('opens live on a sandbox: a heading, the invented place, the two clocks, the instant, and the chart as a labelled figure', async () => {
    await open();
    expect(screen.getByRole('heading', { level: 1, name: 'Western lab' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('Sampleton is an invented place');
    const timer = screen.getByRole('timer');
    expect(timer).toHaveTextContent('2026-03-01 13:00 at Sampleton, Europe/Berlin (UTC+1)');
    expect(timer).toHaveTextContent('Following the clock');
    expect(
      screen.getByText(/20:00 on this device's clock, Asia\/Kuala_Lumpur \(UTC\+8\)/),
    ).toBeInTheDocument();
    expect(screen.getByText('The instant: 2026-03-01 12:00 UTC')).toBeInTheDocument();
    // the full figure at rest, with its caption and its tables twin
    expect(screen.getAllByRole('figure').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Pause' })).toBeInTheDocument();
    expect(screen.getByTestId('options-in-use')).toHaveTextContent(
      'Options in use: House system Placidus; zodiac tropical',
    );
  });

  it('every control has a name with its unit and range, a typed twin and step buttons; the keys are said once', async () => {
    await open();
    const sliders = screen.getAllByRole('slider');
    expect(sliders.map((s) => s.getAttribute('aria-label'))).toEqual([
      'Date, in days, from 1000-01-02 to 3000-12-30',
      "Time of day on the place's clock, in minutes, from 00:00 to 23:59",
      'Latitude, in degrees, north positive, from -89 to 89',
      'Longitude, in degrees, east positive, from -180 to 180',
    ]);
    for (const s of sliders) expect(s).toHaveAccessibleDescription(/Arrow keys move one step/);
    expect(screen.getByLabelText('Date: type a value')).toHaveValue('2026-03-01');
    expect(screen.getByLabelText("Time of day on the place's clock: type a value")).toHaveValue(
      '13:00',
    );
    expect(screen.getByRole('combobox', { name: 'Time zone of the place' })).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'House system' })).toHaveValue('placidus');
    expect(
      screen.getByText(/Changing the time zone keeps the clock reading and moves the instant/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Years 1000 to 3000|The years 1000 to 3000 are computed/),
    ).toBeInTheDocument();
  });

  it('the readout is the text alternative: sign to the second, house, speed with retrograde in words, applying or separating', async () => {
    await open();
    const table = screen.getByRole('table', { name: 'Positions' });
    const sun = within(table).getByRole('row', { name: /^Sun/ });
    expect(sun).toHaveTextContent(/Pisces \d+° \d\d′ \d\d″/);
    expect(within(table).getByRole('row', { name: /^Ascendant/ })).toBeInTheDocument();
    expect(table).toHaveTextContent(/[+-]\d+\.\d{3}, (direct|retrograde)/);
    const aspects = screen.getByRole('table', { name: 'Aspects' });
    expect(aspects).toHaveTextContent(/applying|separating|exact/);
    expect(aspects).toHaveTextContent(/(tight|medium|wide): orb \d+\.\d\d° of at most/);
    expect(screen.getByText(/Source of the numbers: interpolated/)).toBeInTheDocument();
  });

  it('while a control is held the wheel is the bare picture in an aria-hidden wrapper; at rest it is the figure again', async () => {
    const { user, clock, settle, server } = await open();
    const time = screen.getByRole('slider', { name: /Time of day/ });
    time.focus();
    await user.keyboard('{ArrowRight}');
    await settle(2);
    expect(screen.getByText(/Drawing while a control moves/)).toBeInTheDocument();
    expect(document.querySelector('.bare')).toHaveAttribute('aria-hidden', 'true');
    expect(document.querySelector('.bare svg')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByRole('figure')).toBeNull();
    // the tables still say where everything is while it moves
    expect(screen.getByRole('table', { name: 'Positions' })).toBeInTheDocument();
    clock.advance(300);
    await settle();
    expect(screen.queryByText(/Drawing while a control moves/)).toBeNull();
    expect(screen.getAllByRole('figure').length).toBeGreaterThan(0);
    expect(server.count('exact')).toBe(1);
    await waitFor(() =>
      expect(screen.getByText(/Source of the numbers: exact/)).toBeInTheDocument(),
    );
    expect(screen.getByRole('timer')).toHaveTextContent('Set by hand');
    expect(screen.getByRole('button', { name: 'Follow now' })).toBeInTheDocument();
  });

  it('one polite message after a stop, built from the catalog; none per key press', async () => {
    const { user, clock, settle } = await open();
    const time = screen.getByRole('slider', { name: /Time of day/ });
    // The lab's own live region: the last polite, atomic status in the page (the figure has a live line of its own).
    const region = () =>
      [...document.querySelectorAll('[role="status"][aria-live="polite"][aria-atomic="true"]')].at(
        -1,
      );
    time.focus();
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    await settle(2);
    expect(region()?.textContent?.trim()).toBe('');
    clock.advance(300);
    await settle();
    expect(region()?.textContent).toMatch(/^Ascendant \d+ deg \w+ \d+ min/);
  });

  it('the polar fallback is said in words when the latitude passes the circle', async () => {
    const { user, settle, clock } = await open();
    const twin = screen.getByLabelText('Latitude: type a value') as HTMLInputElement;
    await user.clear(twin);
    await user.type(twin, '67{Enter}');
    clock.advance(300);
    await settle();
    // the recorded polar window is for the exact request of the fake: the note comes from the payload the server sent back
    expect(
      screen.getByText(/Polar range, beyond 66.56 degrees|Beyond 66.56 degrees north or south/),
    ).toBeInTheDocument();
  });

  it('a stale or failed server is said in words and Try again is offered', async () => {
    let down = false;
    const { user, settle, clock } = await open({
      answer: () => (down ? { ok: false, error: { kind: 'offline' } } : undefined),
    });
    down = true;
    const time = screen.getByRole('slider', { name: /Time of day/ });
    time.focus();
    await user.keyboard('{ArrowRight}');
    clock.advance(300);
    await settle();
    expect(
      screen.getByText(/This lab needs the server: it could not be reached/),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
    // the chart on screen is still the last one that could be drawn
    expect(screen.getByRole('table', { name: 'Positions' })).toBeInTheDocument();
  });
});

describe('the clock controls and the strip', () => {
  it('Pause holds the chart and asks for the exact numbers once; Follow now returns; Freeze turns live into a fixed instant', async () => {
    const { user, clock, settle, server } = await open();
    await user.click(screen.getByRole('button', { name: 'Pause' }));
    await settle();
    expect(screen.getByRole('timer')).toHaveTextContent('Paused');
    expect(server.count('exact')).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Follow now' }));
    await settle();
    expect(screen.getByRole('timer')).toHaveTextContent('Following the clock');
    await user.click(screen.getByRole('button', { name: 'Freeze this moment' }));
    await settle();
    expect(screen.getByRole('timer')).toHaveTextContent('Set by hand');
    void clock;
  });

  it('after a stop the strip says what changed in the words of the catalog, and the sidereal time is under the tables', async () => {
    const { user, clock, settle } = await open();
    const time = screen.getByRole('slider', { name: /Time of day/ });
    time.focus();
    await user.keyboard('{PageUp}');
    clock.advance(300);
    await settle();
    expect(screen.getByTestId('strip')).toHaveTextContent(
      /^Since the last stop: Ascendant \d+ deg \w+ \d+ min/,
    );
    expect(screen.getByTestId('ramc')).toHaveTextContent(/Local sidereal time \d\d:\d\d:\d\d/);
  });
});

describe('accessibility', () => {
  it('has no axe violation at rest, while a control is held, and in Chinese', async () => {
    const { user, clock, settle } = await open();
    expect(await axeViolations()).toEqual([]);
    const time = screen.getByRole('slider', { name: /Time of day/ });
    time.focus();
    await user.keyboard('{ArrowRight}');
    await settle(2);
    expect(await axeViolations()).toEqual([]);
    clock.advance(300);
    await settle();
    await setUiLocale('zh-CN');
    await tick();
    expect(screen.getByRole('heading', { level: 1, name: '西方占星实验室' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
