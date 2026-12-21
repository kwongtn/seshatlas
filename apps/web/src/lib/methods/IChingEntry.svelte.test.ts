import { render, screen, within } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { withIching } from '../../test/iching-settings.js';
import { installPopover, resetPopovers } from '../../test/popover.js';
import { i18n } from '../i18n/index.svelte.js';
import IChingEntry from './IChingEntry.svelte';
import { emptyCast, type LineValue } from './iching.js';
import { ichingData } from './iching-fixture.js';

installPopover();
afterEach(() => {
  resetPopovers();
  i18n.locale = 'en';
  vi.restoreAllMocks();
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
/** The entry's own live region (the toggletip of the typed field has an empty one of its own). */
const announced = () => document.querySelector('p[role="status"]') as HTMLElement;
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
    (within(row(1)).getAllByRole('radio')[0] as HTMLElement).focus();
    expect(row(1).contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('6789');
    expect(checkedValues()).toEqual(['6', '7', '8', '9', null, null]);
    expect(row(5).contains(document.activeElement)).toBe(true);
    expect(announced()).toHaveTextContent('Line 4 set to 9, Old yang (changing). 2 lines left.');
    expect(screen.queryByText(/^Hexagram \d/)).toBeNull();
    expect(
      screen.getByText('The hexagram appears once all six lines are set.'),
    ).toBeInTheDocument();

    await userEvent.keyboard('7');
    expect(screen.queryByText(/^Hexagram \d/)).toBeNull();
    await userEvent.keyboard('7');
    expect(checkedValues()).toEqual(['6', '7', '8', '9', '7', '7']);
    expect(row(6).contains(document.activeElement)).toBe(true); // the sixth stays put
    expect(announced()).toHaveTextContent('All six lines are set. Primary hexagram 6, 讼 Dispute.');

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
    // Lines 2-4 are the lower trigram (离) and 3-5 the upper (巽): 家人.
    const nuclear = within(preview).getByRole('group', { name: 'Nuclear hexagram' });
    expect(nuclear).toHaveTextContent('Hexagram 37');
    expect(nuclear).toHaveTextContent('家人');
    expect(await axeViolations()).toEqual([]);
  });

  it('moves within a line with the arrow keys and ignores other keys and modified digits', async () => {
    mount();
    await userEvent.click(screen.getByRole('radio', { name: 'Yarrow stalks' }));
    (within(row(1)).getAllByRole('radio')[0] as HTMLElement).focus();
    expect(row(1).contains(document.activeElement)).toBe(true);
    await userEvent.keyboard('a{Control>}7{/Control}');
    expect(checkedValues().every((v) => v === null)).toBe(true);
    await userEvent.keyboard('{ArrowRight}');
    expect(checkedValues()[0]).toBe('7');
    expect(announced()).toHaveTextContent('Line 1 set to 7, Young yang. 5 lines left.');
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
    // The nuclear hexagram does not depend on a line changing.
    expect(screen.getByRole('group', { name: 'Nuclear hexagram' })).toHaveTextContent(
      'Hexagram 64',
    );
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

  describe('typed entry', () => {
    const field = () => screen.getByRole('textbox', { name: 'Your cast' });
    const type = async (text: string) => userEvent.type(field(), text);
    const set = async () => userEvent.click(screen.getByRole('button', { name: 'Set the lines' }));

    it('is open by default, with the button to the right of the box and no disclosure', () => {
      mount();
      expect(document.querySelector('details')).toBeNull();
      expect(screen.queryByText('Type the cast instead')).toBeNull();
      const box = field();
      expect(box).toBeVisible();
      const button = screen.getByRole('button', { name: 'Set the lines' });
      // Same row, the box first: the button follows it in the reading and tab order.
      expect(box.parentElement).toBe(button.parentElement);
      expect(box.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(box).toHaveAccessibleDescription('Separate the parts with spaces or commas.');
    });

    it('keeps the explanation in a toggletip beside the label that opens by click or key, and shows the shapes', async () => {
      mount();
      const help = screen.getByRole('button', { name: 'How to type your cast' });
      expect(help).toHaveAttribute('aria-expanded', 'false');
      expect(help).not.toHaveAttribute('data-hint'); // not a Beginner hint: drawn in every mode, not counted by ADR-0084
      expect(screen.queryByRole('group', { name: 'How to type your cast' })).toBeNull();
      // The label row, outside the label: the name of the field stays "Your cast".
      expect(help.closest('label')).toBeNull();
      expect(field()).toHaveAccessibleName('Your cast');

      help.focus();
      await userEvent.keyboard('{Enter}');
      expect(help).toHaveAttribute('aria-expanded', 'true');
      const box = screen.getByRole('group', { name: 'How to type your cast' });
      expect(within(box).getByText(/Already have the result of your cast/)).toBeInTheDocument();
      for (const shape of [
        'Six line values',
        'Two trigrams and a moving line',
        'A hexagram and its changing lines',
      ])
        expect(within(box).getByText(shape)).toBeInTheDocument();
      expect(within(box).getByRole('list', { name: 'Trigram numbers' }).children).toHaveLength(8);
      expect(await axeViolations()).toEqual([]);
      await userEvent.keyboard('{Escape}');
      expect(help).toHaveAttribute('aria-expanded', 'false');
    });

    it('reads six typed values as such, shows it, and sets all six lines only when asked, with no technique chosen', async () => {
      mount();
      await type('789867');
      expect(screen.getByText('Reading as: Six line values: 7 8 9 8 6 7')).toBeInTheDocument();
      expect(checkedValues().every((v) => v === null)).toBe(true); // typing alone sets nothing
      await set();
      expect(checkedValues()).toEqual(['7', '8', '9', '8', '6', '7']);
      expect(
        screen.getByText(
          'The six lines are set from what you typed. Primary hexagram 22, 贲 Adornment.',
          { selector: '[role="status"]' },
        ),
      ).toBeInTheDocument();
      expect(screen.getByText('Changing lines: 3, 5.')).toBeInTheDocument();
      expect(
        screen
          .getAllByRole('radio')
          .filter(
            (r) =>
              (r as HTMLInputElement).name.startsWith('tech-') && (r as HTMLInputElement).checked,
          ),
      ).toEqual([]);
    });

    it('reads three words as two trigrams and a moving line: 3 5 2 is hexagram 50 changing to 56', async () => {
      mount();
      await type('3 5 2');
      expect(
        screen.getByText(
          'Reading as: Two trigrams and a moving line: upper trigram 3 ☲ 离, lower trigram 5 ☴ 巽, moving line 2',
        ),
      ).toBeInTheDocument();
      expect(checkedValues().every((v) => v === null)).toBe(true);
      await userEvent.keyboard('{Enter}');
      expect(checkedValues()).toEqual(['8', '9', '7', '7', '8', '7']);
      const preview = screen.getByRole('group', { name: 'Your hexagram' });
      expect(within(preview).getByRole('group', { name: 'Primary hexagram' })).toHaveTextContent(
        'Hexagram 50',
      );
      expect(within(preview).getByRole('group', { name: 'Relating hexagram' })).toHaveTextContent(
        'Hexagram 56',
      );
    });

    it('reads trigram names, and a number first as a hexagram with its changing lines', async () => {
      mount();
      await type('乾, kun, 1');
      await set();
      expect(checkedValues()).toEqual(['6', '8', '8', '7', '7', '7']);
      await userEvent.clear(field());
      await type('11 25');
      expect(
        screen.getByText(
          'Reading as: A hexagram and its changing lines: hexagram 11, changing lines 2, 5',
        ),
      ).toBeInTheDocument();
      await set();
      expect(checkedValues()).toEqual(['7', '9', '7', '8', '6', '8']);
      await userEvent.clear(field());
      await type('11');
      expect(screen.getByText(/hexagram 11, no changing lines/)).toBeInTheDocument();
    });

    it('stays quiet while typing, then says what is wrong once asked or left, changes nothing, and follows the next keystroke', async () => {
      mount({ lines: [7, 7, 7, 7, 7, 7] as LineValue[] });
      await type('9 1 1');
      // The shape is shown at once; the problem waits for Enter or leaving the field.
      expect(screen.getByText('Reading as: Two trigrams and a moving line')).toBeInTheDocument();
      expect(field()).toBeValid();
      await userEvent.keyboard('{Enter}');
      expect(field()).toBeInvalid();
      expect(field()).toHaveFocus();
      expect(field()).toHaveAccessibleDescription(/number from 1 to 8 or a name/);
      expect(checkedValues()).toEqual(['7', '7', '7', '7', '7', '7']);
      expect(document.querySelector('form [aria-live="polite"]')).toHaveTextContent(
        /number from 1 to 8 or a name/,
      );
      await userEvent.clear(field());
      await type('3 1 1');
      expect(field()).toBeValid();

      await userEvent.clear(field());
      await type('65');
      expect(field()).toBeValid();
      await userEvent.tab(); // leaving the field with something in it
      expect(field()).toBeInvalid();
      expect(screen.getByText('The hexagram number is from 1 to 64.')).toBeInTheDocument();

      await userEvent.clear(field());
      expect(field()).toBeValid();
      await userEvent.keyboard('{Enter}'); // nothing typed
      expect(screen.getAllByText(/This is not one of the three ways/)[0]).toBeInTheDocument();
    });

    it('is accessible open, with a problem showing, in English and in Chinese', async () => {
      const { unmount } = mount();
      expect(await axeViolations()).toEqual([]);
      await type('9 1 1');
      await userEvent.keyboard('{Enter}');
      expect(await axeViolations()).toEqual([]);
      unmount();
      i18n.locale = 'zh-CN';
      mount();
      expect(await axeViolations()).toEqual([]);
      await userEvent.type(screen.getByRole('textbox', { name: '起卦结果' }), '七八九八六七');
      expect(screen.getByText('识别为：六爻数值: 7 8 9 8 6 7')).toBeInTheDocument();
      await userEvent.click(screen.getByRole('button', { name: '设为六爻' }));
      expect(screen.getByRole('group', { name: '本卦' })).toHaveTextContent('第22卦');
    });
  });

  describe("the person's conventions (Settings, ADR-0161)", () => {
    const lineNames = () =>
      screen
        .getAllByRole('group', { name: /^Line \d/ })
        .map((g) => g.textContent?.match(/^Line \d/)?.[0]);
    const previewNames = () =>
      within(screen.getByRole('group', { name: 'Your hexagram' }))
        .getAllByRole('group')
        .map((g) => document.getElementById(g.getAttribute('aria-labelledby') ?? '')?.textContent);
    /** 泰 (King Wen 11): three yang under three yin, and the lines of the 讼 cast, which changes. */
    const tai = [7, 7, 7, 8, 8, 8] as LineValue[];

    it('lists the lines from the top and moves down as the person presses 6 to 9, when they start from the top', async () => {
      withIching({ entry_from: 'top' });
      mount();
      expect(lineNames()).toEqual(['Line 6', 'Line 5', 'Line 4', 'Line 3', 'Line 2', 'Line 1']);
      expect(screen.getByText(/^Start with the top line\./)).toBeInTheDocument();
      (within(row(6)).getAllByRole('radio')[0] as HTMLElement).focus();
      await userEvent.keyboard('7896');
      expect(checkedValues()).toEqual([null, null, '6', '9', '8', '7']);
      expect(row(2).contains(document.activeElement)).toBe(true);
    });

    it('reads 6 to 9 the other way round: 7 and 8 are the lines that change, and a saved cast holds the usual values', async () => {
      withIching({ changing_lines: 'reversed' });
      mount();
      expect(
        within(row(1)).getByRole('radio', { name: '7 Old yang (changing)' }),
      ).toBeInTheDocument();
      expect(
        within(row(1)).getByRole('radio', { name: '8 Old yin (changing)' }),
      ).toBeInTheDocument();
      expect(within(row(1)).getByRole('radio', { name: '9 Young yang' })).toBeInTheDocument();
      (within(row(1)).getAllByRole('radio')[0] as HTMLElement).focus();
      await userEvent.keyboard('78');
      // typed 7 is the old yang 9 and typed 8 the old yin 6
      expect(checkedValues()).toEqual(['9', '6', null, null, null, null]);
      expect(announced()).toHaveTextContent('Line 2 set to 8, Old yin (changing).');
    });

    it('offers only yin and yang when no line changes, takes 6 to 9 by their parity and keeps a stored 6 as yin', async () => {
      withIching({ changing_lines: 'none' });
      const first = mount();
      expect(screen.getAllByRole('radio')).toHaveLength(5 + 6 * 2);
      expect(
        within(row(1))
          .getAllByRole('radio')
          .map((r) => r.getAttribute('value')),
      ).toEqual(['7', '8']);
      (within(row(1)).getAllByRole('radio')[0] as HTMLElement).focus();
      await userEvent.keyboard('69');
      expect(checkedValues()).toEqual(['8', '7', null, null, null, null]);
      expect(announced()).toHaveTextContent('Line 2 set to Yang. 4 lines left.');
      first.unmount();
      mount({ lines: [6, 7, 7, 7, 7, 7] });
      expect(within(row(1)).getByRole('radio', { name: 'Yin' })).toBeChecked();
    });

    it('numbers the hexagram in the order the person chose and says so', () => {
      withIching({ hexagram_order: 'fu-xi' });
      mount({ technique: 'dice', lines: tai });
      // 泰 is 11 in King Wen's order and 8 in Fu Xi's
      expect(screen.getByRole('group', { name: 'Primary hexagram' })).toHaveTextContent(
        'Hexagram 8 (Fu Xi order)',
      );
    });

    it('shows the hexagrams in the order and layout the person chose', () => {
      withIching({ hexagram_sequence: ['nuclear', 'relating', 'primary'], hexagram_flow: 'row' });
      const { container } = mount({ technique: 'dice', lines: [6, 7, 8, 9, 7, 7] as LineValue[] });
      expect(previewNames()).toEqual(['Nuclear hexagram', 'Relating hexagram', 'Primary hexagram']);
      expect(container.querySelector('.entry')).toHaveClass('row');
    });

    it('reads what is typed by the same conventions', async () => {
      withIching({ hexagram_order: 'fu-xi', entry_from: 'top' });
      mount();
      const box = screen.getByRole('textbox', { name: 'Your cast' });
      // Fu Xi 8 is 泰
      await userEvent.type(box, '8{Enter}');
      expect(checkedValues()).toEqual(['7', '7', '7', '8', '8', '8']);
      expect(
        screen.getByText(
          'Reading as: A hexagram and its changing lines: hexagram 8 (Fu Xi order), no changing lines',
        ),
      ).toBeInTheDocument();
      // six values from the top: the first typed is line 6
      await userEvent.clear(box);
      await userEvent.type(box, '789867{Enter}');
      expect(checkedValues()).toEqual(['7', '6', '8', '9', '8', '7']);
    });

    it('refuses a moving line when no line changes, and says why', async () => {
      withIching({ changing_lines: 'none' });
      mount();
      await userEvent.type(screen.getByRole('textbox', { name: 'Your cast' }), '3 5 2{Enter}');
      expect(checkedValues()).toEqual([null, null, null, null, null, null]);
      expect(screen.getAllByText(/Your settings say that no line changes/).length).toBeGreaterThan(
        0,
      );
    });

    it('is accessible under the other conventions', async () => {
      withIching({
        entry_from: 'top',
        changing_lines: 'none',
        hexagram_flow: 'row',
        changing_mark: 'dot',
      });
      mount({ technique: 'dice', lines: tai });
      expect(await axeViolations()).toEqual([]);
    });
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
