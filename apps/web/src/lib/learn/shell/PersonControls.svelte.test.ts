// "Use a person's chart" (plan 8) as a component: one explicit button, a picker over the existing endpoints, a banner (a status region)
// that names whose data is on screen, the switch that hides the name, the notes about what the record does not know, and the way back.
// Nothing is written: every request is a GET, and the GET of the person's record is marked no-store.
import { cleanup, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { installFakeApi } from '../../../test/fake-api.js';
import { entityDetail, entityView } from '../../entities/test-fixtures.js';
import { i18n, loadArea } from '../../i18n/index.svelte.js';
import { polyfillDialog } from '../../llm/test-fixtures.svelte.js';
import PersonControls from './PersonControls.svelte';
import { learnPerson } from './person.svelte.js';

polyfillDialog();
beforeAll(() => loadArea('learn'));
beforeEach(() => learnPerson.clear());
afterEach(() => {
  cleanup();
  learnPerson.clear();
  i18n.locale = 'en';
  vi.unstubAllGlobals();
});

const ID = '0192f3b2-7c1e-7e00-8000-000000000001';
const ada = (over: Record<string, unknown> = {}, birth: Record<string, unknown> = {}) =>
  entityView({
    id: ID,
    name: 'Ada Quill',
    gender: 'female',
    birth: {
      datetime: '2000-08-16T04:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
      location: { lat: 3.139, lon: 101.687 },
      ...birth,
    },
    ...over,
  });

function server(entity = ada()) {
  return installFakeApi({
    'GET /api/entity-suggestions': () => [
      { id: ID, type: 'person', name: entity.name, aliases: [] },
    ],
    'GET /api/entities/:id': () => entityDetail(entity),
  });
}

async function choose(user: ReturnType<typeof userEvent.setup>, name = 'Ada Quill') {
  await user.click(screen.getByRole('button', { name: 'Use a person’s chart' }));
  const dialog = screen.getByRole('dialog', { name: 'Use a person’s chart' });
  await user.type(within(dialog).getByRole('combobox', { name: 'Person' }), name.slice(0, 3));
  await user.click(await within(dialog).findByRole('option', { name: new RegExp(name) }));
}

describe('the sandbox, before anything is loaded', () => {
  it('says the sandbox person is fictional in a status region, and has one button and no switch', () => {
    render(PersonControls);
    expect(screen.getByRole('status')).toHaveTextContent('Showing the sandbox person (fictional).');
    expect(screen.getAllByRole('button', { name: 'Use a person’s chart' })).toHaveLength(1);
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Back to the sandbox person' }),
    ).not.toBeInTheDocument();
  });

  it('opening the picker explains what happens: memory only, nothing saved, sent only to the app’s server', async () => {
    server();
    const user = userEvent.setup();
    render(PersonControls);
    await user.click(screen.getByRole('button', { name: 'Use a person’s chart' }));
    const dialog = screen.getByRole('dialog', { name: 'Use a person’s chart' });
    expect(dialog).toHaveAccessibleDescription(/this tab’s memory/);
    expect(dialog).toHaveAccessibleDescription(/Nothing is saved or changed/);
    expect(dialog).toHaveAccessibleDescription(/forgets it/);
  });
});

describe('a person loaded', () => {
  it('the banner names the person, the record is read with one no-store GET, and nothing is written', async () => {
    const fake = server();
    const user = userEvent.setup();
    render(PersonControls);
    await choose(user);
    const banner = await screen.findByRole('status', { name: '' });
    expect(banner).toHaveTextContent('Showing the birth data of Ada Quill');
    expect(banner).toHaveTextContent('held in this tab’s memory only');
    expect(learnPerson.loaded).toBe(true);
    // every request was a GET; the person's record was asked for with no-store
    const methods = fake.fetch.mock.calls.map(
      (c) => (c[1] as RequestInit | undefined)?.method ?? 'GET',
    );
    expect(new Set(methods)).toEqual(new Set(['GET']));
    const record = fake.fetch.mock.calls.find((c) => String(c[0]).includes(`/api/entities/${ID}`));
    expect(record).toBeDefined();
    expect((record?.[1] as RequestInit | undefined)?.cache).toBe('no-store');
    // the dialog closed and its picker is gone: no list of names is left in the page
    await waitFor(() => expect(screen.queryByRole('combobox')).not.toBeInTheDocument());
  });

  it('"Hide the name" replaces it in the banner at once; the switch is the only way, and it can be turned off', async () => {
    server();
    const user = userEvent.setup();
    render(PersonControls);
    await choose(user);
    await screen.findByText(/Showing the birth data of Ada Quill/);
    await user.click(screen.getByRole('switch', { name: 'Hide the name' }));
    expect(screen.getByRole('status')).toHaveTextContent(
      'Showing the birth data of the loaded person',
    );
    expect(screen.queryByText(/Ada Quill/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: 'Hide the name' }));
    expect(screen.getByRole('status')).toHaveTextContent('Ada Quill');
  });

  it('"Back to the sandbox person" drops everything and says so in the status region', async () => {
    server();
    const user = userEvent.setup();
    render(PersonControls);
    await choose(user);
    await screen.findByText(/Showing the birth data of Ada Quill/);
    await user.click(screen.getByRole('button', { name: 'Back to the sandbox person' }));
    expect(screen.getByRole('status')).toHaveTextContent('Showing the sandbox person (fictional).');
    expect(learnPerson.loaded).toBe(false);
    expect(screen.queryByText(/Ada Quill/)).not.toBeInTheDocument();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
  });

  it('says what the record does not know, in words: an approximate time, no place, no gender, another gender', async () => {
    server(ada({ gender: null }, { time_known: 'approximate', location: { name: 'A town' } }));
    const user = userEvent.setup();
    render(PersonControls);
    await choose(user);
    await screen.findByText(/Showing the birth data of Ada Quill/);
    expect(screen.getByText(/recorded as approximate/)).toBeInTheDocument();
    expect(screen.getByText(/No birth place with coordinates is recorded/)).toBeInTheDocument();
    expect(screen.getByText(/No gender of female or male is recorded/)).toBeInTheDocument();
    expect(screen.queryByText(/No birth time is recorded/)).not.toBeInTheDocument();
  });

  it('a date only says there is no time; another gender is not mapped to anything', async () => {
    server(ada({ gender: 'other' }, { time_known: 'date_only' }));
    const user = userEvent.setup();
    render(PersonControls);
    await choose(user);
    await screen.findByText(/Showing the birth data of Ada Quill/);
    expect(screen.getByText(/No birth time is recorded/)).toBeInTheDocument();
    expect(screen.getByText(/The recorded gender is not female or male/)).toBeInTheDocument();
    expect(screen.queryByText(/No gender of female or male is recorded/)).not.toBeInTheDocument();
  });

  it('a record with no birth is said in the dialog and loads nothing', async () => {
    server(entityView({ id: ID, name: 'Nora Nobirth', birth: null }));
    const user = userEvent.setup();
    render(PersonControls);
    await choose(user, 'Nora Nobirth');
    expect(await screen.findByRole('alert')).toHaveTextContent('no birth stored');
    expect(learnPerson.loaded).toBe(false);
    expect(screen.getByRole('status')).toHaveTextContent('Showing the sandbox person');
  });

  it('is in Chinese when the interface is', async () => {
    i18n.locale = 'zh-CN';
    server();
    const user = userEvent.setup();
    render(PersonControls);
    expect(screen.getByRole('status')).toHaveTextContent('当前显示：沙盒人物（虚构）。');
    await user.click(screen.getByRole('button', { name: '使用某位人物的命盘' }));
    expect(screen.getByRole('dialog', { name: '使用某位人物的命盘' })).toBeInTheDocument();
  });

  it('axe finds nothing in the sandbox, with the picker open, or with the banner and its notes', async () => {
    server(ada({ gender: null }, { time_known: 'date_only' }));
    const user = userEvent.setup();
    const { container } = render(PersonControls);
    expect(await axeViolations(container)).toEqual([]);
    await user.click(screen.getByRole('button', { name: 'Use a person’s chart' }));
    expect(await axeViolations(document.body)).toEqual([]);
    await user.keyboard('{Escape}');
    await choose(user);
    await screen.findByText(/Showing the birth data of Ada Quill/);
    expect(await axeViolations(container)).toEqual([]);
  });
});
