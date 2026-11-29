// "Pictures from imported packs" on the chart page (CP phase 3, ADR-0134 items 5 and 7): the ONE section under a provider's chart, shown only
// when the person chose a kind whose pack draws that provider (installing a pack adds nothing, and with no choice nothing is asked of the
// server), the three example packs drawn from payloads core's providers write (Mesoamerican, Feng Shui, Human Design: computed, not published
// values), the table twin that says what the marks say, the credit line and the label "drawn by the pack" always, the calm note of a pack that is
// gone, unreadable or for another version, the pack's own options (a change redraws), and only the neutral tones. Core's own `evaluateDiagram`
// is the oracle for what is drawn.
import type { DiagramPackFiles } from '@seshatlas/core';
import {
  diagramCreditLine,
  diagramFilesFromText,
  evaluateDiagram,
  parseChartDiagram,
  TONE_VAR,
} from '@seshatlas/core/chartviz';
import { cleanup, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { guides } from '../help/guides.svelte.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { diagramPacks } from './diagram-packs.svelte.js';
import { type ExampleName, exampleText, kindOfPack, packFiles } from './diagram-test-fixtures.js';
import {
  drawn,
  figure,
  LIST,
  marks,
  mount,
  ONE,
  panel,
  rows,
  section,
  type Tab,
  TITLE,
} from './diagram-test-mount.js';

polyfillDialog();
installPopover();

/** Core's own drawing of the same pack, chart and choices: the oracle of the table twin. */
const oracle = (
  p: DiagramPackFiles,
  payload: unknown,
  language: 'en' | 'zh-CN' = 'en',
  options: Record<string, string> = {},
) => {
  const parsed = parseChartDiagram(diagramFilesFromText(p.files).files, { packId: p.summary.id });
  return evaluateDiagram(parsed.pack as NonNullable<typeof parsed.pack>, payload, {
    language,
    density: 'labelled',
    options,
    providerVersion: '1',
  });
};

beforeEach(() => {
  localStorage.clear();
});
afterEach(async () => {
  cleanup();
  await setUiLocale('en');
});

describe('where the section shows', () => {
  const maya = packFiles('maya-numerals');
  const compass = packFiles('feng-shui-compass');

  it('is not in the page, and nothing is asked of the server, while no kind is chosen (installing a pack adds nothing)', async () => {
    const { api } = await mount({ tab: 'mesoamerican', packs: [maya, compass] });
    expect(within(panel()).queryByRole('heading', { name: TITLE })).toBeNull();
    expect(api.callsTo(LIST)).toHaveLength(0);
    expect(api.callsTo(ONE)).toHaveLength(0);
  });

  it('is not under a tab whose provider the chosen pack does not draw', async () => {
    // A Feng Shui compass is chosen; the Mesoamerican tab does not show it, and the pack's file view is not even read there.
    const { api } = await mount({
      tab: 'mesoamerican',
      packs: [maya, compass],
      chosen: [kindOfPack(compass)],
    });
    await waitFor(() => expect(api.callsTo(LIST)).toHaveLength(1));
    await Promise.resolve();
    expect(within(panel()).queryByRole('heading', { name: TITLE })).toBeNull();
    expect(api.callsTo(ONE)).toHaveLength(0);
  });

  it('is under the tab whose provider the chosen pack draws, with the figure of that kind only', async () => {
    await mount({
      tab: 'mesoamerican',
      packs: [maya, compass],
      chosen: [kindOfPack(maya), kindOfPack(compass)],
    });
    const s = await waitFor(() => section());
    expect(within(s).getAllByRole('heading', { level: 4 })).toHaveLength(1);
    expect(s.querySelectorAll('[data-kind]')).toHaveLength(1);
    expect(s.querySelector('[data-kind]')?.getAttribute('data-kind')).toBe(kindOfPack(maya));
  });

  it('says nothing for a chosen kind that no installed pack draws (it has no provider to stand under)', async () => {
    await mount({
      tab: 'mesoamerican',
      packs: [maya],
      chosen: ['pack:gone-pack/some-kind'],
    });
    await waitFor(() => expect(diagramPacks.list).toBe('ready'));
    expect(within(panel()).queryByRole('heading', { name: TITLE })).toBeNull();
  });
});

describe('the three example packs, drawn from the payloads of core', () => {
  it.each([
    ['maya-numerals', 'mesoamerican'],
    ['feng-shui-compass', 'feng-shui'],
    ['human-design-centres', 'human-design'],
  ] as const satisfies readonly (readonly [ExampleName, Tab])[])(
    '%s: the picture, its table twin (a row for each mark), the label and the credit line',
    async (name, tab) => {
      const p = packFiles(name);
      const { entry } = await mount({ tab, packs: [p], chosen: [kindOfPack(p)] });
      const s = await drawn();
      const expected = oracle(p, entry.payload);
      // The marks of the picture are the engine's marks, all focusable, and the table has one row for each, in the same order.
      expect(marks(s).map((m) => m.getAttribute('data-mark'))).toEqual(
        expected.marks.map((m) => m.key),
      );
      expect(expected.marks.length).toBeGreaterThan(0);
      expect(rows(s).map((r) => r.getAttribute('data-key'))).toEqual(
        expected.marks.map((m) => m.key),
      );
      expect(rows(s).map((r) => Array.from(r.children).map((c) => c.textContent))).toEqual(
        expected.table.rows.map((r) => r.cells),
      );
      expect(s.querySelector('caption')).toHaveTextContent(expected.table.caption);
      expect(Array.from(s.querySelectorAll('thead th')).map((th) => th.textContent)).toEqual(
        expected.table.columns,
      );
      // Whose picture it is, and its credits, under the picture.
      expect(
        within(s).getByText(`Drawn by pack ${p.summary.id} 1.0.0, imported by an administrator.`),
      ).toBeInTheDocument();
      expect(s.querySelector('[data-credit-line]')?.textContent).toBe(
        diagramCreditLine({ id: p.summary.id, version: p.summary.version }, p.summary.credits),
      );
      expect(s).toHaveTextContent(
        /Layout: licence CC0-1\.0, by The Seshatlas project\. Use: shared\./,
      );
      // The table is what the skip link leads to.
      const twin = s.querySelector('.twin') as HTMLElement;
      expect(figure(s).querySelector('.skip-link')?.getAttribute('href')).toBe(`#${twin.id}`);
    },
  );

  it('draws the shell of the art for each zero of the Long Count (13.0.0.0.0 has four), and a bar-and-dot numeral for the rest', async () => {
    const p = packFiles('maya-numerals');
    const { entry } = await mount({
      tab: 'mesoamerican',
      packs: [p],
      chosen: [kindOfPack(p)],
      day: '2012-12-21',
    });
    const s = await drawn();
    const lc = (entry.payload as { long_count: Record<string, number> }).long_count;
    expect(lc).toMatchObject({ baktun: 13, katun: 0, tun: 0, winal: 0, kin: 0 });
    await waitFor(() => expect(s.querySelector('svg.scene')).not.toBeNull());
    // An art item is a group of its paths: one group for each zero, none for the 13 (two bars and three dots).
    expect(s.querySelectorAll('svg.scene g[data-key^="lc.zero."]')).toHaveLength(4);
    expect(s.querySelectorAll('svg.scene rect[data-key^="lc.bar.baktun"]')).toHaveLength(2);
    expect(s.querySelectorAll('svg.scene circle[data-key^="lc.dot.baktun"]')).toHaveLength(3);
  });

  it('draws in Simplified Chinese when the chart language is, from the payload labels the pack reads', async () => {
    const p = packFiles('feng-shui-compass');
    const { entry } = await mount({
      tab: 'feng-shui',
      packs: [p],
      chosen: [kindOfPack(p)],
      locale: 'zh-CN',
    });
    const s = await drawn('来自已导入资料包的图');
    const expected = oracle(p, entry.payload, 'zh-CN');
    expect(rows(s).map((r) => Array.from(r.children).map((c) => c.textContent))).toEqual(
      expected.table.rows.map((r) => r.cells),
    );
  });
});

describe('the pack is the pack, never the app', () => {
  it('shows the label and the credits under a picture the pack cannot draw (another version of the data), and nothing else in its place', async () => {
    const p = packFiles('maya-numerals');
    await mount({
      tab: 'mesoamerican',
      packs: [p],
      chosen: [kindOfPack(p)],
      entry: (e) => ({ ...e, provider_version: '2' }),
    });
    const s = await waitFor(() => section());
    await waitFor(() =>
      expect(s).toHaveTextContent(
        'This pack was written for another version of this chart’s data, so it draws nothing.',
      ),
    );
    expect(s.querySelector('svg.scene')).toBeNull();
    expect(s.querySelector('[data-credit-line]')).not.toBeNull();
    expect(s).toHaveTextContent('Drawn by pack diagram-maya-numerals 1.0.0');
    // The built-in picture of the tab (its tables) is as it was.
    expect(within(panel()).getByRole('region', { name: 'Long Count' })).toBeInTheDocument();
  });

  it('says "not available any more" for a pack that was removed after the list, and the tab is untouched', async () => {
    const p = packFiles('maya-numerals');
    await mount({ tab: 'mesoamerican', packs: [p], chosen: [kindOfPack(p)], gone: [p.summary.id] });
    const s = await waitFor(() => section());
    await waitFor(() => expect(s).toHaveTextContent('This pack is not available any more.'));
    expect(s.querySelector('svg.scene')).toBeNull();
    expect(s.querySelector('[data-credit-line]')).not.toBeNull();
    expect(within(panel()).getByRole('region', { name: 'Long Count' })).toBeInTheDocument();
  });

  it('says a pack this build cannot compile is unreadable, never throws, and keeps the credits', async () => {
    const good = packFiles('maya-numerals');
    const files = {
      ...exampleText('maya-numerals'),
      './diagram.yaml': exampleText('maya-numerals')['./diagram.yaml']?.replace(
        'schema: seshatlas/diagram/v1',
        'schema: seshatlas/diagram/v9',
      ) as string,
    };
    // The server's own summary (the pack passed at install); the files it sends now are another release's.
    await mount({ tab: 'mesoamerican', packs: [{ ...good, files }], chosen: [kindOfPack(good)] });
    const s = await waitFor(() => section());
    await waitFor(() =>
      expect(s).toHaveTextContent(
        'This version of the app cannot read this pack, so it draws nothing.',
      ),
    );
    expect(s.querySelector('svg.scene')).toBeNull();
    expect(s.querySelector('[data-credit-line]')).not.toBeNull();
  });

  it('shows a credit source as text and never as a link', async () => {
    const p = packFiles('maya-numerals');
    const withSource: DiagramPackFiles = {
      ...p,
      summary: {
        ...p.summary,
        credits: p.summary.credits.map((c) => ({ ...c, source: 'https://example.org/art/shell' })),
      },
    };
    await mount({ tab: 'mesoamerican', packs: [withSource], chosen: [kindOfPack(p)] });
    const s = await waitFor(() => section());
    await waitFor(() =>
      expect(s).toHaveTextContent(
        'Source: https://example.org/art/shell (shown as text, not as a link).',
      ),
    );
    expect(s.querySelector('.credits a')).toBeNull();
    expect(s.querySelector('a[href^="http"]')).toBeNull();
  });

  it('shows personal use as such in the credits and in the credit line', async () => {
    const p = packFiles('maya-numerals');
    const personal: DiagramPackFiles = {
      ...p,
      summary: {
        ...p.summary,
        use: 'personal',
        shareable: false,
        credits: p.summary.credits.map((c) => ({ ...c, use: 'personal' as const })),
      },
    };
    await mount({ tab: 'mesoamerican', packs: [personal], chosen: [kindOfPack(p)] });
    const s = await waitFor(() => section());
    await waitFor(() => expect(s.querySelector('[data-credit-line]')).not.toBeNull());
    expect(s.querySelector('[data-credit-line]')?.textContent).toContain('(personal use)');
    expect(s).toHaveTextContent('Use: personal only.');
  });
});

describe("the pack's own options", () => {
  it('has a select for each declared option, and a change redraws (South at the top, then North)', async () => {
    const p = packFiles('feng-shui-compass');
    const user = userEvent.setup();
    const { entry } = await mount({ tab: 'feng-shui', packs: [p], chosen: [kindOfPack(p)] });
    const s = await drawn();
    const select = within(s).getByRole('combobox', { name: 'orientation' }) as HTMLSelectElement;
    expect(Array.from(select.options).map((o) => o.value)).toEqual(['south_up', 'north_up']);
    expect(select.value).toBe('south_up');
    const before = figure(s).querySelector('svg.scene')?.innerHTML;
    expect(before).toBeTruthy();
    await user.selectOptions(select, 'north_up');
    await waitFor(() => expect(figure(s).querySelector('svg.scene')?.innerHTML).not.toBe(before));
    // The same picture core draws for that word, and the rows (one for each mark) are still the marks.
    const expected = oracle(p, entry.payload, 'en', { orientation: 'north_up' });
    expect(marks(s).map((m) => m.getAttribute('data-mark'))).toEqual(
      expected.marks.map((m) => m.key),
    );
    expect(figure(s).querySelector('svg.scene [data-key="ring.outer"]')).not.toBeNull();
  });

  it('has the three details, and a smaller detail draws fewer words', async () => {
    const p = packFiles('feng-shui-compass');
    const user = userEvent.setup();
    await mount({ tab: 'feng-shui', packs: [p], chosen: [kindOfPack(p)] });
    const s = await drawn();
    const words = () => Array.from(s.querySelectorAll('svg.scene text')).length;
    const labelled = words();
    await user.click(within(s).getByRole('radio', { name: 'Marks only' }));
    await waitFor(() => expect(words()).toBeLessThanOrEqual(labelled));
    expect(within(s).getByRole('radio', { name: 'Marks only' })).toBeChecked();
  });
});

describe('the figure', () => {
  it('is one tab stop with arrows over the marks, and Enter pins one', async () => {
    const p = packFiles('maya-numerals');
    const user = userEvent.setup();
    await mount({ tab: 'mesoamerican', packs: [p], chosen: [kindOfPack(p)] });
    const s = await drawn();
    const all = marks(s);
    expect(all.length).toBeGreaterThan(2);
    expect(all.filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
    (all[0] as SVGElement).focus();
    await user.keyboard('{ArrowDown}');
    expect(document.activeElement).not.toBe(all[0]);
    expect(all).toContain(document.activeElement);
    await user.keyboard('{Enter}');
    expect((document.activeElement as SVGElement).getAttribute('aria-pressed')).toBe('true');
  });

  it('uses only the scene’s tones: every fill and stroke is a tone variable, never a colour', async () => {
    for (const [name, tab] of [
      ['maya-numerals', 'mesoamerican'],
      ['feng-shui-compass', 'feng-shui'],
      ['human-design-centres', 'human-design'],
    ] as const) {
      cleanup();
      const p = packFiles(name);
      await mount({ tab, packs: [p], chosen: [kindOfPack(p)] });
      const s = await drawn();
      const vars = new Set(Object.values(TONE_VAR));
      const paints = Array.from(s.querySelectorAll('svg.scene [fill], svg.scene [stroke]'))
        .flatMap((el) => [el.getAttribute('fill'), el.getAttribute('stroke')])
        .filter((v): v is string => v !== null && v !== 'none');
      expect(paints.length).toBeGreaterThan(0);
      for (const v of paints) {
        const m = /^var\((--[a-z0-9-]+)(?:, var\((--[a-z0-9-]+)\))?\)$/.exec(v);
        expect(m, `${name}: ${v}`).not.toBeNull();
        expect(vars.has((m?.[2] ?? m?.[1]) as string), `${name}: ${v}`).toBe(true);
      }
    }
  });

  it('has no accessibility violations', async () => {
    const p = packFiles('feng-shui-compass');
    await mount({ tab: 'feng-shui', packs: [p], chosen: [kindOfPack(p)] });
    await drawn();
    expect(await axeViolations(section())).toEqual([]);
  });
});

describe('the (i) of a mark, only where an installed guide explains its term', () => {
  // The compass with a term id on each sector letter (the pack writes the id out; the words come from a guide pack, never from the pack).
  const withTerms = () => {
    const files = exampleText('feng-shui-compass');
    files['./diagram.yaml'] = (files['./diagram.yaml'] as string).replace(
      'size: 11, tone: muted, anchor: middle,\n          mark:',
      'size: 11, tone: muted, anchor: middle, term: "compass:sector",\n          mark:',
    );
    expect(files['./diagram.yaml']).toContain('term: "compass:sector"');
    return packFiles('feng-shui-compass', { files });
  };
  const from = {
    guide: 'compass-terms',
    version: '1.0.0',
    name: 'Compass terms',
    builtin: false,
    locale: 'en',
  };
  const GUIDE = guideList([
    guide({
      id: 'compass-terms',
      ref: 'compass-terms@1.0.0',
      name: 'Compass terms',
      scope: 'feng-shui',
      namespaces: ['compass'],
      builtin: false,
    }),
  ]);
  const VIEW = scopeView('feng-shui', {
    'compass:sector': term('Sector', 'One of the eight sectors of the compass ring.', { from }),
  });
  const hint = () => screen.queryByRole('button', { name: 'About Sector' });

  it('shows the (i) of a pinned mark when a guide serves its namespace, with the guide’s text and not the pack’s', async () => {
    installPopover();
    resetPopovers();
    guides.reset();
    const p = withTerms();
    const user = userEvent.setup();
    await mount({
      tab: 'feng-shui',
      packs: [p],
      chosen: [kindOfPack(p)],
      settings: { beginner_mode: true },
      extra: {
        'GET /api/guides': () => GUIDE,
        'GET /api/guides/scopes/:scope': () => VIEW,
      },
    });
    const s = await drawn();
    await user.click(
      marks(s).find((m) => m.getAttribute('data-mark') === 'sector.letter.0') as SVGElement,
    );
    const about = await screen.findByRole('button', { name: 'About Sector' });
    await user.click(about);
    expect(document.getElementById(about.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'One of the eight sectors of the compass ring.',
    );
  });

  it('shows no (i), no legend and no dead end when no guide serves the namespace (the pack alone explains nothing)', async () => {
    installPopover();
    resetPopovers();
    guides.reset();
    const p = withTerms();
    const user = userEvent.setup();
    const { api } = await mount({
      tab: 'feng-shui',
      packs: [p],
      chosen: [kindOfPack(p)],
      settings: { beginner_mode: true },
      extra: { 'GET /api/guides': () => guideList([]) },
    });
    const s = await drawn();
    await user.click(
      marks(s).find((m) => m.getAttribute('data-mark') === 'sector.letter.0') as SVGElement,
    );
    await waitFor(() => expect(api.callsTo('GET /api/guides').length).toBeGreaterThan(0));
    expect(hint()).toBeNull();
    expect(within(s).queryByRole('button', { name: 'What do these symbols mean?' })).toBeNull();
    expect(s.querySelector('[data-hint]')).toBeNull();
  });
});

describe('a pack the server accepted', () => {
  it('is not refused here for a Chinese attribution (the server allows the outlined set), and its credit line says it as written', async () => {
    const files = exampleText('maya-numerals');
    files['./diagram.yaml'] = (files['./diagram.yaml'] as string).replace(
      'attribution: "Layout by the Seshatlas project, CC0"',
      'attribution: "布局：Seshatlas 项目，CC0"',
    );
    expect(files['./diagram.yaml']).toContain('布局');
    const p = packFiles('maya-numerals', { files });
    await mount({ tab: 'mesoamerican', packs: [p], chosen: [kindOfPack(p)] });
    const s = await drawn();
    expect(s.querySelector('[data-credit-line]')?.textContent).toContain(
      'layout CC0-1.0 布局：Seshatlas 项目，CC0',
    );
    expect(s).not.toHaveTextContent('cannot read this pack');
  });
});
