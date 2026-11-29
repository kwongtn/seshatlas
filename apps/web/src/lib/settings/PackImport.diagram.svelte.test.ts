// The import of a diagram pack (CP phase 3, ADR-0134 item 6; SPEC 12.18): a zip that is a diagram pack is reviewed before it is sent (credits as
// text, the importer's responsibility, the P2 notes, the findings of a refused pack), the import waits for the acknowledgement and sends
// `ack=true`, and any other zip takes the plain flow with no extra step.
import {
  AppError,
  type DiagramImportReview,
  type DiagramPackSummary,
  type InstalledPack,
} from '@seshatlas/core';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { packFiles } from '../charts/diagram-test-fixtures.js';
import { i18n, setUiLocale } from '../i18n/index.svelte.js';
import PackImport from './PackImport.svelte';

afterEach(async () => {
  await setUiLocale('en');
  i18n.locale = 'en';
});

const VALIDATE = 'POST /api/chart-diagrams/validate' as const;
const IMPORT = 'POST /api/packs/import' as const;
const NOT_ONE = 'The zip is not one diagram pack (a method pack with adapter chart-diagram).';
const BUTTON = 'Check and install';

const base = packFiles('maya-numerals').summary;
const summary = (over: Partial<DiagramPackSummary> = {}): DiagramPackSummary => ({
  ...base,
  installed_at: null,
  enabled: false,
  ...over,
});
const review = (over: Partial<DiagramImportReview> = {}): DiagramImportReview => ({
  ok: true,
  diagram: true,
  id: base.id,
  problems: [],
  warnings: [],
  summary: summary(),
  responsibility: 'diagrams.import.responsible',
  needs_ack: true,
  ...over,
});
const refused = (message: string, file = 'diagram.yaml'): DiagramImportReview =>
  review({ ok: false, summary: null, problems: [{ code: 'SCHEMA', file, message }] });
const notOne = () =>
  review({
    ok: false,
    diagram: false,
    summary: null,
    id: 'unnamed',
    problems: [{ code: 'SCHEMA', file: '', message: NOT_ONE }],
  });

const installed: InstalledPack = {
  pack_id: base.id,
  version: base.version,
  kind: 'method',
  source: 'import',
  installed_at: '2026-11-30T09:00:00+08:00',
  enabled: true,
  checksum: 'sha256:0',
  ref: `${base.id}@${base.version}`,
  name: 'Maya numerals',
};
const zip = (name = 'pack.zip') => new File(['PK\u0003\u0004'], name, { type: 'application/zip' });
const bodyOf = (call: { input: unknown } | undefined) =>
  (call?.input as { body: Record<string, unknown> } | undefined)?.body ?? {};

async function choose(user: ReturnType<typeof userEvent.setup>, f = zip()) {
  await user.upload(screen.getByLabelText('Pack file (.zip)'), f);
}
const importButton = () => screen.getByRole('button', { name: BUTTON });

describe('a diagram pack is reviewed before it is imported', () => {
  it('shows the credits as a table, the importer’s responsibility and the notes, and sends the import with ack=true only after the box is ticked', async () => {
    const user = userEvent.setup({ delay: null });
    const credit = {
      what: 'art' as const,
      licence: 'CC-BY-4.0',
      author: 'A. Author',
      source: 'https://example.org/art',
      attribution: 'Art by A. Author',
      use: 'shared' as const,
    };
    const api = installFakeApi({
      [VALIDATE]: () =>
        review({
          summary: summary({
            credits: [credit, { ...credit, what: 'layout', use: 'personal' }],
            shareable: false,
            use: 'personal',
          }),
          warnings: [
            {
              code: 'DIAGRAM_P2_LINT',
              file: 'diagram.yaml',
              pointer: '/nodes/3/text',
              category: 'predictive',
              word: 'will',
              text: '/nodes/3/text says what will or should happen: "will".',
            },
          ],
        }),
      [IMPORT]: () => ({ installed: [installed], warnings: [] }),
    });
    render(PackImport);
    await choose(user);
    const panel = within(await screen.findByRole('region', { name: 'Credits' }));
    const rows = panel.getAllByRole('row');
    expect(rows).toHaveLength(3);
    for (const h of ['What', 'Licence', 'Author', 'Source', 'Attribution', 'Use'])
      expect(panel.getByRole('columnheader', { name: h })).toBeInTheDocument();
    expect(
      within(rows[1] as HTMLElement)
        .getAllByRole('cell')
        .map((c) => c.textContent),
    ).toEqual(['CC-BY-4.0', 'A. Author', 'https://example.org/art', 'Art by A. Author', 'Shared']);
    expect(within(rows[2] as HTMLElement).getByText('Personal use only')).toBeInTheDocument();
    expect(
      screen.getByText('The importer is responsible for having the right to use and store it.'),
    ).toBeInTheDocument();
    expect(screen.getByText(/A credit says personal use only/)).toBeInTheDocument();
    expect(screen.getByText('1 note on the words of the pack')).toBeInTheDocument();
    expect(
      screen.getByText('diagram.yaml, /nodes/3/text: a forecast, the word “will”.'),
    ).toBeInTheDocument();
    expect(api.callsTo(VALIDATE)).toHaveLength(1);

    // not ticked: the button is off, and so is the submit itself (Enter in the form)
    expect(importButton()).toBeDisabled();
    await fireEvent.submit(importButton().closest('form') as HTMLFormElement);
    expect(api.callsTo(IMPORT)).toHaveLength(0);

    await user.click(
      screen.getByRole('checkbox', { name: 'I have read the credits and I take responsibility.' }),
    );
    expect(importButton()).toBeEnabled();
    await user.click(importButton());
    expect(await screen.findByRole('heading', { name: 'Installed 1 pack' })).toBeInTheDocument();
    expect(api.callsTo(IMPORT)).toHaveLength(1);
    expect(bodyOf(api.callsTo(IMPORT)[0])).toMatchObject({ ack: 'true' });
    expect(screen.getByText(/Nothing is turned on by the import/)).toBeInTheDocument();
  });

  it('shows what a pack says as text: markup in a credit, a note or a finding is never an element', async () => {
    const user = userEvent.setup({ delay: null });
    const canary = '<img src=x onerror=alert(1)>';
    installFakeApi({
      [VALIDATE]: () =>
        review({
          summary: summary({
            name: `Pack ${canary}`,
            credits: [
              {
                what: 'text',
                licence: 'CC0-1.0',
                author: '<b>Mallory</b>',
                source: 'https://x.example/<script>',
                attribution: canary,
                use: 'shared',
              },
            ],
          }),
          warnings: [
            {
              code: 'DIAGRAM_P2_LINT',
              file: 'diagram.yaml',
              pointer: `/nodes/<i>`,
              category: 'value',
              word: canary,
              text: canary,
            },
          ],
        }),
    });
    const { container } = render(PackImport);
    await choose(user);
    const panel = await screen.findByRole('region', { name: 'Credits' });
    expect(container.querySelector('img, b, i, script')).toBeNull();
    expect(within(panel).getByText(canary)).toBeInTheDocument(); // the attribution cell, as text
    expect(within(panel).getByText('<b>Mallory</b>')).toBeInTheDocument();
    expect(container).toHaveTextContent(`/nodes/<i>: a value judgement, the word “${canary}”.`);
  });

  it('blocks the import of a refused pack: the findings are listed, the button is off, and no import is sent', async () => {
    const user = userEvent.setup({ delay: null });
    const api = installFakeApi({
      [VALIDATE]: () => refused('A tone is a name, never a colour.', 'diagram.yaml'),
      [IMPORT]: () => ({ installed: [installed], warnings: [] }),
    });
    render(PackImport);
    await choose(user);
    expect(
      await screen.findByRole('heading', { name: 'This pack cannot be installed' }),
    ).toBeInTheDocument();
    expect(screen.getByText(/A tone is a name, never a colour\./)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(importButton()).toBeDisabled();
    await user.click(importButton());
    await fireEvent.submit(importButton().closest('form') as HTMLFormElement);
    expect(api.callsTo(IMPORT)).toHaveLength(0);
  });

  it('waits for a review that is still running, and does not import a pack that turns out refused', async () => {
    const user = userEvent.setup({ delay: null });
    let answer: (r: DiagramImportReview) => void = () => {};
    const slow = new Promise<DiagramImportReview>((r) => {
      answer = r;
    });
    const api = installFakeApi({
      [VALIDATE]: () => slow,
      [IMPORT]: () => ({ installed: [installed], warnings: [] }),
    });
    render(PackImport);
    await choose(user);
    expect(screen.getByText('Checking the pack.')).toBeInTheDocument();
    await user.click(importButton());
    expect(api.callsTo(IMPORT)).toHaveLength(0);
    answer(refused('Not allowed.'));
    expect(
      await screen.findByRole('heading', { name: 'This pack cannot be installed' }),
    ).toBeInTheDocument();
    expect(api.callsTo(IMPORT)).toHaveLength(0);
  });

  it('forgets the review and the acknowledgement when another file is chosen, and drops a late answer for the first one', async () => {
    const user = userEvent.setup({ delay: null });
    let first: (r: DiagramImportReview) => void = () => {};
    let n = 0;
    const api = installFakeApi({
      [VALIDATE]: () => {
        n += 1;
        return n === 1
          ? new Promise<DiagramImportReview>((r) => {
              first = r;
            })
          : notOne();
      },
      [IMPORT]: () => ({ installed: [installed], warnings: [] }),
    });
    render(PackImport);
    await choose(user, zip('one.zip'));
    await choose(user, zip('two.zip'));
    await waitFor(() => expect(api.callsTo(VALIDATE)).toHaveLength(2));
    first(review());
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole('region', { name: 'Credits' })).toBeNull();
    await user.click(importButton());
    expect(await screen.findByRole('heading', { name: 'Installed 1 pack' })).toBeInTheDocument();
    expect(bodyOf(api.callsTo(IMPORT)[0])).not.toHaveProperty('ack');
  });

  it('drops the acknowledgement of a pack when another is chosen', async () => {
    const user = userEvent.setup({ delay: null });
    installFakeApi({ [VALIDATE]: () => review() });
    render(PackImport);
    await choose(user, zip('one.zip'));
    await user.click(await screen.findByRole('checkbox', { name: /I have read the credits/ }));
    expect(importButton()).toBeEnabled();
    await choose(user, zip('two.zip'));
    expect(
      await screen.findByRole('checkbox', { name: /I have read the credits/ }),
    ).not.toBeChecked();
    expect(importButton()).toBeDisabled();
  });
});

describe('any other zip', () => {
  it('takes the plain flow: no panel, no extra step, and the import carries no ack', async () => {
    const user = userEvent.setup({ delay: null });
    const api = installFakeApi({
      [VALIDATE]: () => notOne(),
      [IMPORT]: () => ({
        installed: [{ ...installed, kind: 'deck', name: 'My deck' }],
        warnings: [],
      }),
    });
    render(PackImport);
    await choose(user, zip('my-deck.zip'));
    await waitFor(() => expect(api.callsTo(VALIDATE)).toHaveLength(1));
    expect(screen.queryByRole('region', { name: 'Credits' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(screen.queryByText('This pack cannot be installed')).toBeNull();
    expect(importButton()).toBeEnabled();
    await user.click(importButton());
    expect(await screen.findByRole('heading', { name: 'Installed 1 pack' })).toBeInTheDocument();
    expect(Object.keys(bodyOf(api.callsTo(IMPORT)[0])).sort()).toEqual(['file']);
    expect(screen.queryByText(/Nothing is turned on by the import/)).toBeNull();
  });

  const ackRequired = () =>
    new AppError('DIAGRAM_ACK_REQUIRED', {
      errors: [
        {
          code: 'DIAGRAM_ACK_REQUIRED',
          detail: 'diagrams.import.responsible',
          pointer: '/body/ack',
        },
      ],
    });
  const ALONE =
    /A diagram pack is imported on its own, so that its credits can be read and acknowledged/;

  it('still imports when the review cannot be had; the server then asks for the acknowledgement, and the sentence says to import the diagram pack on its own', async () => {
    const user = userEvent.setup({ delay: null });
    const api = installFakeApi({
      [IMPORT]: () => {
        throw ackRequired();
      },
    });
    render(PackImport);
    await choose(user);
    await waitFor(() => expect(api.callsTo(VALIDATE)).toHaveLength(1));
    await user.click(importButton());
    expect(await screen.findByText(ALONE)).toBeInTheDocument();
  });

  it('takes the plain flow for a zip that holds a deck and a diagram pack (not one diagram pack), and says to import the diagram pack alone', async () => {
    const user = userEvent.setup({ delay: null });
    const api = installFakeApi({
      [VALIDATE]: () => notOne(),
      [IMPORT]: () => {
        throw ackRequired();
      },
    });
    render(PackImport);
    await choose(user, zip('deck-and-diagram.zip'));
    await waitFor(() => expect(api.callsTo(VALIDATE)).toHaveLength(1));
    expect(screen.queryByRole('region', { name: 'Credits' })).toBeNull();
    expect(importButton()).toBeEnabled();
    await user.click(importButton());
    expect(await screen.findByText(ALONE)).toBeInTheDocument();
    expect(bodyOf(api.callsTo(IMPORT)[0])).not.toHaveProperty('ack');
  });

  it('keeps the old report for an ordinary deck that does not pass: the review does not call it a diagram pack, so nothing is disabled and the import answers PACK_INVALID as before', async () => {
    const user = userEvent.setup({ delay: null });
    const api = installFakeApi({
      [VALIDATE]: () =>
        review({
          ok: false,
          diagram: false,
          summary: null,
          id: 'unnamed',
          problems: [{ code: 'SCHEMA', file: 'deck.yaml', message: 'Bad indentation' }],
        }),
      [IMPORT]: () => {
        throw new AppError('PACK_INVALID', {
          errors: [
            {
              code: 'YAML_PARSE',
              detail: 'Bad indentation',
              file: 'deck.yaml',
              line: 12,
              hint: 'Indent with two spaces',
            },
          ],
        });
      },
    });
    render(PackImport);
    await choose(user, zip('my-deck.zip'));
    await waitFor(() => expect(api.callsTo(VALIDATE)).toHaveLength(1));
    expect(screen.queryByRole('heading', { name: 'This pack cannot be installed' })).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(importButton()).toBeEnabled();
    await user.click(importButton());
    expect(
      await screen.findByRole('heading', { name: 'The pack was not installed' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'deck.yaml' })).toBeInTheDocument();
    expect(screen.getByText('Line 12')).toBeInTheDocument();
    expect(Object.keys(bodyOf(api.callsTo(IMPORT)[0])).sort()).toEqual(['file']);
  });

  it('answers a conflict on a diagram pack with Replace only (a rename is refused) and sends the acknowledgement again', async () => {
    const user = userEvent.setup({ delay: null });
    let attempt = 0;
    const api = installFakeApi({
      [VALIDATE]: () => review(),
      [IMPORT]: () => {
        attempt += 1;
        if (attempt === 1)
          throw new AppError('PACK_CONFLICT', {
            errors: [
              {
                code: 'PACK_CONFLICT',
                detail: 'maya-numerals@1.0.0 is installed with different content',
                file: 'method.yaml',
              },
            ],
          });
        return { installed: [installed], warnings: [] };
      },
    });
    render(PackImport);
    await choose(user);
    await user.click(await screen.findByRole('checkbox', { name: /I have read the credits/ }));
    await user.click(importButton());
    expect(await screen.findByText(/installed with different content/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Install as a renamed copy' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Replace the installed pack' }));
    expect(await screen.findByRole('heading', { name: 'Installed 1 pack' })).toBeInTheDocument();
    expect(bodyOf(api.callsTo(IMPORT)[1])).toMatchObject({ on_conflict: 'replace', ack: 'true' });
  });
});

describe('the words', () => {
  it('are in Chinese too', async () => {
    i18n.locale = 'zh-CN';
    const user = userEvent.setup({ delay: null });
    installFakeApi({ [VALIDATE]: () => review() });
    render(PackImport);
    await user.upload(screen.getByLabelText('卡包文件（.zip）'), zip());
    expect(await screen.findByText('导入者有责任确保自己有权使用并保存它。')).toBeInTheDocument();
    expect(
      screen.getByRole('checkbox', { name: '我已读过署名，并承担责任。' }),
    ).toBeInTheDocument();
  });
});
