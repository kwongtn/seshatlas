import type { EntitySuggestion } from '@seshatlas/core';
import { fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { axeViolations } from '../../test/axe.js';
import { installFakeApi } from '../../test/fake-api.js';
import MentionHarness from '../../test/MentionHarness.svelte';
import { i18n } from '../i18n/index.svelte.js';
import { caretLine } from './caret.js';
import { entityNames } from './names.svelte.js';

// jsdom has no layout, so the measurement is scripted where a test needs one; otherwise the real one runs
// (and finds nothing to measure, which is the "below the field" fallback).
vi.mock('./caret.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('./caret.js')>();
  return { ...real, caretLine: vi.fn(real.caretLine) };
});

const ALEX: EntitySuggestion = {
  id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b',
  type: 'person',
  name: 'Alex Tan',
  aliases: ['Alex', '小亚'],
};
const LIGHTHOUSE: EntitySuggestion = {
  id: '0192f3a0-aaaa-7bbb-8ccc-ddddeeeeffff',
  type: 'project',
  name: 'Project Lighthouse',
  aliases: ['Lighthouse'],
};

function api() {
  return installFakeApi({
    'GET /api/entity-suggestions': ({ query }) => {
      const q = query.q?.toLowerCase() ?? '';
      return [ALEX, LIGHTHOUSE].filter(
        (e) => !q || [e.name, ...e.aliases].some((n) => n.toLowerCase().includes(q)),
      );
    },
    'GET /api/entities/:id': () => new Response(null, { status: 404 }),
  });
}

const field = () => screen.getByRole('textbox', { name: 'The question you asked' });
const mentions = () => screen.getByTestId('mentions').textContent;

beforeEach(() => {
  entityNames.clear();
  i18n.locale = 'en';
  vi.mocked(caretLine).mockClear();
  vi.unstubAllGlobals();
});

/** Gives the jsdom text area the height of a real field, so a measured caret line can be placed. */
function sized(height = 160) {
  Object.defineProperty(field(), 'clientHeight', { value: height, configurable: true });
}
const listTopOf = (list: HTMLElement) => list.style.getPropertyValue('--at-top');

describe('MentionText', () => {
  it('lists people after @, inserts @Name with Enter and adds the id', async () => {
    api();
    render(MentionHarness);
    const user = userEvent.setup({ delay: null });
    await user.click(field());
    await user.keyboard('Ask @al');
    const list = await screen.findByRole('listbox', { name: 'People and things' });
    expect(field()).toHaveAttribute('aria-autocomplete', 'list');
    expect(field()).toHaveAttribute('aria-controls', list.id);
    const options = screen.getAllByRole('option');
    expect(options).toHaveLength(1);
    expect(options[0]).toHaveTextContent('Alex Tan Person · Alex · 小亚');
    expect(field()).toHaveAttribute('aria-activedescendant', options[0]?.id);
    expect(await screen.findByText(/1 match\. Up and down arrows/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);

    await user.keyboard('{Enter}');
    expect(field()).toHaveValue('Ask @Alex Tan ');
    expect(mentions()).toBe(ALEX.id);
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(screen.getAllByText('Mentioned Alex Tan.').length).toBeGreaterThan(0);
    // The chip shows the mention, named.
    expect(screen.getByRole('button', { name: 'Remove Alex Tan' })).toBeInTheDocument();
  });

  it('moves with the arrows, takes the active one with Tab, and Esc closes for good', async () => {
    api();
    render(MentionHarness);
    const user = userEvent.setup({ delay: null });
    await user.click(field());
    await user.keyboard('@');
    await screen.findByRole('listbox');
    // A bare @ has nothing active: Enter would stay a newline.
    expect(field()).not.toHaveAttribute('aria-activedescendant');
    await user.keyboard('{ArrowDown}{ArrowDown}');
    expect(field().getAttribute('aria-activedescendant')).toMatch(/-1$/);
    await user.keyboard('{Tab}');
    expect(field()).toHaveValue('@Project Lighthouse ');
    expect(mentions()).toBe(LIGHTHOUSE.id);
    expect(field()).toHaveFocus();

    await user.keyboard('and @l');
    await screen.findByRole('listbox');
    await user.keyboard('{Escape}i');
    await new Promise((r) => setTimeout(r, 120));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(field()).toHaveValue('@Project Lighthouse and @li');
  });

  it('leaves every key to the input method while it composes (pinyin)', async () => {
    const fake = api();
    render(MentionHarness);
    const user = userEvent.setup({ delay: null });
    await user.click(field());
    await user.keyboard('和@a');
    await screen.findByRole('listbox');
    const before = fake.callsTo('GET /api/entity-suggestions').length;

    // Composing "xiaoya": Enter commits the composition, it must not insert the highlighted person.
    const el = field() as HTMLTextAreaElement;
    await fireEvent.compositionStart(el);
    el.value = '和@axiaoya';
    await fireEvent.input(el, { isComposing: true });
    await fireEvent.keyDown(el, { key: 'Enter', isComposing: true });
    await fireEvent.keyDown(el, { key: 'ArrowDown', keyCode: 229 });
    expect(el.value).toBe('和@axiaoya');
    expect(mentions()).toBe('');
    await new Promise((r) => setTimeout(r, 120));
    expect(fake.callsTo('GET /api/entity-suggestions').length).toBe(before);

    // The composition ends with 小亚: now the suggestions follow the committed text.
    el.value = '和@小亚';
    el.setSelectionRange(4, 4);
    await fireEvent.compositionEnd(el);
    await waitFor(() =>
      expect(fake.callsTo('GET /api/entity-suggestions').at(-1)?.input).toMatchObject({
        query: { q: '小亚' },
      }),
    );
    await screen.findByRole('option', { name: /Alex Tan/ });
    await user.keyboard('{Enter}');
    expect(field()).toHaveValue('和@Alex Tan ');
    expect(mentions()).toBe(ALEX.id);
  });
});

describe('MentionText: where the list opens', () => {
  it('opens under the caret line when the field can be measured, and says so only by position', async () => {
    api();
    vi.mocked(caretLine).mockReturnValue({ top: 48, height: 24 });
    render(MentionHarness);
    sized();
    const user = userEvent.setup({ delay: null });
    await user.click(field());
    await user.keyboard('Ask @al');
    const list = await screen.findByRole('listbox', { name: 'People and things' });
    expect(list).toHaveClass('at-caret');
    expect(listTopOf(list)).toBe('76px'); // 0 + 48 + 24 + 4
    // The semantics did not change: same roles, same tie to the text area.
    expect(field()).toHaveAttribute('aria-controls', list.id);
    expect(field().getAttribute('aria-activedescendant')).toBe(
      screen.getAllByRole('option')[0]?.id,
    );
    expect(await axeViolations()).toEqual([]);

    // The caret moved to another line: the list follows when the person types on.
    vi.mocked(caretLine).mockReturnValue({ top: 96, height: 24 });
    await user.keyboard('e');
    await waitFor(() => expect(listTopOf(list)).toBe('124px'));
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('listbox')).toBeNull();
  });

  it('stays below the field when the caret line cannot be measured', async () => {
    api();
    vi.mocked(caretLine).mockReturnValue(null);
    render(MentionHarness);
    sized();
    const user = userEvent.setup({ delay: null });
    await user.click(field());
    await user.keyboard('@a');
    const list = await screen.findByRole('listbox');
    expect(list).not.toHaveClass('at-caret');
    expect(listTopOf(list)).toBe('');
  });

  it('stays below the field on a narrow screen', async () => {
    api();
    vi.mocked(caretLine).mockReturnValue({ top: 48, height: 24 });
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 40rem)',
      media: query,
    }));
    render(MentionHarness);
    sized();
    const user = userEvent.setup({ delay: null });
    await user.click(field());
    await user.keyboard('@a');
    expect(await screen.findByRole('listbox')).not.toHaveClass('at-caret');
  });

  it('does not measure, open or move the list while an input method composes', async () => {
    api();
    vi.mocked(caretLine).mockReturnValue({ top: 48, height: 24 });
    render(MentionHarness);
    sized();
    const user = userEvent.setup({ delay: null });
    await user.click(field());
    await user.keyboard('和@a');
    const list = await screen.findByRole('listbox');
    expect(listTopOf(list)).toBe('76px');
    vi.mocked(caretLine).mockClear();
    vi.mocked(caretLine).mockReturnValue({ top: 96, height: 24 });

    const el = field() as HTMLTextAreaElement;
    await fireEvent.compositionStart(el);
    el.value = '和@axiao';
    await fireEvent.input(el, { isComposing: true });
    await fireEvent.scroll(el);
    await fireEvent(window, new Event('resize'));
    await fireEvent.keyDown(el, { key: 'ArrowDown', keyCode: 229 });
    await fireEvent.keyDown(el, { key: 'Enter', isComposing: true });
    expect(caretLine).not.toHaveBeenCalled();
    expect(listTopOf(list)).toBe('76px');
    expect(el.value).toBe('和@axiao');
    expect(mentions()).toBe('');

    // The composition ends: the text is final, so the list may follow the caret again.
    el.value = '和@小亚';
    el.setSelectionRange(4, 4);
    await fireEvent.compositionEnd(el);
    await waitFor(() => expect(listTopOf(screen.getByRole('listbox'))).toBe('124px'));
  });

  it('opens nothing on its own: a text area that is not in a mention never measures', async () => {
    api();
    render(MentionHarness);
    sized();
    const user = userEvent.setup({ delay: null });
    await user.click(field());
    await user.keyboard('plain words');
    await fireEvent.scroll(field());
    expect(caretLine).not.toHaveBeenCalled();
    expect(screen.queryByRole('listbox')).toBeNull();
  });
});

describe('MentionChips', () => {
  it('adds a mention by name and warns when a removed one is still written in the text', async () => {
    api();
    render(MentionHarness, { text: 'Ask @Alex Tan ' });
    const user = userEvent.setup({ delay: null });
    await user.click(screen.getByRole('button', { name: 'Mention someone' }));
    const picker = screen.getByRole('combobox', { name: 'Find a person or thing' });
    expect(picker).toHaveFocus();
    await user.keyboard('ale');
    await user.click(await screen.findByRole('option', { name: /Alex Tan/ }));
    expect(mentions()).toBe(ALEX.id);
    expect(screen.getByRole('button', { name: 'Mention someone' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Remove Alex Tan' }));
    expect(mentions()).toBe('');
    expect(screen.getByText(/“@Alex Tan” is still in the text/)).toBeInTheDocument();
    expect(await axeViolations()).toEqual([]);
  });
});
