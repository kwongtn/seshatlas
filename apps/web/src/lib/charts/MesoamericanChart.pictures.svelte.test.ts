// The birth-day picture in the Mesoamerican tab (MM.D, wave 1): the tab stays a table until the person chooses "Picture and table"
// (remembered per viewer), the cells are the marks (one tab stop, arrows, Home and End, Enter pins, Esc clears), the picture says what the
// tables say (a cell for a row), the Dreamspell panel carries its label and its typed states, the colours are the neutral tones only, no
// sentence says what a position means, Beginner mode adds the (i) of a cell and the symbol legend, and the picture is accessible in light,
// dark and zh-CN. Payloads are core's real ones (computed, not published values; the Long Count of 2012-12-21 is 13.0.0.0.0).
// `MesoamericanChart.dreamspell.svelte.test.ts` and `EntityCharts.mesoamerican.svelte.test.ts` keep the tables.
import { type ChartState, type MesoamericanPayload, p2Findings } from '@seshatlas/core';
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
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { mesoamericanEntryOf, mesoamericanPayloadOf } from './cycles-fixtures.js';
import EntityCharts from './EntityCharts.svelte';
import { ASOF, ok } from './test-fixtures.js';

polyfillDialog();
installPopover();

async function mount(
  over: {
    payload?: MesoamericanPayload;
    locale?: 'en' | 'zh-CN' | 'zh-TW';
    beginner?: boolean;
  } = {},
) {
  settingsStore.reset();
  guides.reset();
  const entry = mesoamericanEntryOf(over.payload ?? (await mesoamericanPayloadOf('2012-12-21')));
  const states: ChartState[] = [ok('mesoamerican')];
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
      ? {
          'GET /api/guides': () => LIST,
          'GET /api/guides/scopes/:scope': () => MESO_TERMS,
        }
      : {}),
  });
  await settingsStore.load(true);
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('region', { name: 'Long Count' });
  return { api, view };
}

const from = {
  guide: 'mesoamerican-glossary',
  version: '1.0.0',
  name: 'Mesoamerican calendars glossary',
  builtin: true,
  locale: 'en',
};
const MESO_TERMS = scopeView('mesoamerican', {
  'meso:tzolkin': term(
    "Tzolk'in",
    'The 260-day count, made of a number 1 to 13 and one of twenty day signs.',
    {
      from,
    },
  ),
  'meso:dreamspell': term(
    'Dreamspell',
    'A modern 260-day count with its own arrangement of seals and tones.',
    {
      from,
    },
  ),
});
const LIST = guideList([
  guide({
    id: 'mesoamerican-glossary',
    ref: 'mesoamerican-glossary@1.0.0',
    name: 'Mesoamerican calendars glossary',
    scope: 'mesoamerican',
    namespaces: ['meso'],
  }),
]);

const panel = () => screen.getByRole('tabpanel');
const marks = () => Array.from(panel().querySelectorAll<SVGElement>('svg.scene [data-mark]'));
const mark = (key: string) =>
  marks().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
const keys = () => marks().map((m) => m.getAttribute('data-mark'));
const svg = () => panel().querySelector('svg.scene');
/** What the picture draws: its text nodes, not its title and description. */
const drawn = () =>
  Array.from(panel().querySelectorAll('svg.scene text'))
    .map((t) => t.textContent)
    .join(' ');
const choose = async (label: string) =>
  userEvent.setup().click(within(panel()).getByRole('radio', { name: label }));
const KEYS = [
  'meso.a.lc.baktun',
  'meso.a.lc.katun',
  'meso.a.lc.tun',
  'meso.a.lc.winal',
  'meso.a.lc.day',
  'meso.a.tzolkin',
  'meso.a.haab',
  'meso.a.round',
  'meso.a.group',
  'meso.a.lord',
  'meso.a.bearer',
  'meso.a.aztec',
  'meso.b.centre',
  'meso.b.top',
  'meso.b.left',
  'meso.b.right',
  'meso.b.bottom',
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
        'Mesoamerican birth day: the traditional count, then the Dreamspell count.',
        {
          selector: 'figcaption',
        },
      ),
    ).toBeInTheDocument();
    // The tables are still there beneath it: the picture is a second view of the same numbers.
    expect(within(panel()).getByRole('region', { name: 'Long Count' })).toBeInTheDocument();
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Picture and table' })).toBeChecked();
    expect(svg()).not.toBeNull();
    await choose('Table');
    expect(svg()).toBeNull();
  });

  it('leads the skip link to the tables, and draws fewer words at the lowest detail, remembered', async () => {
    const first = await mount();
    await choose('Picture and table');
    const skip = within(panel()).getByRole('link', { name: 'Skip to the table' });
    const target = document.getElementById(skip.getAttribute('href')?.slice(1) ?? '');
    expect(target).toBeTruthy();
    expect(target?.querySelector('[data-section=long_count]')).not.toBeNull();
    expect(drawn()).toContain('Traditional count');
    await choose('Numerals and numbers only');
    expect(drawn()).not.toContain('Traditional count');
    expect(drawn()).not.toContain('baktun');
    first.view.unmount();
    await mount();
    expect(within(panel()).getByRole('radio', { name: 'Numerals and numbers only' })).toBeChecked();
    await choose('Every detail');
    expect(drawn()).toContain('Correlation');
  });
});

describe('the cells as marks', () => {
  it('are the twelve cells of the traditional page and the five of the Dreamspell cross, in reading order, with one tab stop', async () => {
    await mount();
    await choose('Picture and table');
    expect(keys()).toEqual(KEYS);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(marks()[0]).toHaveAttribute('tabindex', '0');
  });

  it('follow the arrows by where the cells sit, Home and End, Enter and Space pin, Esc clears, and nothing is pinned until it is pinned', async () => {
    const user = userEvent.setup();
    await mount();
    await choose('Picture and table');
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    mark('meso.a.lc.baktun').focus();
    await user.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('meso.a.lc.katun'));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await user.keyboard('{ArrowLeft}{ArrowLeft}'); // nothing left of the first column
    expect(document.activeElement).toBe(mark('meso.a.lc.baktun'));
    await user.keyboard('{End}');
    expect(document.activeElement).toBe(mark('meso.b.bottom'));
    await user.keyboard('{Home}');
    expect(document.activeElement).toBe(mark('meso.a.lc.baktun'));
    // The cross: the centre, and the four places round it.
    mark('meso.b.centre').focus();
    await user.keyboard('{ArrowUp}');
    expect(document.activeElement).toBe(mark('meso.b.top'));
    await user.keyboard('{ArrowDown}{ArrowLeft}');
    expect(document.activeElement).toBe(mark('meso.b.left'));
    await user.keyboard('{ArrowRight}{ArrowRight}');
    expect(document.activeElement).toBe(mark('meso.b.right'));
    await user.keyboard('{ArrowLeft}{ArrowDown}');
    expect(document.activeElement).toBe(mark('meso.b.bottom'));
    // Pin and clear.
    mark('meso.a.tzolkin').focus();
    await user.keyboard('{Enter}');
    expect(mark('meso.a.tzolkin')).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText(/^Pinned: Tzolk'in 4 Ajaw/)).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(mark('meso.a.tzolkin')).toHaveAttribute('aria-pressed', 'false');
    await user.keyboard(' ');
    expect(mark('meso.a.tzolkin')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('the picture says what the tables say (a cell for a row)', () => {
  /** The value cell of a table row of a section of the tab, by its row head. */
  const cell = (section: string, head: string | RegExp) => {
    const row = within(panel().querySelector(`[data-section=${section}]`) as HTMLElement)
      .getAllByRole('row')
      .find((r) => within(r).queryByRole('rowheader', { name: head }));
    return within(row as HTMLElement)
      .getByRole('cell')
      .textContent?.trim() as string;
  };
  const label = (key: string) => mark(key).getAttribute('aria-label') as string;

  it('every cell of the traditional page holds the numbers and names of its table', async () => {
    await mount();
    await choose('Picture and table');
    // The Long Count: five columns, the values of the one row the table writes as 13.0.0.0.0.
    const values = cell('long_count', 'Long Count').split('.');
    const units = cell('long_count', 'Units, in order').split('.');
    expect(values).toEqual(['13', '0', '0', '0', '0']);
    ['baktun', 'katun', 'tun', 'winal'].forEach((unit, i) => {
      expect(units[i]).toBe(unit);
      expect(label(`meso.a.lc.${unit}`)).toBe(`${unit} ${values[i]}`);
    });
    expect(label('meso.a.lc.day')).toBe(`day ${values[4]}`); // the table's last unit is `kin`; the picture says "day" (never "kin": the Dreamspell word)
    // The Tzolk'in: the number and the sign of its table, and the position 13 * (group - 1) + day of the group table.
    const group = Number(cell('thirteen_day_group', 'Group').match(/^\d+/)?.[0]);
    const inGroup = Number(cell('thirteen_day_group', 'Day').match(/^\d+/)?.[0]);
    const position = 13 * (group - 1) + inGroup;
    expect(label('meso.a.tzolkin')).toBe(
      `Tzolk'in ${cell('tzolkin', 'Number')} ${cell('tzolkin', 'Sign')}, position ${position} of 260`,
    );
    expect(position).toBe(160);
    expect(label('meso.a.haab')).toBe(
      `Haab ${cell('haab', 'Day').match(/^\d+/)?.[0]} ${cell('haab', 'Period')}`,
    );
    expect(label('meso.a.round')).toBe(
      `Calendar Round ${cell('calendar_round', "Tzolk'in")}, ${cell('calendar_round', 'Haab')}`,
    );
    expect(label('meso.a.group')).toBe(`Thirteen-day group group ${group} of 20, day ${inGroup}`);
    expect(label('meso.a.lord')).toBe(`Lord of the Night ${cell('lord_of_night', 'Designation')}`);
    expect(label('meso.a.bearer')).toBe(`Year bearer ${cell('year_bearer', 'Day')}`);
    expect(label('meso.a.aztec')).toBe(
      `Aztec day ${cell('aztec', 'Day')}, group ${cell('aztec', 'Group').replace(/^(\d+) of 20$/, '$1 of 20')}`,
    );
  });

  it('every cell of the cross holds the kin, the tone number and the seal of its row of the Dreamspell table, nothing else', async () => {
    await mount();
    await choose('Picture and table');
    const rows = within(
      within(panel()).getByRole('region', {
        name: 'Dreamspell count (modern, 1990), not the traditional count',
      }),
    )
      .getAllByRole('row')
      .slice(1);
    const bySlot = ['centre', 'top', 'left', 'right', 'bottom'];
    expect(rows).toHaveLength(5);
    for (const row of rows) {
      const head = within(row).getByRole('rowheader').textContent as string;
      const [kin, tone, seal] = within(row)
        .getAllByRole('cell')
        .map((c) => c.textContent?.trim() as string);
      const slot = bySlot.find((s) => s === head.toLowerCase()) as string;
      expect(label(`meso.b.${slot}`)).toBe(
        `${head}: kin ${kin}, tone ${tone?.match(/^\d+/)?.[0]}, ${seal}`,
      );
    }
  });

  it('the cross and the page keep their counts apart: "position n of 260" for the traditional one, "kin" for the Dreamspell one', async () => {
    await mount();
    await choose('Picture and table');
    const text = drawn();
    expect(text).toContain('position 160 of 260');
    expect(text).toContain('Dreamspell count (modern, 1990), not the traditional count');
    for (const key of KEYS.filter((k) => k.startsWith('meso.a.')))
      expect(label(key)).not.toMatch(/kin \d/);
    for (const key of KEYS.filter((k) => k.startsWith('meso.b.')))
      expect(label(key)).not.toMatch(/position/);
  });
});

describe('the typed states of the Dreamspell panel', () => {
  it('says there is no kin on 29 February, and draws no cell for the cross', async () => {
    await mount({ payload: await mesoamericanPayloadOf('2024-02-29') });
    await choose('Picture and table');
    expect(drawn()).toContain('No Dreamspell kin on 29 February');
    expect(keys().filter((k) => k?.startsWith('meso.b.centre'))).toEqual([]);
    expect(keys().filter((k) => k?.startsWith('meso.a.'))).toHaveLength(12);
    expect(await axeViolations(panel())).toEqual([]);
  });

  it('says the count is not in this chart for a payload stored without the block, and the page is otherwise whole', async () => {
    const old: Partial<MesoamericanPayload> = await mesoamericanPayloadOf('2012-12-21');
    delete old.dreamspell;
    delete old.labels?.dreamspell;
    await mount({ payload: old as MesoamericanPayload });
    await choose('Picture and table');
    expect(drawn()).toContain('The Dreamspell count is not in this chart');
    expect(keys().filter((k) => k?.startsWith('meso.a.'))).toHaveLength(12);
    expect(within(panel()).getByRole('region', { name: 'Long Count' })).toBeInTheDocument();
  });
});

describe('nothing in the picture says what a position means, and no hue tells one cell from another', () => {
  it('draws names and numbers only: every word passes the P2 check, and only the neutral tones are used', async () => {
    await mount();
    await choose('Picture and table');
    await choose('Every detail');
    const words = Array.from(panel().querySelectorAll('svg.scene text')).map(
      (t) => t.textContent as string,
    );
    expect(words.length).toBeGreaterThan(60);
    for (const w of words) expect(p2Findings(w, 'en'), w).toEqual([]);
    for (const m of marks())
      expect(p2Findings(m.getAttribute('aria-label') as string, 'en')).toEqual([]);
    expect(drawn()).not.toMatch(/\b(means?|meaning|destiny of|fate|luck|good|bad|lucky)\b/i);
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
  it('shows the (i) of a pinned cell that has a term, and the symbol legend, and nothing when the mode is off', async () => {
    const off = await mount();
    await choose('Picture and table');
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    off.view.unmount();
    cleanup();
    const user = userEvent.setup();
    const on = await mount({ beginner: true });
    await choose('Picture and table');
    await screen.findByRole('button', { name: 'What do these symbols mean?' });
    await user.click(mark('meso.a.tzolkin'));
    const about = await screen.findByRole('button', { name: "About Tzolk'in" });
    await user.click(about);
    expect(document.getElementById(about.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'The 260-day count',
    );
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(on.api.calls.some((c) => c.key === 'GET /api/guides/scopes/:scope')).toBe(true);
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

  it('is written in zh-CN with the words of core, and has no axe violation', async () => {
    await setUiLocale('zh-CN');
    i18n.locale = 'zh-CN';
    settingsStore.reset();
    const payload = await mesoamericanPayloadOf('2012-12-21');
    const entry = mesoamericanEntryOf(payload);
    const entity = entityView();
    installFakeApi({
      'GET /api/settings': () => settings({ ui_locale: 'zh-CN' }),
      'GET /api/entities/:id/charts': ({ params }) => ({
        entity_id: params.id,
        as_of: ASOF,
        as_of_at: `${ASOF}T12:00:00+08:00`,
        tz: 'Asia/Kuala_Lumpur',
        charts: [entry],
      }),
      'GET /api/methods': () => ({ items: [] }),
    });
    await settingsStore.load(true);
    render(EntityCharts, {
      entity,
      consent: entityDetail(entity).consent,
      states: [ok('mesoamerican')],
    });
    await screen.findByRole('tablist');
    await screen.findByRole('region', { name: '长计历' });
    await userEvent.setup().click(within(panel()).getByRole('radio', { name: '图加表格' }));
    expect(
      within(panel()).getByText('中美洲历法出生日：先是传统历法，再是 Dreamspell 计数。', {
        selector: 'figcaption',
      }),
    ).toBeInTheDocument();
    expect(drawn()).toContain('第 160 位，共 260 位');
    expect(drawn()).toContain('Dreamspell 计数（现代，1990 年），不是传统计数');
    expect(panel().querySelector('.mm')?.textContent).not.toContain('会');
    await waitFor(async () => expect(await axeViolations()).toEqual([]));
  });
});
