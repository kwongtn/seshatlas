// "Save as a picture" for the picture of an imported diagram pack (CP phase 3, ADR-0134 item 5): the one existing route and dialog with the same
// three gates. The request names the kind id `pack:<id>/<kind>` and sends the detail and the pack's own words (`options.pack`, only when the pack
// declares options), exactly what the page shows; a tab with no picture of its own (Human Design) still has the dialog; the credit line of the pack
// is in the dialog and cannot be switched off; and each refusal is one plain sentence (`DIAGRAM_PACK_UNKNOWN` with its four reasons, the place, a
// character that cannot be drawn, a system that is switched off) and never another picture.
import { AppError, diagramPackUnknown } from '@seshatlas/core';
import { diagramCreditLine } from '@seshatlas/core/chartviz';
import { cleanup, screen, waitFor, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { loggedIn } from '../../test/fixtures.js';
import { session } from '../api/client.svelte.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import { polyfillDialog } from '../llm/test-fixtures.svelte.js';
import { kindOfPack, packFiles } from './diagram-test-fixtures.js';
import { drawn, EXPORT, mount, type Tab } from './diagram-test-mount.js';

polyfillDialog();

const SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><title>t</title><rect width="10" height="10" fill="#ffffff"/></svg>';
type Body = {
  chart: string;
  header: string;
  format: string;
  theme: string;
  preview?: boolean;
  options: Record<string, unknown>;
  text_mode?: string;
};
const answer = () =>
  new Response(SVG, {
    status: 200,
    headers: {
      'content-type': 'image/svg+xml; charset=utf-8',
      'content-disposition':
        'attachment; filename="seshatlas-pack-eight-sectors-2026-11-05-a1b2c3.svg"',
    },
  });
const refusal = (finding: string, pointer?: string) =>
  new AppError('VALIDATION_FAILED', {
    detail: 'x',
    errors: [{ code: finding, detail: 'x', ...(pointer ? { pointer } : {}) }],
  });

beforeEach(() => {
  localStorage.clear();
  let n = 0;
  URL.createObjectURL = vi.fn(() => `blob:test/${++n}`);
  URL.revokeObjectURL = vi.fn();
  session.set(loggedIn);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  await setUiLocale('en');
  session.reset();
});

async function setup(
  tab: Tab,
  name: 'maya-numerals' | 'feng-shui-compass' | 'human-design-centres',
  handler: (body: Body) => Response | Promise<Response> = answer,
  summary?: (s: ReturnType<typeof packFiles>['summary']) => ReturnType<typeof packFiles>['summary'],
) {
  const base = packFiles(name);
  const p = summary ? { ...base, summary: summary(base.summary) } : base;
  const m = await mount({
    tab,
    packs: [p],
    chosen: [kindOfPack(p)],
    extra: { [EXPORT]: ({ body }) => handler(body as Body) },
  });
  const s = await drawn();
  const user = userEvent.setup();
  return {
    ...m,
    p,
    s,
    user,
    exports: () => m.api.callsTo(EXPORT).map((c) => (c.input as { body: Body }).body),
    open: async () => {
      await user.click(within(s).getByRole('button', { name: 'Save as a picture' }));
      return screen.findByRole('dialog', { name: 'Save this chart as a picture' });
    },
  };
}

describe('the request', () => {
  it('on a tab with no picture of its own (Human Design) names the pack kind and sends the detail only (the pack declares no option)', async () => {
    const { open, exports, p } = await setup('human-design', 'human-design-centres');
    const dialog = await open();
    await within(dialog).findByRole('img');
    const body = exports()[0];
    expect(body).toMatchObject({
      chart: kindOfPack(p),
      preview: true,
      format: 'svg',
      header: 'minimal',
    });
    expect(body?.options).toEqual({ density: 'labelled' });
    // One picture, so no choice of picture is offered, and none of the tab's own is greyed out or named.
    expect(within(dialog).queryByRole('radiogroup', { name: 'Picture' })).toBeNull();
  });

  it('sends the detail and the pack’s own words that the page shows, and a change on the page changes the request', async () => {
    const { s, user, open, exports, p } = await setup('feng-shui', 'feng-shui-compass');
    await user.selectOptions(within(s).getByRole('combobox', { name: 'orientation' }), 'north_up');
    await user.click(within(s).getByRole('radio', { name: 'Marks and names' }));
    const dialog = await open();
    await within(dialog).findByRole('img');
    expect(exports()[0]).toMatchObject({ chart: kindOfPack(p), preview: true });
    expect(exports()[0]?.options).toEqual({
      density: 'labelled',
      pack: { orientation: 'north_up' },
    });
    expect(Object.keys(exports()[0]?.options ?? {})).toEqual(['density', 'pack']);
  });

  it('sends the detail the person chose', async () => {
    const { s, user, open, exports } = await setup('feng-shui', 'feng-shui-compass');
    await user.click(within(s).getByRole('radio', { name: 'Every detail' }));
    const dialog = await open();
    await within(dialog).findByRole('img');
    expect(exports()[0]?.options).toEqual({ density: 'full', pack: { orientation: 'south_up' } });
  });

  it('downloads with preview off and the same choices as the preview', async () => {
    const { open, exports, user } = await setup('feng-shui', 'feng-shui-compass');
    const dialog = await open();
    const download = await within(dialog).findByRole('button', { name: /^Download/ });
    await waitFor(() => expect(download).toBeEnabled());
    await user.click(download);
    await waitFor(() => expect(exports().some((b) => b.preview === false)).toBe(true));
    const saved = exports().find((b) => b.preview === false);
    expect(saved?.options).toEqual({ density: 'labelled', pack: { orientation: 'south_up' } });
  });
});

describe('what the dialog says', () => {
  it('shows the credit line that every saved file carries, says it cannot be switched off, and has no choice that leaves it out', async () => {
    const { open, p } = await setup('feng-shui', 'feng-shui-compass');
    const dialog = await open();
    const line = diagramCreditLine(
      { id: p.summary.id, version: p.summary.version },
      p.summary.credits,
    );
    expect(dialog.querySelector('[data-credit-line]')).toHaveTextContent(
      `A line under the picture names the pack and its credits, and it cannot be switched off: ${line}`,
    );
    expect(within(dialog).getByText(/^A picture drawn by an imported pack/)).toBeInTheDocument();
    // Every choice of the dialog is there as for any picture: SVG or PNG, theme, header, text.
    expect(within(dialog).getByRole('radio', { name: /SVG/ })).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: /PNG/ })).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio', { name: /credit/i })).toBeNull();
    expect(within(dialog).queryByRole('checkbox')).toBeNull();
  });

  it('says what a pack that reads the birth place does without it, only for such a pack', async () => {
    const plain = await setup('feng-shui', 'feng-shui-compass');
    expect(within(await plain.open()).queryByText(/reads the birth place/)).toBeNull();
    cleanup();
    const reads = await setup('feng-shui', 'feng-shui-compass', answer, (s) => ({
      ...s,
      reads_place: true,
    }));
    expect(
      within(await reads.open()).getByText(
        /This pack reads the birth place\. When the place may not leave/,
      ),
    ).toBeInTheDocument();
  });
});

describe('the refusals, each one sentence and never another picture', () => {
  it.each([
    ['not_installed', 'The diagram pack for this picture is not installed any more.'],
    ['disabled', 'The diagram pack for this picture is switched off.'],
    [
      'invalid',
      'The diagram pack for this picture does not pass the checks of this version, so it cannot draw.',
    ],
    [
      'incompatible',
      'The diagram pack for this picture was written for another version of this chart’s data.',
    ],
  ] as const)('%s', async (reason, sentence) => {
    const { open, exports } = await setup('feng-shui', 'feng-shui-compass', () => {
      throw diagramPackUnknown(reason);
    });
    const dialog = await open();
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(sentence);
    // A refusal of the rules: nothing to retry, and the request that was refused is the pack's, not another picture's.
    expect(within(alert).queryByRole('button', { name: 'Try again' })).toBeNull();
    expect(exports().every((b) => b.chart.startsWith('pack:'))).toBe(true);
    expect(within(dialog).getByRole('button', { name: /^Download/ })).toBeDisabled();
  });

  it('a place that is missing or may not leave, for a pack, in the pack’s own words with the places to fix it', async () => {
    const { open } = await setup('feng-shui', 'feng-shui-compass', () => {
      throw refusal('CHART_NEEDS_PLACE');
    });
    const alert = await within(await open()).findByRole('alert');
    expect(alert).toHaveTextContent('This pack reads the birth place, and no place is recorded');
    expect(alert).not.toHaveTextContent('North Indian');
    expect(within(alert).getAllByRole('link').length).toBeGreaterThan(0);
  });

  it('a character that cannot be drawn as shapes points to editable text, and the choice sends text_mode live', async () => {
    const { open, exports, user } = await setup('feng-shui', 'feng-shui-compass', (b) => {
      if (b.text_mode === 'live') return answer();
      throw refusal('OUTLINE_MISSING_GLYPH', '/body/text_mode');
    });
    const dialog = await open();
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent(
      'A character in this pack’s words or credit line cannot be drawn as shapes.',
    );
    expect(alert).not.toHaveTextContent('chart data pack');
    // The short header is no way out of it, editable text is.
    expect(within(alert).queryByRole('button', { name: 'Use the short header' })).toBeNull();
    await user.click(within(alert).getByRole('button', { name: 'Use editable text' }));
    await waitFor(() => expect(exports().some((b) => b.text_mode === 'live')).toBe(true));
    expect(exports().at(-1)?.chart.startsWith('pack:')).toBe(true);
  });

  it('a switched-off chart system is not said as the Vedic one', async () => {
    const { open } = await setup('feng-shui', 'feng-shui-compass', () => {
      throw refusal('CHART_SYSTEM_OFF');
    });
    const alert = await within(await open()).findByRole('alert');
    expect(alert).toHaveTextContent(
      'The chart system that this pack draws is switched off in Settings.',
    );
    expect(alert).not.toHaveTextContent('Vedic');
  });

  it('keeps the existing sentences for a built-in picture (the pack branches change nothing there)', async () => {
    const { reasonOf, exportGates } = await import('./export.js');
    const gates = exportGates({ redaction_min: 'none' } as never, null);
    expect(reasonOf(refusal('CHART_NEEDS_PLACE'), gates, 'Ada', 'minimal', 'vedic-north').key).toBe(
      'charts.export.refused.place',
    );
    expect(
      reasonOf(refusal('CHART_SYSTEM_OFF'), gates, 'Ada', 'minimal', 'mesoamerican-birth').key,
    ).toBe('charts.mm.pic.off');
    expect(
      reasonOf(
        refusal('OUTLINE_MISSING_GLYPH', '/body/text_mode'),
        gates,
        'Ada',
        'minimal',
        'western',
      ).key,
    ).toBe('charts.export.refused.glyph');
  });
});
