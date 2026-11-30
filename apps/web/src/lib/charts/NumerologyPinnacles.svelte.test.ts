// The pinnacles and challenges picture in the Numerology tab (MM.D, wave 2): the tab stays a table until the person chooses "Picture and
// table" (remembered per viewer), the life path, the four bands and the four challenges are the marks (one tab stop, arrows, Home and End,
// pin and clear), the picture says what the tab's tables say (one number in each cell, a master number drawn like any other), a payload
// with no date of birth is one calm sentence, no hue tells one band from another, Beginner mode adds the (i) of a mark and the symbol
// legend, and the picture is accessible in light, dark and zh-CN. Payloads are the probe numbers of `test-fixtures.ts` (computed, not a
// published value). `NumerologyChart.svelte.test.ts` keeps the tables.
import { type ChartState, type NumerologyPayload, p2Findings } from '@seshatlas/core';
import { TONE_VAR } from '@seshatlas/core/chartviz';
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { guides } from '../help/guides.svelte.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import {
  ASOF,
  numerologyEntry,
  numerologyPayloadFixture,
  numerologySpellingOnlyPayloadFixture,
  ok,
} from './test-fixtures.js';

polyfillDialog();
installPopover();

async function mount(
  over: { payload?: NumerologyPayload; locale?: 'en' | 'zh-CN' | 'zh-TW'; beginner?: boolean } = {},
) {
  settingsStore.reset();
  guides.reset();
  const entry = numerologyEntry(over.payload ?? numerologyPayloadFixture());
  const states: ChartState[] = [ok('numerology')];
  const entity = entityView();
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({ ui_locale: over.locale ?? 'en', beginner_mode: over.beginner ?? false }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts: [entry],
    }),
    'GET /api/methods': () => ({ items: [] }),
    ...(over.beginner
      ? { 'GET /api/guides': () => LIST, 'GET /api/guides/scopes/:scope': () => TERMS }
      : {}),
  });
  await settingsStore.load(true);
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('table', { name: /Birth date numbers|出生日期数字/ });
  return { api, view };
}

const from = {
  guide: 'numerology-glossary',
  version: '1.0.0',
  name: 'Numerology glossary',
  builtin: true,
  locale: 'en',
};
const TERMS = scopeView('numerology', {
  'numerology:life-path': term('Life Path', 'The number worked out from the whole date of birth.', {
    from,
  }),
  'numerology:pinnacle': term('Pinnacle', 'One of four spans of age, each with its number.', {
    from,
  }),
  'numerology:challenge': term('Challenge', 'One of four numbers worked out from the date.', {
    from,
  }),
  'numerology:compound-number': term('Compound number', 'The number a total was reduced from.', {
    from,
  }),
});
const LIST = guideList([
  guide({
    id: 'numerology-glossary',
    ref: 'numerology-glossary@1.0.0',
    name: 'Numerology glossary',
    scope: 'numerology',
    namespaces: ['numerology'],
  }),
]);

const panel = () => screen.getByRole('tabpanel');
const svg = () => panel().querySelector('svg.scene');
const marks = () => Array.from(panel().querySelectorAll<SVGElement>('svg.scene [data-mark]'));
const keys = () => marks().map((m) => m.getAttribute('data-mark') as string);
const mark = (key: string) =>
  marks().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
const drawn = () =>
  Array.from(panel().querySelectorAll('svg.scene text'))
    .map((t) => t.textContent)
    .join(' ');
const choose = async (label: string) =>
  userEvent.setup().click(within(panel()).getByRole('radio', { name: label }));
const rowsOf = (name: string) =>
  Array.from(within(panel()).getByRole('table', { name }).querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const KEYS = [
  'numerology.life-path',
  'numerology.pinnacle.1',
  'numerology.pinnacle.2',
  'numerology.pinnacle.3',
  'numerology.pinnacle.4',
  'numerology.challenge.1',
  'numerology.challenge.2',
  'numerology.challenge.3',
  'numerology.challenge.4',
];

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  resetPopovers();
  await setUiLocale('en');
});

describe('the view switch', () => {
  it('opens as the table it always was, shows the picture above the tables when chosen, and remembers the choice', async () => {
    const first = await mount();
    expect(svg()).toBeNull();
    expect(within(panel()).getByRole('radio', { name: 'Table' })).toBeChecked();
    await choose('Picture and table');
    expect(svg()).not.toBeNull();
    expect(
      within(panel()).getByText(
        'Numerology: the life path, the four pinnacles by age, and the four challenges.',
        { selector: 'figcaption' },
      ),
    ).toBeInTheDocument();
    // The tables are still there beneath it: the picture is a second view of the same numbers.
    expect(within(panel()).getByRole('table', { name: 'Pinnacles' })).toBeInTheDocument();
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Picture and table' })).toBeChecked();
    expect(svg()).not.toBeNull();
    await choose('Table');
    expect(svg()).toBeNull();
  });

  it('leads the skip link to the pinnacles table, and draws fewer words at the lowest detail, remembered', async () => {
    const first = await mount();
    await choose('Picture and table');
    const skip = within(panel()).getByRole('link', { name: 'Skip to the table' });
    const target = document.getElementById(skip.getAttribute('href')?.slice(1) ?? '');
    expect(target).toBeTruthy();
    expect(target).toHaveTextContent('Pinnacles');
    expect(drawn()).toContain('Pinnacles by age, and challenges');
    await choose('Numbers and short names');
    expect(drawn()).not.toContain('Pinnacles by age, and challenges');
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Numbers and short names' })).toBeChecked();
    await choose('Every detail');
    expect(drawn()).toContain('Pythagorean');
  });
});

describe('the marks', () => {
  it('are the life path, the four bands and the four challenges, in reading order, with one tab stop', async () => {
    await mount();
    await choose('Picture and table');
    expect(keys()).toEqual(KEYS);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(marks()[0]).toHaveAttribute('tabindex', '0');
  });

  it('follow the arrows by where the cells sit, Home and End, Enter and Space pin, Esc clears, and nothing is pinned until it is', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    mark('numerology.pinnacle.1').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('numerology.pinnacle.2'));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(document.activeElement).toBe(mark('numerology.life-path'));
    await user.keyboard('{ArrowLeft}'); // nothing left of the life path
    expect(document.activeElement).toBe(mark('numerology.life-path'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(mark('numerology.challenge.4'));
    await user.keyboard('{ArrowLeft}');
    expect(document.activeElement).toBe(mark('numerology.challenge.3'));
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement?.getAttribute('data-mark')).toMatch(/^numerology\.pinnacle\./);
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(mark('numerology.life-path'));
    await user.keyboard('{Enter}');
    expect(mark('numerology.life-path')).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText(/^Pinned: Life path 7, compound 34/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(mark('numerology.life-path')).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard(' ');
    expect(mark('numerology.life-path')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('the picture says what the tables say', () => {
  it('every mark holds the numbers and ages of its row, one number to a cell of the table', async () => {
    await mount();
    await choose('Picture and table');
    const label = (key: string) => mark(key).getAttribute('aria-label');
    const date = rowsOf('Birth date numbers');
    const life = date.find((r) => r[0] === 'Life Path') as string[];
    expect(label('numerology.life-path')).toBe(`Life path ${life[1]}, compound ${life[2]}`);
    rowsOf('Pinnacles').forEach((r, i) => {
      const [nth, n, compound, first, last] = r;
      expect(nth).toBe(String(i + 1));
      const ages = /^none$/i.test(last ?? '')
        ? `from age ${first}, no end age`
        : `age ${first} to ${last}`;
      expect(label(`numerology.pinnacle.${i + 1}`), `pinnacle ${nth}`).toBe(
        `Pinnacle ${nth}: ${n}, compound ${compound}, ${ages}`,
      );
    });
    rowsOf('Challenges').forEach((r, i) => {
      expect(label(`numerology.challenge.${i + 1}`)).toBe(`Challenge ${r[0]}: ${r[1]}`);
    });
    // The challenges have no ages in the picture, as the payload holds none.
    for (let i = 1; i <= 4; i++) expect(label(`numerology.challenge.${i}`)).not.toMatch(/age/);
  });

  it('draws a master number like any other: the same outline for the band of 33 as for the others', async () => {
    await mount();
    await choose('Picture and table');
    const frame = (key: string) => svg()?.querySelector(`[data-key="${key}.frame"]`);
    const look = (key: string) => [
      frame(key)?.getAttribute('stroke'),
      frame(key)?.getAttribute('stroke-width'),
      frame(key)?.getAttribute('fill'),
    ];
    expect(look('numerology.pinnacle.2')).toEqual(look('numerology.pinnacle.1'));
    expect(look('numerology.pinnacle.2')).toEqual(look('numerology.pinnacle.3'));
    expect(within(panel()).queryByText(/master/i, { selector: 'svg *' })).toBeNull();
  });

  it('reads only the numbers of the date: no name number is in the picture', async () => {
    await mount();
    await choose('Picture and table');
    await choose('Every detail');
    expect(drawn()).not.toMatch(/Expression|Soul Urge|Personality|Maturity|Bridge|Karmic/i);
    for (const m of marks()) expect(m.getAttribute('aria-label')).not.toMatch(/Expression|Soul/);
  });
});

describe('the typed states', () => {
  it('a chart with no date of birth is one frame with one sentence and one mark, never a half picture', async () => {
    await mount({ payload: numerologySpellingOnlyPayloadFixture() });
    await choose('Picture and table');
    expect(keys()).toEqual(['numerology.state']);
    expect(marks()[0]?.getAttribute('aria-label')).toBe('Add a date of birth');
    expect(drawn()).toContain('Add a date of birth');
    expect(
      svg()?.querySelector('[data-key^="numerology.pinnacle"], [data-key^="numerology.challenge"]'),
    ).toBeNull();
    expect(await axeViolations(panel())).toEqual([]);
  });

  it('is a calm note when the date numbers are only partly there', async () => {
    const p = numerologyPayloadFixture();
    await mount({
      payload: { ...p, challenges: { status: 'unavailable', reason: 'birth_required' } },
    });
    await choose('Picture and table');
    expect(svg()).toBeNull();
    expect(
      within(panel()).getByText(
        'No picture can be drawn from this chart. The tables say what is missing.',
      ),
    ).toBeInTheDocument();
  });
});

describe('nothing in the picture says what a number means, and no hue tells one band from another', () => {
  it('draws names and numbers only: every word passes the P2 check, and only the neutral tones are used', async () => {
    await mount();
    await choose('Picture and table');
    await choose('Every detail');
    const words = Array.from(panel().querySelectorAll('svg.scene text')).map(
      (t) => t.textContent as string,
    );
    expect(words.length).toBeGreaterThan(20);
    for (const w of words) expect(p2Findings(w, 'en'), w).toEqual([]);
    for (const m of marks())
      expect(p2Findings(m.getAttribute('aria-label') as string, 'en')).toEqual([]);
    expect(drawn()).not.toMatch(/\b(means?|meaning|good|bad|lucky|strong|weak|destiny)\b/i);
    const neutral = new Set(
      ['ink', 'muted', 'faint', 'line', 'line.strong', 'paper', 'face'].map(
        (tone) => `var(${TONE_VAR[tone as keyof typeof TONE_VAR]})`,
      ),
    );
    const used = new Set<string>();
    for (const el of Array.from(svg()?.querySelectorAll('[fill], [stroke]') ?? []))
      for (const attr of ['fill', 'stroke']) {
        const v = el.getAttribute(attr);
        if (v && v !== 'none') used.add(v);
      }
    expect(used.size).toBeGreaterThan(2);
    for (const v of used) expect(neutral, v).toContain(v);
  });
});

describe('Beginner mode', () => {
  it('shows the (i) of a pinned band and the symbol legend, and nothing when the mode is off', async () => {
    const off = await mount();
    await choose('Picture and table');
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    off.view.unmount();
    cleanup();
    const user = userEvent.setup();
    const on = await mount({ beginner: true });
    await choose('Picture and table');
    await user.click(await screen.findByRole('button', { name: 'What do these symbols mean?' }));
    const legend = within(panel()).getByRole('group', { name: 'Numerology' });
    for (const name of ['Life Path', 'Pinnacle', 'Challenge', 'Compound number'])
      expect(legend, name).toHaveTextContent(name);
    await user.click(mark('numerology.pinnacle.2'));
    const about = await screen.findByRole('button', { name: 'About Pinnacle' });
    await user.click(about);
    expect(document.getElementById(about.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'One of four spans of age',
    );
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(on.api.calls.some((c) => c.key === 'GET /api/guides/scopes/:scope')).toBe(true);
  });
});

describe('the links of the tab', () => {
  it('offers Save as a picture and the print view, and the print address names the tab', async () => {
    await mount();
    expect(screen.getByRole('button', { name: 'Save as a picture' })).toBeInTheDocument();
    const print = within(panel()).getByRole('link', { name: 'Print view' });
    await waitFor(() =>
      expect(print).toHaveAttribute('href', expect.stringContaining('kind=numerology')),
    );
    expect(print.getAttribute('href')).toContain(`as_of=${ASOF}`);
    expect(print.getAttribute('href')).not.toMatch(/layout|orientation|plate/);
  });
});

describe('light, dark and Chinese', () => {
  it('has no axe violation with the picture, in the light and the dark theme', async () => {
    await mount();
    await choose('Picture and table');
    expect(await axeViolations()).toEqual([]);
    document.documentElement.dataset.theme = 'dark';
    try {
      expect(await axeViolations()).toEqual([]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it('is written in zh-CN with the words of core, and no 会', async () => {
    await mount({ locale: 'zh-CN' });
    await choose('图加表格');
    expect(
      within(panel()).getByText('数字命理：生命路径数，按年龄的四个巅峰数，和四个挑战数。', {
        selector: 'figcaption',
      }),
    ).toBeInTheDocument();
    expect(drawn()).toContain('按年龄的巅峰数，与挑战数');
    expect(panel().querySelector('.nmp')?.textContent).not.toContain('会');
    expect(await axeViolations()).toEqual([]);
  });
});
