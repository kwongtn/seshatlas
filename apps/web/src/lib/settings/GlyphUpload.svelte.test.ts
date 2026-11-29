// "Add a set of your own pictures" in the glyph choice of the Mesoamerican chart settings (CP phase 3, T1): administrators only, a review of the
// zip before anything is installed (credits and findings as text), the install with the acknowledgement, a replace after a plain confirm, and a
// delete after a confirm. Screen only: the lead says the pictures never go into a saved file.
import { AppError, type GlyphReview, type GlyphSetView } from '@seshatlas/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { loggedInAs } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { glyphSets } from '../charts/glyph-sets.svelte.js';
import ToastHost from '../components/ToastHost.svelte';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import GlyphUpload from './GlyphUpload.svelte';

const VALIDATE = 'POST /api/glyph-sets/validate' as const;
const INSTALL = 'POST /api/glyph-sets' as const;
const DELETE = 'DELETE /api/glyph-sets/:id' as const;
const LIST = 'GET /api/glyph-sets' as const;

beforeEach(() => {
  glyphSets.reset();
  session.set(loggedInAs('ada', 'admin'));
});
afterEach(async () => {
  session.reset();
  await setUiLocale('en');
  i18n.locale = 'en';
});

const own = (id: string, name: string): GlyphSetView => ({
  id,
  name,
  licence: 'CC0-1.0',
  attribution: null,
  source: null,
  monochrome: true,
  files: 20,
});
const good = (over: Partial<GlyphReview> = {}): GlyphReview => ({
  ok: true,
  id: 'my-art',
  name: 'My art',
  licence: 'CC-BY-4.0',
  attribution: 'Drawn by A. Author',
  source: 'https://example.org/art',
  files: 21,
  bytes: 123456,
  findings: [],
  needs_ack: true,
  ...over,
});
const zip = () => new File(['PK\u0003\u0004'], 'set.zip', { type: 'application/zip' });
const bodyOf = (c: { input: unknown } | undefined) =>
  (c?.input as { body: Record<string, unknown> } | undefined)?.body ?? {};

async function open(
  handlers: Parameters<typeof installFakeApi>[0] = {},
  sets: GlyphSetView[] = [],
) {
  let list = sets;
  const api = installFakeApi({
    [LIST]: () => ({ items: list }),
    [DELETE]: ({ params }) => {
      list = list.filter((s) => s.id !== params.id);
      return { id: params.id, deleted: true as const };
    },
    ...handlers,
  });
  await glyphSets.load(true);
  const view = render(GlyphUpload);
  render(ToastHost);
  return { api, ...view };
}
const reveal = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByText('Add a set of your own pictures'));
async function review(user: ReturnType<typeof userEvent.setup>) {
  await reveal(user);
  await user.upload(screen.getByLabelText('Set file (.zip)'), zip());
  await user.click(screen.getByRole('button', { name: 'Review the set' }));
}
const ack = () =>
  screen.findByRole('checkbox', { name: 'I have read the credits and I take responsibility.' });
const installButton = () => screen.getByRole('button', { name: 'Install the set' });

describe('who sees it', () => {
  it('shows an administrator the section, and says the pictures are for this page only', async () => {
    const user = userEvent.setup({ delay: null });
    await open();
    await reveal(user);
    expect(
      screen.getByText(/shown on this page only and are never put into a saved file/),
    ).toBeInTheDocument();
    expect(screen.getByText('No set is installed.')).toBeInTheDocument();
  });

  it('shows a member nothing at all: no section, no upload, no delete', async () => {
    session.set(loggedInAs('bea', 'member'));
    const { container } = await open({}, [own('mine', 'My sprites')]);
    expect(screen.queryByText('Add a set of your own pictures')).toBeNull();
    expect(screen.queryByLabelText('Set file (.zip)')).toBeNull();
    expect(screen.queryByRole('button', { name: /Delete/ })).toBeNull();
    expect(container.querySelector('details, input[type="file"]')).toBeNull();
  });
});

describe('the review and the install', () => {
  it('reviews the zip first, shows its credits and size as text, and installs it with ack=true after the box is ticked', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = await open({
      [VALIDATE]: () =>
        good({ name: 'My <b>art</b>', attribution: '<img src=x onerror=alert(1)>' }),
      [INSTALL]: () => ({ id: 'my-art', replaced: false }),
    });
    await review(user);
    const box = within(await screen.findByRole('group', { name: 'Review the set' }));
    expect(box.getByText('my-art')).toBeInTheDocument();
    expect(box.getByText('My <b>art</b>')).toBeInTheDocument();
    expect(box.getByText('<img src=x onerror=alert(1)>')).toBeInTheDocument();
    expect(box.getByText('CC-BY-4.0')).toBeInTheDocument();
    expect(box.getByText('https://example.org/art')).toBeInTheDocument();
    expect(box.getByText('21 files, 123,456 bytes')).toBeInTheDocument();
    expect(document.querySelector('details img, details b')).toBeNull();
    expect(
      screen.getByText('The importer is responsible for having the right to use and store it.'),
    ).toBeInTheDocument();
    expect(api.callsTo(INSTALL)).toHaveLength(0);

    expect(installButton()).toBeDisabled();
    await user.click(await ack());
    expect(installButton()).toBeEnabled();
    await user.click(installButton());
    await waitFor(() => expect(api.callsTo(INSTALL)).toHaveLength(1));
    expect(bodyOf(api.callsTo(INSTALL)[0])).toMatchObject({ ack: 'true' });
    expect(bodyOf(api.callsTo(INSTALL)[0])).not.toHaveProperty('replace');
    expect(await screen.findByText('The set My <b>art</b> is installed.')).toBeInTheDocument();
    expect(api.callsTo(LIST).length).toBeGreaterThanOrEqual(2); // the list is read again, so the choice offers the new set
  });

  it('lists the findings of a refused set, offers no acknowledgement and installs nothing', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = await open({
      [VALIDATE]: () =>
        good({
          ok: false,
          findings: [
            {
              code: 'SVG_UNSAFE',
              file: 'imix.svg',
              detail: 'An SVG holds something that is not allowed.',
            },
            {
              code: 'FILE_MISSING',
              file: null,
              detail: 'set.yaml lists a file that is not in the zip.',
            },
          ],
        }),
      [INSTALL]: () => ({ id: 'my-art', replaced: false }),
    });
    await review(user);
    expect(
      await screen.findByRole('heading', { name: 'This set cannot be installed' }),
    ).toBeInTheDocument();
    expect(screen.getByText('imix.svg')).toBeInTheDocument();
    expect(screen.getByText(/An SVG holds something that is not allowed\./)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Install the set' })).toBeNull();
    expect(api.callsTo(INSTALL)).toHaveLength(0);
  });

  it('shows the findings the install answers with when the zip changed after the review', async () => {
    const user = userEvent.setup({ delay: null });
    await open({
      [VALIDATE]: () => good(),
      [INSTALL]: () => {
        throw new AppError('VALIDATION_FAILED', {
          errors: [
            {
              code: 'FILE_TOO_LARGE',
              detail: 'A file is larger than a glyph set file may be.',
              file: 'ik.png',
            },
          ],
        });
      },
    });
    await review(user);
    await user.click(await ack());
    await user.click(installButton());
    expect(
      await screen.findByText(/A file is larger than a glyph set file may be\./),
    ).toBeInTheDocument();
  });

  it('replaces an installed set only after a plain confirm, and keeps it when the person says so', async () => {
    const user = userEvent.setup({ delay: null });
    let attempt = 0;
    const { api } = await open({
      [VALIDATE]: () => good(),
      [INSTALL]: ({ body }) => {
        attempt += 1;
        if (body.replace !== 'true')
          throw new AppError('VALIDATION_FAILED', {
            errors: [
              {
                code: 'GLYPH_SET_EXISTS',
                detail: 'A set with this id is installed.',
                pointer: '/body/replace',
              },
            ],
          });
        return { id: 'my-art', replaced: true };
      },
    });
    await review(user);
    await user.click(await ack());
    await user.click(installButton());
    expect(
      await screen.findByText(
        'A set with the id my-art is installed already. Replace it with this one?',
      ),
    ).toBeInTheDocument();
    expect(attempt).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Keep the installed set' }));
    expect(screen.queryByText(/is installed already/)).toBeNull();
    expect(attempt).toBe(1);

    await user.click(installButton());
    await user.click(await screen.findByRole('button', { name: 'Replace the set' }));
    expect(await screen.findByText('The set My art is replaced.')).toBeInTheDocument();
    expect(bodyOf(api.callsTo(INSTALL)[2])).toMatchObject({ ack: 'true', replace: 'true' });
  });

  it('does not call the install without the acknowledgement, even when the form is submitted another way', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = await open({
      [VALIDATE]: () => good(),
      [INSTALL]: () => ({ id: 'my-art', replaced: false }),
    });
    await review(user);
    await ack();
    await fireEvent.click(installButton()); // a disabled button takes no click; the handler also checks
    expect(api.callsTo(INSTALL)).toHaveLength(0);
  });
});

describe('deleting a set', () => {
  it('asks first, then deletes the set and reads the list again; Keep leaves it', async () => {
    const user = userEvent.setup({ delay: null });
    const { api } = await open({}, [own('mine', 'My sprites'), own('other', 'Other art')]);
    await reveal(user);
    await user.click(screen.getByRole('button', { name: 'Delete the set My sprites' }));
    expect(
      screen.getByText(/Delete the set My sprites\? Its pictures stop showing on this page/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Keep the set' }));
    expect(api.callsTo(DELETE)).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Delete the set My sprites' }));
    await user.click(screen.getByRole('button', { name: 'Delete the set' }));
    await waitFor(() => expect(api.callsTo(DELETE)).toHaveLength(1));
    expect(
      (api.callsTo(DELETE)[0]?.input as { params: { id: string } } | undefined)?.params.id,
    ).toBe('mine');
    expect(await screen.findByText('The set My sprites is deleted.')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('My sprites')).toBeNull());
    expect(screen.getByText('Other art')).toBeInTheDocument();
  });
});

describe('the words', () => {
  it('are in Chinese too', async () => {
    await setUiLocale('zh-CN');
    const user = userEvent.setup({ delay: null });
    await open();
    await user.click(screen.getByText('添加自备的图集'));
    expect(screen.getByText(/这些图只显示在这个页面，不放进保存的文件/)).toBeInTheDocument();
  });
});
