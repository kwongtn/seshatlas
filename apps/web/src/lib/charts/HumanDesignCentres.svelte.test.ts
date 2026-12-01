// The centres and channels picture in the Human Design tab (MM.D, wave 4): the tab stays a table until "Picture and table" is chosen (a "Show
// the chart as" group, a "Detail" group), the choices are remembered per viewer, the nine centres and then the 36 channels are the marks (one
// tab stop, arrows in reading order, Home, End, pin and clear), the gate numbers are not marks, the two tables under the picture are its twin
// and equal core's rows cell by cell, a defined centre and a defined channel are told by a second ring and a solid line only (the same tone
// and width for all, no hue), a chart of another chart-data pack is one calm sentence and no picture, Beginner mode adds the legend and the
// (i) of a pinned centre or channel, and the print view draws the picture above the tables with no control and no (i). The payload is the
// Brussels 1992 vector of the tab (`humanDesignPayloadFixture`: computed, not a published value), calculated with the standard pack.
// `HumanDesignChart.svelte.test.ts` keeps the tables; `ChartExportButton.humandesign.svelte.test.ts` the Save dialog.
import { type ChartState, p2Findings, stripPhones } from '@seshatlas/core';
import {
  HD_CHANNEL_IDS,
  HD_STANDARD_HASH,
  HD_STANDARD_PACK,
  humanDesignCentresOf,
  humanDesignCentresRows,
  humanDesignCentresWords,
  TONE_VAR,
} from '@seshatlas/core/chartviz';
import { cleanup, render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { session } from '../api/client.svelte.js';
import { entityDetail, entityView } from '../entities/test-fixtures.js';
import { guides } from '../help/guides.svelte.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { settings as settingsStore } from '../settings.svelte.js';
import EntityCharts from './EntityCharts.svelte';
import HumanDesignChart from './HumanDesignChart.svelte';
import { PRINT_VIEW } from './print-view.js';
import { ASOF, humanDesignEntry, humanDesignPayloadFixture, ok } from './test-fixtures.js';

polyfillDialog();
installPopover();

const WORDS = humanDesignCentresWords('en');
const DEFINED_CENTRES = [1, 2, 3, 7];
const DEFINED_CHANNELS = ['11-56', '12-22', '47-64'];
const CENTRE_KEYS = Array.from({ length: 9 }, (_, i) => `hd.centre.${i + 1}`);
const CHANNEL_KEYS = HD_CHANNEL_IDS.map((id) => `hd.channel.${id}`);
const PICTURE = 'Picture and table';

/** The fixture chart as another chart-data pack calculated it: the picture is not drawn. */
const otherPack = () => {
  const p = humanDesignPayloadFixture();
  return { ...p, pack: { ...p.pack, pack: 'my-own-tables@1.0.0' } };
};

const hdFrom = {
  guide: 'human-design-glossary',
  version: '1.0.0',
  name: 'Human Design glossary',
  builtin: true,
  locale: 'en',
};
// The structural words of the four terms, as the guide writes them: what the picture shows, never what it means (P2).
const HD_TERMS = scopeView('human-design', {
  'human-design:centre': term('Centre', 'One of the nine circles on the ring.', { from: hdFrom }),
  'human-design:channel': term('Channel', 'A line joining two centres.', { from: hdFrom }),
  'human-design:gate': term('Gate', 'The number written at one end of a channel.', {
    from: hdFrom,
  }),
  'human-design:defined': term(
    'Defined',
    "Listed in the chart's own list of defined centres or channels.",
    { from: hdFrom },
  ),
});
const LIST = guideList([
  guide({
    id: 'human-design-glossary',
    ref: 'human-design-glossary@1.0.0',
    name: 'Human Design glossary',
    scope: 'human-design',
    namespaces: ['human-design'],
  }),
]);

async function mount(
  over: { payload?: unknown; locale?: 'en' | 'zh-CN' | 'zh-TW'; beginner?: boolean } = {},
) {
  settingsStore.reset();
  guides.reset();
  const entry = humanDesignEntry();
  const charts = [over.payload === undefined ? entry : { ...entry, payload: over.payload }];
  const states: ChartState[] = [ok('human-design')];
  const entity = entityView({ name: 'Ada Nobody' });
  const api = installFakeApi({
    'GET /api/settings': () =>
      settings({ ui_locale: over.locale ?? 'en', beginner_mode: over.beginner ?? false }),
    'GET /api/entities/:id/charts': ({ params }) => ({
      entity_id: params.id,
      as_of: ASOF,
      as_of_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      charts,
    }),
    'GET /api/methods': () => ({ items: [] }),
    ...(over.beginner
      ? { 'GET /api/guides': () => LIST, 'GET /api/guides/scopes/:scope': () => HD_TERMS }
      : {}),
  });
  await settingsStore.load(true);
  const view = render(EntityCharts, { entity, consent: entityDetail(entity).consent, states });
  await screen.findByRole('tablist');
  await screen.findByRole('region', {
    name:
      over.locale === 'zh-CN' ? '设计时刻' : over.locale === 'zh-TW' ? '設計時刻' : 'Design moment',
  });
  return { api, view };
}

/** The tab's panel, or the whole page for the print view, which has no tabs. */
const panel = () => screen.queryByRole('tabpanel') ?? document.body;
const svg = () => panel().querySelector('svg.scene');
const marks = () => Array.from(panel().querySelectorAll<SVGElement>('svg.scene [data-mark]'));
const keys = () => marks().map((m) => m.getAttribute('data-mark') as string);
const mark = (key: string) =>
  marks().find((m) => m.getAttribute('data-mark') === key) as SVGElement;
/** A text node as drawn: its own text, not the `<title>` of its tooltip. */
const own = (el: Element) =>
  Array.from(el.childNodes)
    .filter((n) => n.nodeType === Node.TEXT_NODE)
    .map((n) => n.textContent)
    .join('');
const texts = () => Array.from(panel().querySelectorAll('svg.scene text')).map(own);
const user = () => userEvent.setup();
const choose = async (label: string) =>
  user().click(within(panel()).getByRole('radio', { name: label }));
const open = async (over: Parameters<typeof mount>[0] = {}) => {
  const m = await mount(over);
  await choose(
    over.locale === 'zh-CN' ? '图加表格' : over.locale === 'zh-TW' ? '圖加表格' : PICTURE,
  );
  return m;
};
const stored = (name: string) =>
  Object.entries(localStorage).find(([k]) => k.endsWith(name))?.[1] as string | undefined;
/** The rows of one of the picture's two tables, every cell as written. */
const rowsOf = (name: string) =>
  Array.from(within(panel()).getByRole('table', { name }).querySelectorAll('tbody tr')).map((tr) =>
    Array.from(tr.children).map((c) => c.textContent?.trim() ?? ''),
  );
const figure = () => document.querySelector('figure') as HTMLElement;

beforeEach(() => localStorage.clear());
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  resetPopovers();
  session.reset();
  await setUiLocale('en');
});

describe('the picture choice', () => {
  it('stays a table until "Picture and table" is chosen, then offers the detail, and remembers both on this device', async () => {
    const first = await mount();
    expect(svg()).toBeNull();
    const view = within(panel()).getByRole('group', { name: 'Show the chart as' });
    expect(
      within(view)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual(['Table', PICTURE]);
    expect(within(view).getByRole('radio', { name: 'Table' })).toBeChecked();
    expect(within(panel()).queryByRole('group', { name: 'Detail' })).toBeNull();
    await choose(PICTURE);
    expect(svg()).not.toBeNull();
    expect(within(figure()).getByText(WORDS.desc, { selector: 'figcaption' })).toBeInTheDocument();
    const detail = within(panel()).getByRole('group', { name: 'Detail' });
    expect(
      within(detail)
        .getAllByRole('radio')
        .map((r) => r.closest('label')?.textContent?.trim()),
    ).toEqual(['Numbers and short names', 'Names and numbers', 'Every detail']);
    expect(within(detail).getByRole('radio', { name: 'Names and numbers' })).toBeChecked();
    await choose('Every detail');
    expect(stored('human-design.view')).toBe('picture');
    expect(stored('human-design.density')).toBe('full');
    first.view.unmount();
    cleanup();
    await mount();
    expect(within(panel()).getByRole('radio', { name: PICTURE })).toBeChecked();
    expect(within(panel()).getByRole('radio', { name: 'Every detail' })).toBeChecked();
    expect(svg()).not.toBeNull();
    await choose('Table');
    expect(svg()).toBeNull();
    expect(stored('human-design.view')).toBe('table');
  });

  it('takes the table and the default detail for a remembered word that is not one of them', async () => {
    localStorage.setItem('seshatlas.charts.human-design.view', '<b>x</b>');
    localStorage.setItem('seshatlas.charts.human-design.density', 'huge');
    await mount();
    expect(svg()).toBeNull();
    await choose(PICTURE);
    expect(within(panel()).getByRole('radio', { name: 'Names and numbers' })).toBeChecked();
  });

  it('works with the storage blocked: the table is first and the choice holds for the page', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    await mount();
    expect(svg()).toBeNull();
    await choose(PICTURE);
    expect(svg()).not.toBeNull();
  });

  it("stands above the tab's tables, which stay as they were, and its skip link leads to the twin", async () => {
    await open();
    expect(screen.getAllByRole('heading', { level: 4 }).map((h) => h.textContent)).toEqual([
      'Centres',
      'Channels',
      'Design moment',
      'At birth',
      'At the design moment',
      'Summary',
      'Angle and gates',
    ]);
    const moment = document.querySelector('[data-section=moment]') as Element;
    expect(
      figure().compareDocumentPosition(moment) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    const skip = within(panel()).getByRole('link', { name: 'Skip to the table' });
    const target = document.getElementById(skip.getAttribute('href')?.slice(1) ?? '');
    expect(target?.querySelectorAll('[data-table-twin]')).toHaveLength(2);
    expect(
      figure().compareDocumentPosition(target as Element) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});

describe('the table twin', () => {
  it("is core's rows, cell by cell: one id and one word in each row, in the order of the picture", async () => {
    await open();
    const input = humanDesignCentresOf(humanDesignPayloadFixture(), 'en');
    if (input?.status !== 'ok') throw new Error('not drawn');
    const rows = humanDesignCentresRows(input);
    expect(rows).toHaveLength(9 + 36);
    const word = (defined: boolean) => (defined ? 'Defined' : 'Not defined');
    expect(rowsOf('Centres')).toEqual(
      rows.filter((r) => r.kind === 'centre').map((r) => [r.id, word(r.defined)]),
    );
    expect(rowsOf('Channels')).toEqual(
      rows.filter((r) => r.kind === 'channel').map((r) => [r.id, word(r.defined)]),
    );
    // The heads are plain words, and no cell holds a run the redactor would read as a telephone number.
    const heads = (name: string) =>
      within(within(panel()).getByRole('table', { name }))
        .getAllByRole('columnheader')
        .map((c) => c.textContent);
    expect(heads('Centres')).toEqual(['Centre', 'Status']);
    expect(heads('Channels')).toEqual(['Channel', 'Status']);
    for (const cell of [...rowsOf('Centres'), ...rowsOf('Channels')].flat())
      expect(stripPhones(cell), cell).toBe(cell);
  });

  it('says Defined for the four centres and the three channels the chart lists, and Not defined for the rest', async () => {
    await open();
    const centres = rowsOf('Centres');
    expect(centres.map((r) => r[0])).toEqual(['1', '2', '3', '4', '5', '6', '7', '8', '9']);
    expect(centres.filter((r) => r[1] === 'Defined').map((r) => Number(r[0]))).toEqual(
      DEFINED_CENTRES,
    );
    const channels = rowsOf('Channels');
    expect(channels.map((r) => r[0])).toEqual([...HD_CHANNEL_IDS]);
    expect(channels.filter((r) => r[1] === 'Defined').map((r) => r[0])).toEqual(DEFINED_CHANNELS);
    expect(channels.filter((r) => r[1] === 'Not defined')).toHaveLength(33);
  });
});

describe('the marks', () => {
  it('are the nine centres and then the 36 channels, one tab stop, and the gate numbers are not marks', async () => {
    await open();
    expect(keys()).toEqual([...CENTRE_KEYS, ...CHANNEL_KEYS]);
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    expect(keys().some((k) => k.includes('.gate.'))).toBe(false);
    expect(svg()?.querySelectorAll('[data-key*=".gate."]')).toHaveLength(72);
  });

  it('say what the rows of the two tables say: the word and the id, then Defined or Not defined', async () => {
    await open();
    const rows = [
      ...rowsOf('Centres').map(([id, word]) => `Centre ${id}, ${word}`),
      ...rowsOf('Channels').map(([id, word]) => `Channel ${id}, ${word}`),
    ];
    expect(rows).toHaveLength(45);
    marks().forEach((m, i) => {
      expect(m, m.getAttribute('data-mark') as string).toHaveAccessibleName(rows[i] as string);
    });
    expect(marks()[0]).toHaveAccessibleName('Centre 1, Defined');
    expect(marks()[3]).toHaveAccessibleName('Centre 4, Not defined');
    expect(mark('hd.channel.11-56')).toHaveAccessibleName('Channel 11-56, Defined');
    expect(mark('hd.channel.1-8')).toHaveAccessibleName('Channel 1-8, Not defined');
  });

  it('follow the reading order: Right and Down to the next, Left and Up to the one before, Home and End, Enter pins and Esc clears', async () => {
    const u = user();
    await open();
    expect(marks().filter((m) => m.getAttribute('aria-pressed') === 'true')).toHaveLength(0);
    mark('hd.centre.1').focus();
    await u.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('hd.centre.2'));
    await u.keyboard('{ArrowDown}{ArrowLeft}{ArrowUp}{ArrowUp}');
    expect(document.activeElement).toBe(mark('hd.centre.1'));
    await u.keyboard('{End}');
    expect(document.activeElement).toBe(mark('hd.channel.47-64'));
    await u.keyboard('{ArrowRight}');
    expect(document.activeElement).toBe(mark('hd.channel.47-64'));
    await u.keyboard('{Home}{ArrowLeft}');
    expect(document.activeElement).toBe(mark('hd.centre.1'));
    mark('hd.centre.9').focus();
    await u.keyboard('{ArrowDown}');
    expect(document.activeElement).toBe(mark('hd.channel.1-8'));
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    await u.keyboard('{Enter}');
    expect(mark('hd.channel.1-8')).toHaveAttribute('aria-pressed', 'true');
    expect(within(panel()).getByText('Pinned: Channel 1-8, Not defined')).toBeInTheDocument();
    await u.keyboard('{Escape}');
    expect(mark('hd.channel.1-8')).toHaveAttribute('aria-pressed', 'false');
    await u.keyboard(' ');
    expect(mark('hd.channel.1-8')).toHaveAttribute('aria-pressed', 'true');
  });
});

describe('what is drawn', () => {
  const SIGNS = ['Defined', 'Not defined'];
  it.each([
    ['Numbers and short names', 9, 0, false],
    ['Names and numbers', 9, 72, false],
    ['Every detail', 9, 72, true],
  ] as const)(
    '%s: the numbers of the centres, the numbers of the gates at the ends, and the word beside each centre only at the most detail',
    async (detail, centreNumbers, gateNumbers, wordsBeside) => {
      await open();
      await choose(detail);
      const drawn = texts();
      // The key under the picture is drawn at every detail: its three rows, then the numbers.
      for (const row of [WORDS.legendRing, WORDS.legendSolid, WORDS.legendDashed])
        expect(drawn, row).toContain(row);
      const numbers = drawn.filter((s) => /^\d+$/.test(s));
      expect(numbers).toHaveLength(centreNumbers + gateNumbers);
      expect(drawn.filter((s) => SIGNS.includes(s))).toHaveLength(wordsBeside ? 9 : 0);
      // Every drawn text is one fixed word, or one number: nothing with data in it.
      for (const s of drawn)
        expect(
          /^\d{1,2}$/.test(s) ||
            [...SIGNS, WORDS.legendRing, WORDS.legendSolid, WORDS.legendDashed].includes(s),
          s,
        ).toBe(true);
    },
  );

  it('says the centres the chart lists with a second ring and the channels with a solid line, and nothing else tells them apart', async () => {
    await open();
    const s = svg() as SVGElement;
    const rings = Array.from(s.querySelectorAll('[data-key^="hd.centre."][data-key$=".ring"]')).map(
      (e) => e.getAttribute('data-key'),
    );
    expect(rings).toEqual(DEFINED_CENTRES.map((n) => `hd.centre.${n}.ring`));
    // One frame for each centre, the same fill, stroke and width whether it is listed or not.
    const frames = Array.from(s.querySelectorAll('[data-key^="hd.centre."][data-key$=".frame"]'));
    expect(frames).toHaveLength(9);
    const look = (els: Element[], attrs: string[]) =>
      new Set(els.map((e) => attrs.map((a) => e.getAttribute(a) ?? '').join('|')));
    expect(look(frames, ['fill', 'stroke', 'stroke-width', 'r', 'stroke-dasharray']).size).toBe(
      // only the position differs: the radius and the paint are one
      1,
    );
    // The second ring has the tone and the width of the frame.
    const ringLook = look(
      Array.from(s.querySelectorAll('[data-key^="hd.centre."][data-key$=".ring"]')),
      ['stroke', 'stroke-width'],
    );
    expect(ringLook).toEqual(look([frames[0] as Element], ['stroke', 'stroke-width']));
    // 36 lines, the same stroke and width; a dash only on the 33 the chart does not list.
    const all = Array.from(s.querySelectorAll('line')).filter((l) =>
      /^hd\.channel\.[\d-]+\.line$/.test(l.getAttribute('data-key') ?? ''),
    );
    expect(all).toHaveLength(36);
    expect(look(all, ['stroke', 'stroke-width']).size).toBe(1);
    const dashed = all.filter((l) => l.hasAttribute('stroke-dasharray'));
    expect(dashed).toHaveLength(33);
    expect(
      all.filter((l) => !l.hasAttribute('stroke-dasharray')).map((l) => l.getAttribute('data-key')),
    ).toEqual(DEFINED_CHANNELS.map((id) => `hd.channel.${id}.line`));
    expect(new Set(dashed.map((l) => l.getAttribute('stroke-dasharray'))).size).toBe(1);
  });

  it.each(['Numbers and short names', 'Names and numbers', 'Every detail'])(
    'draws names and numbers only, in the neutral tones (%s)',
    async (detail) => {
      await open();
      await choose(detail);
      for (const w of texts()) expect(p2Findings(w, 'en'), w).toEqual([]);
      for (const m of marks())
        expect(p2Findings(m.getAttribute('aria-label') as string, 'en')).toEqual([]);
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
    },
  );

  it('keeps no run of digits a redactor would read as a telephone number: the drawn texts, the names of the marks, the caption and the description', async () => {
    await open();
    await choose('Every detail');
    const all = [
      ...texts(),
      ...marks().map((m) => m.getAttribute('aria-label') as string),
      ...Array.from(panel().querySelectorAll('svg.scene title, svg.scene desc, figcaption')).map(
        (e) => e.textContent as string,
      ),
    ];
    expect(all.length).toBeGreaterThan(100);
    for (const s of all) expect(stripPhones(s), s).toBe(s);
    expect(svg()?.querySelector('desc')?.textContent).toContain('11-56, 12-22, 47-64');
  });
});

describe('a chart calculated with another chart-data pack is one calm sentence, never a half picture', () => {
  const standard = (edit: (p: ReturnType<typeof humanDesignPayloadFixture>) => void) => {
    const p = humanDesignPayloadFixture();
    edit(p);
    return p;
  };
  it.each([
    ['another pack', otherPack()],
    [
      'the standard pack under another hash',
      standard((p) => {
        p.pack = { ...p.pack, hash: 'ffffffffffffffff' };
      }),
    ],
    [
      'a channel the standard tables lack',
      standard((p) => {
        p.channels = [...p.channels, '1-2'];
      }),
    ],
    [
      'a centre the standard tables lack',
      standard((p) => {
        p.centres = [...p.centres, 'centre-10'];
      }),
    ],
  ])('%s', async (_name, payload) => {
    await open({ payload });
    expect(within(panel()).getByText(WORDS.standardOnly)).toBeInTheDocument();
    expect(svg()).toBeNull();
    expect(marks()).toHaveLength(0);
    expect(within(panel()).queryByRole('group', { name: 'Detail' })).toBeNull();
    expect(within(panel()).queryByRole('table', { name: 'Centres' })).toBeNull();
    expect(within(panel()).queryByRole('table', { name: 'Channels' })).toBeNull();
    // The tab's own tables are the record and stay as they were.
    expect(within(panel()).getByRole('region', { name: 'Summary' })).toBeInTheDocument();
    expect(await axeViolations(panel())).toEqual([]);
  });

  it('is the standard pack of the fixture for the picture, by its name and its hash', () => {
    expect(humanDesignPayloadFixture().pack.pack).toBe(HD_STANDARD_PACK);
    expect(humanDesignPayloadFixture().pack.hash).toBe(HD_STANDARD_HASH);
  });
});

describe('Beginner mode', () => {
  it('lists the four terms in the legend, gives a pinned centre and a pinned channel their (i), and adds nothing when the mode is off', async () => {
    const off = await open();
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(off.api.calls.some((c) => c.key.includes('guides'))).toBe(false);
    off.view.unmount();
    cleanup();
    const u = user();
    await mount({ beginner: true });
    await choose(PICTURE);
    await u.click(await screen.findByRole('button', { name: 'What do these symbols mean?' }));
    const legend = within(panel()).getByRole('group', { name: 'Human Design' });
    for (const [name, short] of [
      ['Centre', 'One of the nine circles on the ring.'],
      ['Channel', 'A line joining two centres.'],
      ['Gate', 'The number written at one end of a channel.'],
      ['Defined', "Listed in the chart's own list of defined centres or channels."],
    ]) {
      expect(legend, name).toHaveTextContent(name as string);
      expect(legend, name).toHaveTextContent(short as string);
    }
    // A pinned mark has the term on its own group: the centre, a defined centre, a channel.
    await u.click(mark('hd.centre.4'));
    const about = await screen.findByRole('button', { name: 'About Centre' });
    expect(about).toHaveAttribute('data-hint', 'human-design:centre');
    await u.click(about);
    expect(document.getElementById(about.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'One of the nine circles on the ring.',
    );
    await u.click(mark('hd.centre.1'));
    expect(await screen.findByRole('button', { name: 'About Centre' })).toBeInTheDocument();
    await u.click(mark('hd.channel.11-56'));
    const channel = await screen.findByRole('button', { name: 'About Channel' });
    expect(channel).toHaveAttribute('data-hint', 'human-design:channel');
    await u.click(mark('hd.channel.1-8'));
    expect(await screen.findByRole('button', { name: 'About Channel' })).toBeInTheDocument();
    expect(marks().filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
  });
});

describe('the print view', () => {
  const show = (props: Record<string, unknown> = {}, context = new Map<unknown, unknown>()) =>
    render(HumanDesignChart, {
      props: { payload: humanDesignPayloadFixture(), print: true, ...props },
      context,
    });

  it('draws the picture above the tables, with no control, at the usual detail', () => {
    show();
    expect(keys()).toEqual([...CENTRE_KEYS, ...CHANNEL_KEYS]);
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    const moment = document.querySelector('[data-section=moment]') as Element;
    expect(
      figure().compareDocumentPosition(moment) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(screen.getByRole('table', { name: 'Centres' })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Channels' })).toBeInTheDocument();
    // Names and numbers: the gate numbers are drawn, the word beside each centre is not.
    expect(texts().filter((s) => /^\d+$/.test(s))).toHaveLength(9 + 72);
    expect(texts()).not.toContain('Not defined');
  });

  it('has no (i), no legend and no guide request, whatever the mode', async () => {
    settingsStore.reset();
    guides.reset();
    const api = installFakeApi({
      'GET /api/settings': () => settings({ ui_locale: 'en', beginner_mode: true }),
      'GET /api/guides': () => LIST,
      'GET /api/guides/scopes/:scope': () => HD_TERMS,
    });
    await settingsStore.load(true);
    show({}, new Map([[PRINT_VIEW, true]]));
    await user().click(mark('hd.centre.1'));
    await new Promise((r) => setTimeout(r, 30));
    expect(document.querySelector('[data-hint], [data-chart-legend]')).toBeNull();
    expect(screen.queryByRole('button', { name: 'What do these symbols mean?' })).toBeNull();
    expect(api.calls.filter((c) => c.key.includes('guides'))).toHaveLength(0);
  });

  it('is one sentence above the tables for a chart of another pack', () => {
    show({ payload: otherPack() });
    expect(document.querySelector('svg.scene')).toBeNull();
    expect(screen.getByText(WORDS.standardOnly)).toBeInTheDocument();
    expect(screen.getAllByRole('table').length).toBeGreaterThan(0);
  });
});

describe('Print follows the picture', () => {
  it('offers the print view of the tab, with no layout, table or orientation word', async () => {
    await mount();
    const print = within(panel()).getByRole('link', { name: 'Print view' });
    expect(print.getAttribute('href')).toContain('kind=human-design');
    expect(print.getAttribute('href')).toContain(`as_of=${ASOF}`);
    expect(print.getAttribute('href')).not.toMatch(/layout|table|orientation|plate|division/);
  });
});

describe('light, dark and Chinese', () => {
  it('has no axe violation with the picture, in the light and the dark theme', async () => {
    await open();
    expect(await axeViolations()).toEqual([]);
    document.documentElement.dataset.theme = 'dark';
    try {
      expect(await axeViolations()).toEqual([]);
    } finally {
      delete document.documentElement.dataset.theme;
    }
  });

  it.each([
    ['zh-CN', '会'],
    ['zh-TW', '會'],
  ] as const)('is written in %s with the words of core, and has no %s', async (locale, banned) => {
    await open({ locale });
    await setUiLocale(locale);
    const zh = humanDesignCentresWords(locale);
    expect(within(figure()).getByText(zh.desc, { selector: 'figcaption' })).toBeInTheDocument();
    expect(rowsOf(locale === 'zh-CN' ? '中心' : '中心')[0]).toEqual(['1', zh.defined]);
    expect(rowsOf(locale === 'zh-CN' ? '通道' : '通道')).toHaveLength(36);
    expect(texts().join('')).toContain(zh.legendRing);
    expect(figure().textContent).not.toContain(banned);
    expect(marks()[0]).toHaveAccessibleName(`${zh.centre} 1${zh.comma}${zh.defined}`);
    expect(await axeViolations()).toEqual([]);
  });
});
