import {
  AppError,
  type InstalledPack,
  LIMITS,
  type PromptCatalog,
  RECTIFY_ENGINE_VERSION,
  type Settings,
  shortId,
} from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import SettingsPage from '../../routes/settings/+page.svelte';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import { toasts } from '../toast.svelte.js';
import CardLanguageSection from './CardLanguageSection.svelte';
import IcsSection from './IcsSection.svelte';
import PackImport from './PackImport.svelte';
import ProfileSection from './ProfileSection.svelte';
import Trash from './Trash.svelte';

const NOW = '2026-10-31T17:48:00+08:00';
const bodyOf = (call?: { input: unknown }) =>
  (call?.input as { body?: object } | undefined)?.body ?? {};

beforeAll(() => {
  // jsdom has no modal dialogs.
  const proto = HTMLDialogElement.prototype;
  if (!proto.showModal) {
    proto.showModal = function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    };
    proto.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return;
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  }
});

afterEach(() => {
  settings.reset();
  session.reset();
  toasts.clear();
  i18n.locale = 'en';
});

/** Fake API with settings that round-trip through PUT; returns the API and the stored document. */
async function withSettings(initial: Settings, extra: Parameters<typeof installFakeApi>[0] = {}) {
  let stored = initial;
  const api = installFakeApi({
    'GET /api/settings': () => stored,
    'PUT /api/settings': ({ body }) => {
      stored = { ...stored, ...body, updated_at: NOW };
      return stored;
    },
    ...extra,
  });
  await settings.load(true);
  return api;
}

const PROMPTS: PromptCatalog = {
  blocks: [],
  templates: [
    {
      id: 'tpl.default',
      version: 1,
      name: 'Plain reading',
      description: null,
      blocks: [],
      order_mode: 'category',
      default_toggles: {},
      default_variant: 'full',
      variables: {},
      pack_ref: 'default-prompts@1.0.0',
    },
  ],
};

describe('Profile section', () => {
  it('saves the whole settings document with the changed name', async () => {
    const user = userEvent.setup();
    const initial = fx.settings({ saved_filters: [{ name: 'Work', filter: { tags: ['work'] } }] });
    const api = await withSettings(initial);
    render(ProfileSection);

    const name = screen.getByRole('textbox', { name: 'Your name' });
    await user.clear(name);
    await user.type(name, 'Mei Lin');
    await user.click(screen.getByRole('button', { name: 'Save: Profile' }));

    const [put] = api.callsTo('PUT /api/settings');
    expect(put?.input).toMatchObject({ body: { ...settings.toInput(initial), name: 'Mei Lin' } });
    expect(Object.keys(bodyOf(put)).sort()).toEqual(Object.keys(settings.toInput(initial)).sort());
    expect(settings.current?.name).toBe('Mei Lin');
  });

  it.each([
    ['zh-CN', '简体中文'],
    ['zh-TW', '繁體中文'],
  ] as const)(
    'follows the interface language when the sidebar toggle sets %s',
    async (locale, name) => {
      await withSettings(fx.settings());
      render(ProfileSection);
      const control = screen.getByRole('group', { name: 'App language' });
      expect(within(control).getByRole('radio', { name: 'English' })).toBeChecked();

      await setUiLocale(locale);
      await waitFor(() => expect(within(control).getByRole('radio', { name })).toBeChecked());
    },
  );

  it('shows a VALIDATION_FAILED finding at its field and focuses it', async () => {
    const user = userEvent.setup();
    await withSettings(fx.settings(), {
      'PUT /api/settings': () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [{ code: 'TZ_UNKNOWN', detail: 'Unknown time zone', pointer: '/body/tz' }],
        });
      },
    });
    render(ProfileSection);
    await user.click(screen.getByRole('button', { name: 'Save: Profile' }));

    const tz = screen.getByRole('combobox', { name: 'Time zone' });
    expect(await screen.findByText('Unknown time zone')).toBeInTheDocument();
    expect(tz).toHaveAttribute('aria-invalid', 'true');
    expect(tz).toHaveFocus();
    expect(screen.getByRole('alert')).toHaveTextContent('Some fields need your attention.');
  });

  it('asks for a name before saving', async () => {
    const user = userEvent.setup();
    const api = await withSettings(fx.settings());
    render(ProfileSection);
    await user.clear(screen.getByRole('textbox', { name: 'Your name' }));
    await user.click(screen.getByRole('button', { name: 'Save: Profile' }));
    expect(screen.getByText('Please enter a name.')).toBeInTheDocument();
    expect(api.callsTo('PUT /api/settings')).toHaveLength(0);
  });
});

describe('Card language', () => {
  const decks = () => [fx.rwsDeck()];

  it('offers same-as-interface, English, 简体中文, 繁體中文 and the deck locales, and saves the choice', async () => {
    const user = userEvent.setup();
    const api = await withSettings(fx.settings(), { 'GET /api/decks': decks });
    render(CardLanguageSection);
    const select = await screen.findByRole('combobox', { name: 'Card language' });
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toEqual(['Same as interface', 'English', '简体中文', '繁體中文']);
    expect(select).toHaveValue('auto');
    expect(
      screen.getByText(/otherwise English, then the deck’s first language/),
    ).toBeInTheDocument();
    await user.selectOptions(select, '简体中文');
    await user.click(screen.getByRole('button', { name: 'Save: Card language' }));
    expect(api.callsTo('PUT /api/settings')[0]?.input).toMatchObject({
      body: { card_language: 'zh-CN' },
    });
    expect(await axeViolations()).toEqual([]);
  });

  it('adds a locale an installed deck provides, and keeps a saved choice whose deck is gone', async () => {
    const withJa = { ...fx.rwsDeck(), locales: ['en', 'zh-CN', 'ja'] };
    await withSettings(fx.settings({ card_language: 'fr' }), { 'GET /api/decks': () => [withJa] });
    render(CardLanguageSection);
    const select = await screen.findByRole('combobox', { name: 'Card language' });
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => (o as HTMLOptionElement).value),
    ).toEqual(['auto', 'en', 'zh-CN', 'zh-TW', 'fr', 'ja']);
    expect(select).toHaveValue('fr');
  });

  it('is complete in Chinese', async () => {
    i18n.locale = 'zh-CN';
    await withSettings(fx.settings({ ui_locale: 'zh-CN' }), { 'GET /api/decks': decks });
    render(CardLanguageSection);
    expect(await screen.findByRole('combobox', { name: '卡牌语言' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '与界面语言相同' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Pack import', () => {
  const zip = (bytes = 'PK\u0003\u0004') =>
    new File([bytes], 'my-deck.zip', { type: 'application/zip' });
  const installed: InstalledPack = {
    pack_id: 'my-deck-2',
    version: '1.0.0',
    kind: 'deck',
    source: 'import',
    installed_at: NOW,
    enabled: true,
    checksum: 'sha256:0',
    ref: 'my-deck-2@1.0.0',
    name: 'My deck',
  };

  it('refuses a file over the size limit before uploading', async () => {
    const user = userEvent.setup();
    const api = installFakeApi({});
    render(PackImport);
    const big = zip();
    Object.defineProperty(big, 'size', { value: LIMITS.pack_zip_bytes + 1 });
    await user.upload(screen.getByLabelText('Pack file (.zip)'), big);
    expect(screen.getByText(/A pack can be at most 128 MB/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Check and install' }));
    expect(api.callsTo('POST /api/packs/import')).toHaveLength(0);
    expect(screen.getByLabelText('Pack file (.zip)')).toHaveFocus();
  });

  it('shows a PACK_INVALID report grouped by file, errors before warnings', async () => {
    const user = userEvent.setup();
    installFakeApi({
      'POST /api/packs/import': () => {
        throw new AppError('PACK_INVALID', {
          errors: [
            { code: 'FILE_UNREFERENCED', detail: 'cards.yml is not used', file: 'deck.yaml' },
            {
              code: 'YAML_PARSE',
              detail: 'Bad indentation',
              file: 'deck.yaml',
              line: 12,
              hint: 'Indent with two spaces',
            },
            { code: 'MANIFEST_MISSING', detail: 'No manifest at the root' },
          ],
        });
      },
    });
    render(PackImport);
    await user.upload(screen.getByLabelText('Pack file (.zip)'), zip());
    await user.click(screen.getByRole('button', { name: 'Check and install' }));

    expect(
      await screen.findByRole('heading', { name: 'The pack was not installed' }),
    ).toBeInTheDocument();
    expect(screen.getByText('2 errors, 1 warning')).toBeInTheDocument();
    const file = screen
      .getByRole('heading', { name: 'deck.yaml' })
      .closest('section') as HTMLElement;
    const items = within(file).getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('Error');
    expect(items[0]).toHaveTextContent('Bad indentation');
    expect(items[0]).toHaveTextContent('Line 12');
    expect(items[0]).toHaveTextContent('Indent with two spaces');
    expect(items[1]).toHaveTextContent('Warning');
    expect(screen.getByRole('heading', { name: 'The pack as a whole' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('answers PACK_CONFLICT by resending with on_conflict', async () => {
    const user = userEvent.setup();
    let attempt = 0;
    const api = installFakeApi({
      'POST /api/packs/import': () => {
        attempt += 1;
        if (attempt === 1)
          throw new AppError('PACK_CONFLICT', {
            errors: [
              {
                code: 'PACK_CONFLICT',
                detail: 'my-deck@1.0.0 is installed with different content',
                file: 'deck.yaml',
              },
            ],
          });
        return { installed: [installed], warnings: [] };
      },
    });
    render(PackImport);
    await user.upload(screen.getByLabelText('Pack file (.zip)'), zip());
    await user.click(screen.getByRole('button', { name: 'Check and install' }));
    expect(await screen.findByText(/installed with different content/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Replace the installed pack' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Install as a renamed copy' }));
    expect(await screen.findByRole('heading', { name: 'Installed 1 pack' })).toBeInTheDocument();
    expect(screen.getByText('my-deck-2@1.0.0')).toBeInTheDocument();
    const calls = api.callsTo('POST /api/packs/import');
    expect(calls).toHaveLength(2);
    expect(bodyOf(calls[0])).not.toHaveProperty('on_conflict');
    expect(calls[1]?.input).toMatchObject({ body: { on_conflict: 'rename' } });
  });
});

describe('Calendar feed', () => {
  const OLD = 'http://localhost:8787/api/feeds/checkins.ics?token=old-token-0123456789';
  const NEW = 'http://localhost:8787/api/feeds/checkins.ics?token=new-token-0123456789';

  it('says what the feed lists: check-ins and sessions, and never a name, question, fee or summary', async () => {
    await withSettings(fx.settings({ ics_feed_url: OLD }));
    const { unmount } = render(IcsSection);
    const section = screen.getByRole('region', { name: 'Calendar feed' });
    expect(section).toHaveTextContent('when your predictions are due for a check-in');
    expect(section).toHaveTextContent('Your sessions with clients appear too');
    expect(section).toHaveTextContent('“Seshatlas session” with a link back');
    expect(section).toHaveTextContent('never a name, a question, a fee or a summary');
    unmount();
    i18n.locale = 'zh-CN';
    render(IcsSection);
    const zh = screen.getByRole('region', { name: '日历订阅' });
    expect(zh).toHaveTextContent('你与客户的咨询也会出现在里面');
    expect(zh).toHaveTextContent('不含姓名、问题、费用或摘要');
  });

  it('rotates only after confirmation', async () => {
    const user = userEvent.setup();
    const api = await withSettings(fx.settings({ ics_feed_url: OLD }), {
      'POST /api/settings/ics-feed': () => ({ url: NEW }),
    });
    render(IcsSection);
    expect(screen.getByRole('textbox', { name: 'Feed address' })).toHaveValue(OLD);

    await user.click(screen.getByRole('button', { name: 'Make a new address' }));
    const dialog = screen.getByRole('dialog', { name: 'Make a new feed address?' });
    expect(dialog).toHaveTextContent('The current address stops working at once.');
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.callsTo('POST /api/settings/ics-feed')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: 'Make a new address' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Make a new address' }),
    );
    expect(api.callsTo('POST /api/settings/ics-feed')).toHaveLength(1);
    expect(await screen.findByDisplayValue(NEW)).toBeInTheDocument();
  });
});

describe('Trash and purge', () => {
  const trashed = fx.readingSummary(fx.readingDetail(undefined, { deleted_at: NOW }));
  const code = shortId(trashed.id);

  it('enables Delete forever only when the short id matches, then shows what was removed', async () => {
    const user = userEvent.setup();
    let attempt = 0;
    const api = installFakeApi({
      'GET /api/readings': () => ({ items: [trashed], next_cursor: null }),
      'POST /api/readings/:id/purge': ({ params }) => {
        attempt += 1;
        if (attempt === 1) throw new AppError('PURGE_CONFIRMATION_MISMATCH');
        return {
          id: params.id,
          purged: {
            revisions: 2,
            interpretations: 1,
            predictions: 0,
            followups: 0,
            attachments: 3,
          },
        };
      },
    });
    render(Trash);
    expect(api.callsTo('GET /api/readings')[0]?.input).toMatchObject({
      query: { deleted: 'only' },
    });
    await user.click(await screen.findByRole('button', { name: /^Delete forever: / }));

    const dialog = screen.getByRole('dialog', { name: 'Delete this reading forever?' });
    expect(within(dialog).getByText(code)).toBeInTheDocument();
    const field = within(dialog).getByRole('textbox', { name: 'Reading code' });
    const confirm = within(dialog).getByRole('button', { name: 'Delete forever' });
    expect(field).toHaveFocus();
    expect(confirm).toBeDisabled();
    await user.type(field, 'deadbeef');
    expect(confirm).toBeDisabled();
    await user.clear(field);
    await user.type(field, code.toUpperCase());
    expect(confirm).toBeEnabled();

    await user.click(confirm);
    expect(
      await within(dialog).findByText('This does not match the code above.'),
    ).toBeInTheDocument();
    expect(field).toHaveFocus();

    await user.click(confirm);
    expect(await within(dialog).findByText('2 revisions')).toBeInTheDocument();
    expect(within(dialog).getByText('3 photos')).toBeInTheDocument();
    const purges = api.callsTo('POST /api/readings/:id/purge');
    expect(purges[1]?.input).toMatchObject({
      params: { id: trashed.id },
      body: { confirm: code.toUpperCase() },
    });
    expect(screen.getByText('The trash is empty')).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  describe('where the diary is stored (M11.5)', () => {
    const open = async (opener = /^Delete forever: /, title = 'Delete this reading forever?') => {
      const user = userEvent.setup();
      installFakeApi({ 'GET /api/readings': () => ({ items: [trashed], next_cursor: null }) });
      render(Trash);
      await user.click(await screen.findByRole('button', { name: opener }));
      return within(screen.getByRole('dialog', { name: title }));
    };

    it('on PostgreSQL says what is removed and what is not, above the field where the code is typed', async () => {
      session.set(fx.loggedInOnPostgres);
      const d = await open();
      expect(
        d.getByRole('heading', { name: 'This diary is stored in PostgreSQL' }),
      ).toBeInTheDocument();
      expect(
        d.getByText(
          /removes the rows and their entries in the search index in one step, then rewrites the tables/,
        ),
      ).toBeInTheDocument();
      // what it says of the rewrite that waits or does not run (review R5, B2): the note cannot know, so it says when and where to look
      expect(
        d.getByText(/the rewrite may have to wait: it is tried again for a few seconds/),
      ).toBeInTheDocument();
      expect(
        d.getByText(/it is tried again only at the next deletion on this server/),
      ).toBeInTheDocument();
      expect(
        d.getByText(/A restart forgets a rewrite that is still waiting, and only the server’s log/),
      ).toBeInTheDocument();
      expect(d.getByText(/The write-ahead log/)).toBeInTheDocument();
      expect(d.getByText(/Replicas, log archives, base backups and dumps/)).toBeInTheDocument();
      expect(d.getByText(/has written or is still writing/)).toBeInTheDocument();
      expect(d.getByText(/The database server’s own log/)).toBeInTheDocument();
      expect(d.getByText(/not wiped from the storage medium/)).toBeInTheDocument();
      expect(d.getByText(/query-planner statistics/)).toBeInTheDocument();
      // before the person confirms: the note precedes the code field in the page
      const note = d.getByRole('region', { name: 'This diary is stored in PostgreSQL' });
      expect(
        note.compareDocumentPosition(d.getByRole('textbox', { name: 'Reading code' })) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(await axeViolations()).toEqual([]);
    });

    it('lists what it does not reach in the order of ADR-0157: the log, the copies, the logs, the disk, the statistics', async () => {
      session.set(fx.loggedInOnPostgres);
      const d = await open();
      const note = d.getByRole('region', { name: 'This diary is stored in PostgreSQL' });
      expect(
        within(note)
          .getAllByRole('listitem')
          .map((li) => li.textContent?.slice(0, 22)),
      ).toEqual([
        'The write-ahead log, w',
        'Replicas, log archives',
        'The database server’s ',
        'The disk itself: a del',
        'The database’s query-p',
      ]);
    });

    it('in Simplified Chinese too', async () => {
      i18n.locale = 'zh-CN';
      session.set(fx.loggedInOnPostgres);
      const d = await open(/^永久删除“/, '永久删除这条占卜？');
      expect(d.getByRole('heading', { name: '这份日记存放在 PostgreSQL 中' })).toBeInTheDocument();
      expect(d.getByText(/预写日志（WAL）/)).toBeInTheDocument();
      expect(d.getByText(/就只会在这台服务器的下一次删除时再试/)).toBeInTheDocument();
      expect(d.getByText(/重启会让仍在等待的重写被遗忘/)).toBeInTheDocument();
      expect(await axeViolations()).toEqual([]);
    });

    it.each([
      ['an older server that says nothing', fx.loggedIn],
      ['a server on SQLite', fx.loggedInOnSqlite],
    ])('on %s the dialog is as it was: no word about PostgreSQL', async (_name, info) => {
      session.set(info);
      const d = await open();
      expect(
        d.getByText(/This removes the reading and everything attached to it/),
      ).toBeInTheDocument();
      expect(d.queryByText(/PostgreSQL|write-ahead/)).not.toBeInTheDocument();
      expect(d.queryByRole('region')).not.toBeInTheDocument();
    });
  });

  it('restores a reading and takes it off the list', async () => {
    const user = userEvent.setup();
    const api = installFakeApi({
      'GET /api/readings': () => ({ items: [trashed], next_cursor: null }),
      'POST /api/readings/:id/restore': ({ params }) => ({ id: params.id, deleted_at: null }),
    });
    render(Trash);
    await user.click(await screen.findByRole('button', { name: /^Restore/ }));
    expect(api.callsTo('POST /api/readings/:id/restore')).toHaveLength(1);
    expect(await screen.findByText('The trash is empty')).toBeInTheDocument();
  });
});

describe('Settings page', () => {
  const catalog = {
    'GET /api/decks': () => [fx.rwsDeck()],
    'GET /api/spreads': () => [fx.spread('three-card'), fx.spread('horseshoe-7')],
    'GET /api/prompts': () => PROMPTS,
  } as const;

  it('saving one section keeps unsaved edits in the others', async () => {
    const user = userEvent.setup();
    let stored = fx.settings();
    const api = installFakeApi({
      'GET /api/settings': () => stored,
      'PUT /api/settings': ({ body }) => (stored = { ...stored, ...body, updated_at: NOW }),
      ...catalog,
    });
    render(SettingsPage);
    const name = await screen.findByRole('textbox', { name: 'Your name' });
    await user.type(name, ' (draft)');
    await user.click(screen.getByRole('button', { name: 'Save: Card language' }));
    expect(api.callsTo('PUT /api/settings')[0]?.input).toMatchObject({ body: { name: 'Mei' } });
    expect(screen.getByRole('textbox', { name: 'Your name' })).toHaveValue('Mei (draft)');
  });

  it('lists Heavy searches in the in-page index, between Packs and the calendar feed (MRE U8b)', async () => {
    installFakeApi({
      'GET /api/settings': () => fx.settings(),
      'GET /api/rectify/capabilities': () => ({
        engine_version: RECTIFY_ENGINE_VERSION,
        compute: {
          server: {
            available: true,
            operator_enabled: true,
            person_enabled: true,
            max_job_seconds: 60,
            per_user_concurrent: 1,
            jobs_per_day: 50,
          },
        },
        runners: { 'browser-worker': [] },
        active_pack: null,
      }),
      ...catalog,
    });
    render(SettingsPage);
    const index = await screen.findByRole('navigation', { name: 'Settings sections' });
    const heavy = await within(index).findByRole('link', { name: 'Heavy searches' });
    expect(heavy).toHaveAttribute('href', '#compute');
    const labels = within(index)
      .getAllByRole('link')
      .map((a) => a.textContent);
    expect(labels.indexOf('Heavy searches')).toBe(labels.indexOf('Packs') + 1);
    expect(labels[labels.indexOf('Heavy searches') + 1]).toBe('Calendar feed');
  });

  for (const ui_locale of ['en', 'zh-CN'] as const) {
    it(`has no axe violations (${ui_locale})`, async () => {
      installFakeApi({
        'GET /api/settings': () =>
          fx.settings({
            ui_locale,
            ics_feed_url: 'http://localhost/api/feeds/checkins.ics?token=0123456789abcdef',
            saved_filters: [{ name: 'Work', filter: { tags: ['work'] } }],
          }),
        ...catalog,
      });
      render(SettingsPage);
      const deck = await screen.findByRole('combobox', {
        name: ui_locale === 'en' ? 'Default deck' : '默认牌组',
      });
      expect(deck).toHaveValue('rws-1909');
      expect(document.documentElement.lang).toBe(ui_locale);
      expect(await axeViolations()).toEqual([]);
    });
  }
});

describe('hiding names of people who are not part of the reading (ADR-0031, decision 13)', () => {
  const unlinked = () =>
    screen.getByRole('switch', {
      name: 'Also hide names of people who are not part of this reading',
    });

  it('is on when the document does not say (older documents), says what it does, and that apps always have it', async () => {
    await withSettings(fx.settings());
    const { default: RedactionOptionsSection } = await import('./RedactionOptionsSection.svelte');
    render(RedactionOptionsSection);
    expect(unlinked()).toHaveAttribute('aria-checked', 'true');
    expect(unlinked()).toHaveAccessibleDescription(/pseudonymized or stripped export/);
    expect(unlinked()).toHaveAccessibleDescription(
      /Connected apps always get this protection, whatever you choose here/,
    );
    expect(screen.queryByText(/With this off/)).not.toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });

  it('warns when turned off, saves it with the whole document, and turns back on without a trace', async () => {
    const api = await withSettings(fx.settings());
    const { default: RedactionOptionsSection } = await import('./RedactionOptionsSection.svelte');
    render(RedactionOptionsSection);
    const user = userEvent.setup({ delay: null });
    await user.click(unlinked());
    expect(unlinked()).toHaveAttribute('aria-checked', 'false');
    expect(
      screen.getByText(
        /With this off, the name of someone who is not linked to the reading stays as you typed it/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Connected apps are not affected: they keep getting the protection/),
    ).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    await user.click(screen.getByRole('button', { name: /Save.*What redaction keeps/ }));
    const body = bodyOf(api.callsTo('PUT /api/settings').at(-1));
    expect(body).toMatchObject({
      name: 'Mei',
      locale_chain: ['en'],
      redaction_options: {
        keep_birth_data: false,
        keep_locations: false,
        coarsen_dates: null,
        redact_unlinked_names: false,
      },
    });
    await user.click(unlinked());
    expect(screen.queryByText(/With this off/)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Save.*What redaction keeps/ }));
    expect(bodyOf(api.callsTo('PUT /api/settings').at(-1))).toMatchObject({
      redaction_options: { redact_unlinked_names: true },
    });
  });

  it('shows an explicit off as off', async () => {
    await withSettings(
      fx.settings({
        redaction_options: {
          keep_birth_data: false,
          keep_locations: false,
          coarsen_dates: null,
          redact_unlinked_names: false,
        },
      }),
    );
    const { default: RedactionOptionsSection } = await import('./RedactionOptionsSection.svelte');
    render(RedactionOptionsSection);
    expect(unlinked()).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(/With this off/)).toBeInTheDocument();
  });

  it('reads in Chinese', async () => {
    i18n.locale = 'zh-CN';
    await withSettings(fx.settings({ ui_locale: 'zh-CN' }));
    const { default: RedactionOptionsSection } = await import('./RedactionOptionsSection.svelte');
    render(RedactionOptionsSection);
    expect(
      screen.getByRole('switch', { name: '同时隐藏不属于这次占卜的人物姓名' }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(await axeViolations()).toEqual([]);
  });
});

describe('Calendar and sky, and what redaction keeps (M3)', () => {
  it('lists the providers read-only and saves the 子时 and redaction options with the whole document', async () => {
    const api = await withSettings(fx.settings({ providers: ['lunar', 'moon'] }));
    const { default: ContextSection } = await import('./ContextSection.svelte');
    const { default: RedactionOptionsSection } = await import('./RedactionOptionsSection.svelte');
    render(ContextSection);
    render(RedactionOptionsSection);
    const user = userEvent.setup({ delay: null });
    expect(screen.getByText('农历 date with 干支, 节气 and 时辰')).toBeInTheDocument();
    expect(screen.getByText('Moon phase and how much of it is lit')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: /late 子 hour/ }));
    await user.click(screen.getByRole('button', { name: /Save.*Calendar and sky/ }));
    expect(bodyOf(api.callsTo('PUT /api/settings').at(-1))).toMatchObject({
      late_zi_next_day: true,
      redaction_options: { keep_birth_data: false, keep_locations: false, coarsen_dates: null },
    });
    await user.click(screen.getByRole('switch', { name: 'Keep full birth dates and times' }));
    await user.click(screen.getByRole('switch', { name: 'Show reading dates as the month only' }));
    await user.click(screen.getByRole('button', { name: /Save.*What redaction keeps/ }));
    const body = bodyOf(api.callsTo('PUT /api/settings').at(-1));
    expect(body).toMatchObject({
      late_zi_next_day: true,
      redaction_options: { keep_birth_data: true, keep_locations: false, coarsen_dates: 'month' },
    });
    expect(body).not.toHaveProperty('providers');
    expect(await axeViolations()).toEqual([]);
  });
});
