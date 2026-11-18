// M9 Professional, Settings (W2): the consent texts page, versions that never change (contract D5, D8).
import { AppError, type ConsentText, type Settings } from '@seshatlas/core';
import { render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import * as fx from '../../test/fixtures.js';
import { loadArea, setUiLocale } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';
import ProfessionalConsentTexts from './ProfessionalConsentTexts.svelte';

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
  return loadArea('professionalSettings');
});
afterEach(async () => {
  settings.reset();
  await setUiLocale('en');
});

const HASH = (n: number) => `${n.toString(16).padStart(2, '0')}c4d5e6f${'0'.repeat(55)}`;
const text = (version: number, over: Partial<ConsentText> = {}): ConsentText => ({
  id: `0192f3b2-7c1e-7a00-8000-0000000000${String(version).padStart(2, '0')}`,
  version,
  title: `Wording ${version}`,
  body: `I agree to the terms of version ${version}.\nSecond line.`,
  text_hash: HASH(version),
  created_at: `2026-11-0${version}T09:00:00+08:00`,
  ...over,
});

async function setup(
  versions: ConsentText[],
  {
    enabled = true,
    extra = {},
  }: { enabled?: boolean; extra?: Parameters<typeof installFakeApi>[0] } = {},
) {
  let stored = [...versions];
  const doc: Settings = fx.settings({
    professional: { enabled, practitioner_name: null, disclaimers: [] },
  });
  const api = installFakeApi({
    'GET /api/settings': () => doc,
    'GET /api/consent-texts': () => ({ items: [...stored].reverse() }),
    'POST /api/consent-texts': ({ body }) => {
      const made = text(stored.length + 1, { title: body.title, body: body.body });
      stored.push(made);
      return made;
    },
    ...extra,
  });
  await settings.load(true);
  render(ProfessionalConsentTexts);
  await screen.findByRole('heading', { name: /^Write version \d+$/ });
  return api;
}

describe('ProfessionalConsentTexts', () => {
  it('lists the versions newest first with title, date and the first 8 hex of the hash, the text behind a disclosure', async () => {
    const user = userEvent.setup({ delay: null });
    await setup([text(1), text(2), text(3)]);
    const list = await screen.findByRole('list', {
      name: 'Versions of the consent text, newest first',
    });
    const items = within(list).getAllByRole('listitem');
    expect(items).toHaveLength(3);
    const newest = within(items[0] as HTMLElement);
    expect(newest.getByText('v3')).toBeInTheDocument();
    expect(newest.getByRole('heading', { name: 'Wording 3' })).toBeInTheDocument();
    expect(newest.getByText('Latest')).toBeInTheDocument();
    expect(newest.getByText(/Nov 3, 2026/)).toBeInTheDocument();
    expect(newest.getByText('Hash 03c4d5e6')).toBeInTheDocument();
    expect(within(items[2] as HTMLElement).getByText('v1')).toBeInTheDocument();
    expect(within(items[2] as HTMLElement).queryByText('Latest')).toBeNull();

    // The text is inside a closed <details> until opened; the full hash is there too.
    const summary = newest.getByText('Text of v3');
    expect(newest.getByText(/I agree to the terms of version 3/)).not.toBeVisible();
    await user.click(summary);
    expect(newest.getByText(/I agree to the terms of version 3/)).toBeVisible();
    expect(newest.getByText(new RegExp(HASH(3)))).toBeInTheDocument();
  });

  it('explains that a version never changes and has no way to edit or delete one', async () => {
    await setup([text(1)]);
    expect(
      screen.getByText(/Once saved, a version cannot be edited or deleted/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/a client’s consent stays tied to the version they accepted/i),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /edit|delete/i })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Write version 2' })).toBeInTheDocument();
  });

  it('says what the text is for when there is none, and warns that this becomes version 1', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await setup([]);
    expect(screen.getByText('No consent text yet')).toBeInTheDocument();
    expect(screen.getByText(/your wording and not legal advice/)).toBeInTheDocument();

    await user.type(screen.getByLabelText('Title'), 'Client consent');
    await user.type(screen.getByLabelText('Text'), 'I agree.');
    await user.click(screen.getByRole('button', { name: 'Save as version 1' }));
    const dialog = screen.getByRole('dialog', { name: 'Save as version 1?' });
    expect(
      within(dialog).getByText(/This becomes version 1\. It cannot be edited or deleted/),
    ).toBeInTheDocument();
    expect(api.callsTo('POST /api/consent-texts')).toHaveLength(0);
    await user.click(within(dialog).getByRole('button', { name: 'Save version 1' }));
    expect(await screen.findByRole('heading', { name: 'Client consent' })).toBeInTheDocument();
    expect(screen.queryByText('No consent text yet')).toBeNull();
  });

  it('asks before writing the next version, says what happens to existing consents, then lists it first', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await setup([text(1), text(2)]);
    await user.type(screen.getByLabelText('Title'), '  Wording 3 ');
    await user.type(screen.getByLabelText('Text'), 'New terms.');
    await user.click(screen.getByRole('button', { name: 'Save as version 3' }));

    const dialog = screen.getByRole('dialog', { name: 'Save as version 3?' });
    expect(within(dialog).getByText(/This becomes version 3\./)).toBeInTheDocument();
    expect(
      within(dialog).getByText(/Existing consents stay with the version they accepted/),
    ).toBeInTheDocument();
    expect(within(dialog).getByText(/will show that the consent text changed/)).toBeInTheDocument();
    expect(api.callsTo('POST /api/consent-texts')).toHaveLength(0);

    await user.click(within(dialog).getByRole('button', { name: 'Save version 3' }));
    await waitFor(() => expect(api.callsTo('POST /api/consent-texts')).toHaveLength(1));
    expect(api.callsTo('POST /api/consent-texts')[0]?.input).toMatchObject({
      body: { title: 'Wording 3', body: 'New terms.' },
    });
    const [first] = screen.getAllByRole('listitem');
    expect(within(first as HTMLElement).getByText('v3')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Version 3 saved.');
    expect(screen.getByLabelText('Title')).toHaveValue('');
    expect(screen.getByRole('heading', { name: 'Write version 4' })).toBeInTheDocument();
    // Focus goes to the new version.
    await waitFor(() => expect(screen.getByText('Text of v3').closest('summary')).toHaveFocus());
  });

  it('cancelling the confirmation writes nothing and keeps the draft', async () => {
    const user = userEvent.setup({ delay: null });
    const api = await setup([text(1)]);
    await user.type(screen.getByLabelText('Title'), 'Wording 2');
    await user.type(screen.getByLabelText('Text'), 'Terms.');
    await user.click(screen.getByRole('button', { name: 'Save as version 2' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    expect(api.callsTo('POST /api/consent-texts')).toHaveLength(0);
    expect(screen.getByLabelText('Text')).toHaveValue('Terms.');
  });

  it('asks for a title and a text first and does not open the confirmation', async () => {
    const user = userEvent.setup({ delay: null });
    await setup([text(1)]);
    await user.click(screen.getByRole('button', { name: 'Save as version 2' }));
    expect(screen.getByText('Give the version a title.')).toBeInTheDocument();
    expect(screen.getByText('Write the text.')).toBeInTheDocument();
    expect(screen.getByLabelText('Title')).toHaveFocus();
    expect(screen.getByRole('dialog', { hidden: true })).not.toHaveAttribute('open');
  });

  it('answers 409 CONSENT_TEXT_UNCHANGED with a plain message at the text and keeps the list', async () => {
    const user = userEvent.setup({ delay: null });
    await setup([text(1)], {
      extra: {
        'POST /api/consent-texts': () => {
          throw new AppError('CONSENT_TEXT_UNCHANGED');
        },
      },
    });
    await user.type(screen.getByLabelText('Title'), 'Same');
    await user.type(screen.getByLabelText('Text'), text(1).body);
    await user.click(screen.getByRole('button', { name: 'Save as version 2' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Save version 2' }),
    );

    const area = screen.getByLabelText('Text');
    expect(await screen.findByText(/This is the same as the latest version\./)).toBeInTheDocument();
    expect(area).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(area).toHaveFocus());
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
    expect(screen.getByLabelText('Title')).toHaveValue('Same');
    // Typing clears the message.
    await user.type(area, '!');
    expect(screen.queryByText(/This is the same as the latest version\./)).toBeNull();
  });

  it('shows another failure as an error and keeps what was typed', async () => {
    const user = userEvent.setup({ delay: null });
    await setup([], {
      extra: {
        'POST /api/consent-texts': () => {
          throw new AppError('RATE_LIMITED');
        },
      },
    });
    await user.type(screen.getByLabelText('Title'), 'Wording');
    await user.type(screen.getByLabelText('Text'), 'Terms.');
    await user.click(screen.getByRole('button', { name: 'Save as version 1' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Save version 1' }),
    );
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByLabelText('Text')).toHaveValue('Terms.');
  });

  it('is reachable while professional is off, with a quiet note and a link to the switch', async () => {
    await setup([text(1)], { enabled: false });
    expect(screen.getByText(/The professional features are off/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open the Professional settings' })).toHaveAttribute(
      'href',
      '/settings#professional',
    );
    // The page works as usual.
    expect(screen.getByRole('button', { name: 'Save as version 2' })).toBeInTheDocument();
  });

  it('has no off note when professional is on, and links back to Settings', async () => {
    await setup([text(1)]);
    expect(screen.queryByText(/The professional features are off/)).toBeNull();
    expect(screen.getByRole('link', { name: 'Back to Settings' })).toHaveAttribute(
      'href',
      '/settings#professional',
    );
  });

  it('has no axe violations while professional is off', async () => {
    await setup([text(1), text(2)], { enabled: false });
    expect(await axeViolations()).toEqual([]);
  });

  it('reads in Chinese, with no axe violations', async () => {
    await setUiLocale('zh-CN');
    const api = installFakeApi({
      'GET /api/settings': () => fx.settings({ ui_locale: 'zh-CN' }),
      'GET /api/consent-texts': () => ({ items: [text(2), text(1)] }),
    });
    await settings.load(true);
    render(ProfessionalConsentTexts);
    expect(await screen.findByText('最新')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: '同意文本' })).toBeInTheDocument();
    expect(screen.getByText('哈希 02c4d5e6')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '保存为第 3 版' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: '返回设置' })).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
    expect(api.callsTo('GET /api/consent-texts')).toHaveLength(1);
  });
});
