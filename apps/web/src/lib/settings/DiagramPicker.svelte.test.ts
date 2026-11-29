// Settings > Charts > Pictures from imported packs (CP phase 3, ADR-0134 item 7): the list of installed diagram packs with their credits, the
// one box for each picture a pack draws (a tick saves `chart_diagrams.kinds`), the "not shareable" badge, the chosen kind whose pack is gone,
// the empty state, and the choice kept whole across quick ticks and across the other saves of the settings document.
import { AppError, type DiagramPackSummary, type Settings } from '@seshatlas/core';
import { diagramNameText } from '@seshatlas/core/chartviz';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { diagramPacks } from '../charts/diagram-packs.svelte.js';
import { packFiles } from '../charts/diagram-test-fixtures.js';
import ToastHost from '../components/ToastHost.svelte';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import DiagramPicker from './DiagramPicker.svelte';

beforeEach(() => diagramPacks.reset());
afterEach(async () => {
  await setUiLocale('en');
  i18n.locale = 'en';
});

const MAYA = packFiles('maya-numerals').summary;
const COMPASS = packFiles('feng-shui-compass').summary;
const MAYA_NAME = diagramNameText(MAYA.name, 'en') as string;
const COMPASS_NAME = diagramNameText(COMPASS.name, 'en') as string;
const KIND_MAYA = MAYA.kinds[0]?.kind as string;
const KIND_COMPASS = COMPASS.kinds[0]?.kind as string;
const PERSONAL: DiagramPackSummary = {
  ...COMPASS,
  id: 'my-private-pack',
  version: '0.3.0',
  name: 'My private picture',
  shareable: false,
  use: 'personal',
  credits: [
    {
      what: 'layout',
      licence: 'LicenseRef-mine',
      author: 'A. Author',
      attribution: 'Drawn by A. Author',
      use: 'personal',
    },
  ],
  kinds: COMPASS.kinds.map((k) => ({
    ...k,
    kind: 'pack:my-private-pack/picture' as typeof k.kind,
  })),
};

async function open(
  over: {
    stored?: string[];
    packs?: DiagramPackSummary[];
    list?: 'fails';
    putFails?: boolean;
    slowPut?: boolean;
    zh?: boolean;
  } = {},
) {
  let doc: Settings = fx.settings({
    ...(over.zh && { ui_locale: 'zh-CN' as const }),
    ...(over.stored && { chart_diagrams: { kinds: over.stored as never } }),
  });
  let release: () => void = () => {};
  const gate = new Promise<void>((r) => {
    release = r;
  });
  const api = installFakeApi({
    'GET /api/settings': () => doc,
    'GET /api/chart-diagrams': () => {
      if (over.list === 'fails') throw new AppError('INTERNAL');
      return { items: over.packs ?? [MAYA, COMPASS] };
    },
    'PUT /api/settings': async ({ body }) => {
      if (over.slowPut) await gate;
      if (over.putFails) throw new AppError('INTERNAL');
      doc = { ...doc, ...(body as object) } as Settings;
      return doc;
    },
  });
  settings.reset();
  await settings.load(true);
  const view = render(DiagramPicker);
  render(ToastHost);
  return { api, release, doc: () => doc, ...view };
}
const section = () => screen.findByRole('region', { name: 'Pictures from imported packs' });
const puts = (api: Awaited<ReturnType<typeof open>>['api']) =>
  api
    .callsTo('PUT /api/settings')
    .map(
      (c) =>
        (c.input as { body: { chart_diagrams?: { kinds: string[] } } }).body.chart_diagrams?.kinds,
    );

describe('the list', () => {
  it('shows each pack with its name, id and version, the chart it draws, the licence and author of each credit, and that an administrator imported it', async () => {
    await open();
    const r = within(await section());
    const maya = within(await r.findByRole('group', { name: MAYA_NAME }));
    expect(maya.getByText(`${MAYA.id}@${MAYA.version}`)).toBeInTheDocument();
    expect(maya.getByText('Draws the chart of: Mesoamerican calendars.')).toBeInTheDocument();
    expect(
      maya.getByText('Imported by an administrator, for every account on this server.'),
    ).toBeInTheDocument();
    const credits = maya.getByRole('list', { name: `Credits of ${MAYA_NAME}` });
    for (const c of MAYA.credits) {
      expect(credits).toHaveTextContent(c.licence);
      expect(credits).toHaveTextContent(c.author);
    }
    expect(maya.getByRole('checkbox', { name: MAYA_NAME })).not.toBeChecked();
    expect(
      within(await r.findByRole('group', { name: COMPASS_NAME })).getByText(
        `${COMPASS.id}@${COMPASS.version}`,
      ),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('says plainly that a pack for personal use only is left out of the mirror, and says nothing of the kind for a shared one', async () => {
    await open({ packs: [MAYA, PERSONAL] });
    const r = within(await section());
    const mine = within(await r.findByRole('group', { name: 'My private picture' }));
    expect(mine.getByText('Personal use only: the mirror leaves it out')).toBeInTheDocument();
    expect(mine.getByRole('list', { name: 'Credits of My private picture' })).toHaveTextContent(
      'Use: personal only',
    );
    expect(
      within(r.getByRole('group', { name: MAYA_NAME })).queryByText(/the mirror leaves it out/),
    ).toBeNull();
  });

  it('shows credits and a source address as text, never as markup or a link', async () => {
    const evil: DiagramPackSummary = {
      ...MAYA,
      id: 'evil',
      name: 'Evil <img src=x onerror=alert(1)>',
      credits: [
        {
          what: 'art',
          licence: 'CC0-1.0',
          author: '<b>Mallory</b>',
          source: 'https://example.com/<script>',
          attribution: '<img src=x onerror=alert(1)>',
          use: 'shared',
        },
      ],
      kinds: MAYA.kinds.map((k) => ({ ...k, kind: 'pack:evil/numerals' as typeof k.kind })),
    };
    const { container } = await open({ packs: [evil] });
    const r = within(await section());
    await r.findByRole('group');
    expect(container.querySelector('img, b, script, a[href*="example"]')).toBeNull();
    expect(container).toHaveTextContent('by <b>Mallory</b>');
    expect(container).toHaveTextContent(
      'Source: https://example.com/<script> (shown as text, not as a link).',
    );
    expect(container).toHaveTextContent('Evil <img src=x onerror=alert(1)>');
  });

  it('says there are none, and where to import one, when no pack is installed', async () => {
    await open({ packs: [] });
    expect(
      await within(await section()).findByText(
        'No diagram packs are installed. An administrator can import one under Packs.',
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });

  it('says only that the list failed when it did, and calls nothing "not available"', async () => {
    await open({ list: 'fails', stored: [KIND_MAYA] });
    const r = within(await section());
    expect(await r.findByRole('alert')).toBeInTheDocument();
    expect(r.queryByText('Chosen, but not available')).toBeNull();
    expect(r.queryByRole('checkbox')).toBeNull();
  });
});

describe('the choice', () => {
  it('ticks a picture: one save of the group with that kind, the rest of the settings as they were', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = await open();
    const r = within(await section());
    await user.click(await r.findByRole('checkbox', { name: MAYA_NAME }));
    await waitFor(() => expect(puts(api)).toEqual([[KIND_MAYA]]));
    const sent = (api.callsTo('PUT /api/settings')[0]?.input as { body: object } | undefined)?.body;
    expect(sent).toMatchObject({
      ...settings.toInput(fx.settings()),
      chart_diagrams: { kinds: [KIND_MAYA] },
    });
    expect(
      await screen.findByText('The choice of pictures from imported packs is saved.'),
    ).toBeInTheDocument();
    expect(r.getByRole('checkbox', { name: MAYA_NAME })).toBeChecked();
  });

  it('unticks a picture: the kind leaves the group, the other stays, in the order they were chosen', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = await open({ stored: [KIND_COMPASS, KIND_MAYA] });
    const r = within(await section());
    expect(await r.findByRole('checkbox', { name: MAYA_NAME })).toBeChecked();
    await user.click(r.getByRole('checkbox', { name: COMPASS_NAME }));
    await waitFor(() => expect(puts(api)).toEqual([[KIND_MAYA]]));
    await user.click(r.getByRole('checkbox', { name: COMPASS_NAME }));
    await waitFor(() => expect(puts(api)).toEqual([[KIND_MAYA], [KIND_MAYA, KIND_COMPASS]]));
  });

  it('keeps the first tick when a second comes at once: the boxes are off while a save runs, then the next save holds both', async () => {
    const user = userEvent.setup({ delay: null });
    const { api, release } = await open({ slowPut: true });
    const r = within(await section());
    const a = await r.findByRole('checkbox', { name: MAYA_NAME });
    const b = r.getByRole('checkbox', { name: COMPASS_NAME });
    await user.click(a);
    await waitFor(() => expect(b).toBeDisabled());
    await user.click(b); // refused by the browser: it is disabled
    expect(api.callsTo('PUT /api/settings')).toHaveLength(1);
    release();
    await waitFor(() => expect(b).toBeEnabled());
    await user.click(b);
    await waitFor(() => expect(puts(api)).toEqual([[KIND_MAYA], [KIND_MAYA, KIND_COMPASS]]));
  });

  it('puts the box back when the save fails, and says so', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = await open({ putFails: true });
    const r = within(await section());
    const box = await r.findByRole('checkbox', { name: MAYA_NAME });
    await user.click(box);
    await waitFor(() => expect(api.callsTo('PUT /api/settings')).toHaveLength(1));
    expect(await r.findByRole('alert')).toBeInTheDocument();
    expect(box).not.toBeChecked();
  });

  it('lists a chosen kind that no installed pack draws, with a calm note, and lets the person remove it', async () => {
    const user = userEvent.setup({ delay: null });
    const gone = 'pack:removed-pack/picture';
    const { api } = await open({ stored: [KIND_MAYA, gone] });
    const r = within(await section());
    const lost = within(await r.findByRole('group', { name: 'Chosen, but not available' }));
    expect(lost.getByText(gone)).toBeInTheDocument();
    expect(
      lost.getByText(/Not available: the pack is not installed, is switched off/),
    ).toBeInTheDocument();
    const box = lost.getByRole('checkbox');
    expect(box).toBeChecked();
    await user.click(box);
    await waitFor(() => expect(puts(api)).toEqual([[KIND_MAYA]]));
    await waitFor(() =>
      expect(screen.queryByRole('group', { name: 'Chosen, but not available' })).toBeNull(),
    );
  });

  it('lists a chosen kind that is gone even when no pack is installed at all', async () => {
    await open({ packs: [], stored: ['pack:removed-pack/picture'] });
    const r = within(await section());
    expect(await r.findByRole('group', { name: 'Chosen, but not available' })).toBeInTheDocument();
    expect(r.getByText(/No diagram packs are installed/)).toBeInTheDocument();
  });

  it('makes the chart page read the list of packs again after a change, so a new pack shows without a reload', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = await open();
    const r = within(await section());
    await r.findByRole('checkbox', { name: MAYA_NAME });
    const lists = () => api.callsTo('GET /api/chart-diagrams').length;
    diagramPacks.kindOf(KIND_MAYA as never); // the chart page asks once
    const before = lists();
    diagramPacks.kindOf(KIND_MAYA as never);
    expect(lists()).toBe(before);
    await user.click(r.getByRole('checkbox', { name: MAYA_NAME }));
    await waitFor(() => expect(puts(api)).toHaveLength(1));
    diagramPacks.kindOf(KIND_MAYA as never);
    expect(lists()).toBe(before + 1);
  });
});

describe('the words', () => {
  it('are in Chinese too', async () => {
    await setUiLocale('zh-CN');
    await open({ packs: [PERSONAL], zh: true });
    const r = within(await screen.findByRole('region', { name: '来自已导入资料包的图' }));
    expect(await r.findByText('仅限个人使用：镜像不含它')).toBeInTheDocument();
    expect(r.getByText('由管理员导入，服务器上的每个账号都能看到。')).toBeInTheDocument();
  });
});
