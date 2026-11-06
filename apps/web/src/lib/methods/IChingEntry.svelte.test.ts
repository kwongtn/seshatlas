import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { i18n } from '../i18n/index.svelte.js';
import IChingEntry from './IChingEntry.svelte';
import { emptyCast, type LineValue } from './iching.js';
import { ichingData } from './iching-fixture.js';

afterEach(() => {
  i18n.locale = 'en';
});

const mount = (over: Record<string, unknown> = {}) => {
  const c = emptyCast();
  return render(IChingEntry, {
    lines: c.lines,
    technique: c.technique,
    note: c.note,
    methodData: ichingData,
    ...over,
  });
};
const row = (n: number) => screen.getByRole('group', { name: new RegExp(`^Line ${n}\\b`) });
const checkedValues = () =>
  [1, 2, 3, 4, 5, 6].map((n) => {
    const r = within(row(n)).queryAllByRole('radio') as HTMLInputElement[];
    return r.find((x) => x.checked)?.value ?? null;
  });

describe('IChingEntry', () => {
  it('starts with nothing chosen, no hexagram and a calm count of what is left', () => {
    mount();
    expect(screen.getAllByRole('radio').filter((r) => (r as HTMLInputElement).checked)).toEqual([]);
    expect(screen.getAllByRole('radio')).toHaveLength(5 + 6 * 4);
    expect(row(1)).toHaveAccessibleName('Line 1 (bottom)');
    expect(row(6)).toHaveAccessibleName('Line 6 (top)');
    expect(screen.getByText('6 lines left.')).toBeInTheDocument();
    expect(screen.queryByText(/^Hexagram \d/)).toBeNull();
    expect(screen.getByRole('radio', { name: /^3 coins|Three coins/ })).toBeInTheDocument();
    expect(within(row(1)).getByRole('radio', { name: '6 Old yin (changing)' })).toBeInTheDocument();
    expect(
      within(row(1)).getByRole('radio', { name: '9 Old yang (changing)' }),
    ).toBeInTheDocument();
  });

  it('takes 6, 7, 8, 9, 7, 7 from the keyboard, bottom up, and shows the hexagram only after the sixth', async () => {
    mount();
    await userEvent.click(screen.getByRole('radio', { name: 'Three coins' }));
    await userEvent.tab();
    expect(row(1).contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('6789');
    expect(checkedValues()).toEqual(['6', '7', '8', '9', null, null]);
    expect(row(5).contains(document.activeElement)).toBe(true);
    expect(screen.getByRole('status')).toHaveTextContent(
      'Line 4 set to 9, Old yang (changing). 2 lines left.',
    );
    expect(screen.queryByText(/^Hexagram \d/)).toBeNull();
    expect(
      screen.getByText('The hexagram appears once all six lines are set.'),
    ).toBeInTheDocument();

    await userEvent.keyboard('7');
    expect(screen.queryByText(/^Hexagram \d/)).toBeNull();
    await userEvent.keyboard('7');
    expect(checkedValues()).toEqual(['6', '7', '8', '9', '7', '7']);
    expect(row(6).contains(document.activeElement)).toBe(true); // the sixth stays put
    expect(screen.getByRole('status')).toHaveTextContent(
      'All six lines are set. Primary hexagram 6, 讼 Dispute.',
    );

    const preview = screen.getByRole('group', { name: 'Your hexagram' });
    const primary = within(preview).getByRole('group', { name: 'Primary hexagram' });
    expect(primary).toHaveTextContent('Hexagram 6');
    expect(primary).toHaveTextContent('讼');
    expect(primary).toHaveTextContent('Sòng');
    expect(primary).toHaveTextContent('Dispute');
    expect(primary).toHaveTextContent('Lower trigram ☵ 坎 Water');
    expect(primary).toHaveTextContent('Upper trigram ☰ 乾 Heaven');
    expect(within(preview).getByText('Changing lines: 1, 4.')).toBeInTheDocument();
    const relating = within(preview).getByRole('group', { name: 'Relating hexagram' });
    expect(relating).toHaveTextContent('Hexagram 61');
    expect(relating).toHaveTextContent('中孚');
    expect(await axeViolations()).toEqual([]);
  });

  it('moves within a line with the arrow keys and ignores other keys and modified digits', async () => {
    mount();
    await userEvent.click(screen.getByRole('radio', { name: 'Yarrow stalks' }));
    await userEvent.tab();
    expect(row(1).contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('a{Control>}7{/Control}');
    expect(checkedValues().every((v) => v === null)).toBe(true);
    await userEvent.keyboard('{ArrowRight}');
    expect(checkedValues()[0]).toBe('7');
    expect(screen.getByRole('status')).toHaveTextContent(
      'Line 1 set to 7, Young yang. 5 lines left.',
    );
    await userEvent.tab();
    expect(row(2).contains(document.activeElement)).toBe(true);
  });

  it('shows no relating hexagram when no line changes, and works without the table', async () => {
    const { unmount } = mount();
    await userEvent.click(within(row(1)).getByRole('radio', { name: '7 Young yang' }));
    for (const n of [2, 3, 4, 5, 6]) {
      await userEvent.click(
        within(row(n)).getByRole('radio', { name: n % 2 ? '7 Young yang' : '8 Young yin' }),
      );
    }
    expect(screen.getByText('No changing lines.')).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Relating hexagram' })).toBeNull();
    unmount();

    mount({ methodData: null, lines: [7, 8, 7, 8, 7, 8] as LineValue[] });
    expect(screen.getByText(/hexagram table could not be loaded/)).toBeInTheDocument();
    expect(screen.queryByText(/^Hexagram \d/)).toBeNull();
    expect(
      screen.getByRole('img', { name: /top line to bottom: yin; yang; yin; yang; yin; yang/ }),
    ).toBeInTheDocument();
  });

  it('shows errors at the field they belong to, and what is missing after a failed continue', async () => {
    mount({
      errors: new Map([
        ['cast/technique', 'Technique is not valid.'],
        ['cast/lines/2', 'Line 3 is not valid.'],
      ]),
    });
    expect(
      within(screen.getByRole('group', { name: 'How you cast' })).getByText(
        'Technique is not valid.',
      ),
    ).toBeInTheDocument();
    expect(within(row(3)).getByText('Line 3 is not valid.')).toBeInTheDocument();
    expect(within(row(2)).queryByText(/not valid/)).toBeNull();
  });

  it('says which fields are still empty once submitted', () => {
    mount({ submitted: true });
    expect(screen.getByText('Choose how you cast.')).toBeInTheDocument();
    expect(screen.getAllByText('Choose a value for this line.')).toHaveLength(6);
  });

  it('keeps what the person typed in the note and limits it to 500 characters', async () => {
    mount();
    const note = screen.getByRole('textbox', { name: /Your note/ });
    expect(note).toHaveAttribute('maxlength', '500');
    await userEvent.type(note, 'Asked about the move');
    expect(note).toHaveValue('Asked about the move');
  });

  it('is accessible in English and in Chinese, empty and complete', async () => {
    const { unmount } = mount();
    expect(await axeViolations()).toEqual([]);
    unmount();
    i18n.locale = 'zh-CN';
    mount({ technique: 'dice', lines: [6, 7, 8, 9, 7, 7] as LineValue[] });
    expect(await axeViolations()).toEqual([]);
    expect(screen.getByRole('group', { name: '第1爻（最下）' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: '骰子' })).toBeChecked();
    const primary = screen.getByRole('group', { name: '本卦' });
    expect(primary).toHaveTextContent('第6卦');
    expect(primary).toHaveTextContent('讼');
  });
});
