// The frozen report drawn as paper (M9 W3): every field, and the cases a snapshot can hold: no spread, an empty spread name, a null label,
// an empty slot, an image only when the snapshot has one, hostile text as text.
import { render, screen, within } from '@testing-library/svelte';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axeViolations } from '../../../test/axe.js';
import { loadArea, setUiLocale } from '../../i18n/index.svelte.js';
import ReportSheet from './ReportSheet.svelte';
import { IMG, reportContent } from './test-fixtures.js';

beforeAll(() => loadArea('professionalReport'));
afterEach(() => setUiLocale('en'));

const slots = () => screen.getAllByRole('figure');

describe('ReportSheet', () => {
  it('draws every field of the snapshot and nothing else', async () => {
    render(ReportSheet, {
      content: reportContent({
        session: {
          occurred_at: '2026-11-19T10:00:00+08:00',
          tz: 'Asia/Kuala_Lumpur',
          duration_min: 45,
          mode: 'online',
          fee: { amount: 80, currency: 'MYR' },
        },
        followups: [{ text: 'Walk **daily**.' }],
      }),
      version: 1,
    });
    expect(screen.getByRole('heading', { level: 1, name: 'Mira Chen · 2026-11-19' })).toBeVisible();
    const facts = within(screen.getByRole('banner'));
    expect(facts.getByText('Prepared by').nextElementSibling).toHaveTextContent('Mei Lin');
    expect(facts.getByText('Client').nextElementSibling).toHaveTextContent('Mira Chen');
    expect(facts.getByText('Date and time').nextElementSibling).toHaveTextContent(/Nov 19, 2026/);
    expect(facts.getByText('Duration').nextElementSibling).toHaveTextContent('45 min');
    expect(facts.getByText('Format').nextElementSibling).toHaveTextContent('Online');
    expect(facts.getByText('Fee').nextElementSibling).toHaveTextContent(/80/);
    expect(screen.getByText('Spread: Three cards')).toBeVisible();
    const [first, second] = slots();
    expect(within(first as HTMLElement).getByText('The past')).toBeVisible();
    expect(within(first as HTMLElement).getByText('The Moon')).toBeVisible();
    expect(within(first as HTMLElement).getByText('Upright')).toBeVisible();
    expect(within(second as HTMLElement).getByText('Two of Swords')).toBeVisible();
    expect(within(second as HTMLElement).getByText('Reversed')).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Summary' })).toBeVisible();
    expect(screen.getByText('We talked about the move and the pace of it.')).toBeVisible();
    expect(screen.getByText('Moon').tagName).toBe('STRONG');
    expect(screen.getByRole('heading', { name: 'Follow-up plan' })).toBeVisible();
    expect(screen.getByText('daily').tagName).toBe('STRONG');
    expect(screen.getByRole('heading', { name: 'Disclaimers' })).toBeVisible();
    expect(screen.getByRole('heading', { level: 3, name: 'For reflection' })).toBeVisible();
    expect(screen.getByText('Reflection only.')).toBeVisible();
    expect(screen.getByText('Template version 1')).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });

  it('leaves out what the snapshot does not have: no practitioner, duration, fee, follow-ups or disclaimers', () => {
    render(ReportSheet, {
      content: reportContent({
        practitioner_name: null,
        session: {
          occurred_at: '2026-11-19T10:00:00+08:00',
          tz: 'UTC',
          duration_min: null,
          mode: 'recorded',
        },
        summary: null,
        interpretations: [],
        disclaimers: [],
      }),
      version: 1,
    });
    for (const label of [
      'Prepared by',
      'Duration',
      'Fee',
      'Summary',
      'Interpretations',
      'Follow-up plan',
      'Disclaimers',
    ])
      expect(screen.queryByText(label)).toBeNull();
    expect(screen.getByText('Recorded')).toBeVisible();
  });

  it('says so when follow-ups were asked for and there are none', () => {
    render(ReportSheet, { content: reportContent({ followups: [] }), version: 1 });
    expect(screen.getByText('No follow-up notes were recorded.')).toBeVisible();
  });

  it('handles a session with no spread', () => {
    render(ReportSheet, { content: reportContent({ spread: null }), version: 1 });
    expect(screen.getByText('No cards were recorded for this session.')).toBeVisible();
    expect(screen.queryAllByRole('figure')).toEqual([]);
  });

  it('falls back to the key for a null label, shows no spread line for an empty name, and draws an empty slot', () => {
    render(ReportSheet, {
      content: reportContent({
        spread: {
          id: '',
          name: '',
          positions: [
            {
              key: 'clarifier',
              label: null,
              card_key: 'cups-03',
              orientation: 'merkstave',
              card_name: 'Cups 3',
              image_ref: null,
            },
            {
              key: 'future',
              label: 'The future',
              card_key: null,
              orientation: 'upright',
              card_name: '',
              image_ref: null,
            },
          ],
        },
      }),
      version: 1,
    });
    expect(screen.queryByText(/^Spread:/)).toBeNull();
    const [a, b] = slots() as HTMLElement[];
    expect(within(a as HTMLElement).getByText('clarifier')).toBeVisible();
    expect(within(a as HTMLElement).getByText('merkstave')).toBeVisible();
    expect(within(b as HTMLElement).getByText('The future')).toBeVisible();
    expect(within(b as HTMLElement).getByText('Empty position')).toBeVisible();
    expect(within(b as HTMLElement).queryByText('Upright')).toBeNull();
  });

  it('draws a card image only when the snapshot carries one of this app’s own routes', () => {
    const position = (key: string, image_ref: string | null) => ({
      key,
      label: key,
      card_key: 'major-18',
      orientation: 'reversed',
      card_name: 'The Moon',
      image_ref,
    });
    const { container } = render(ReportSheet, {
      content: reportContent({
        spread: {
          id: 'x',
          name: 'X',
          positions: [
            position('a', IMG),
            position('b', null),
            position('c', 'https://example.test/x.png'),
          ],
        },
      }),
      version: 1,
    });
    const imgs = container.querySelectorAll('img');
    expect(imgs).toHaveLength(1);
    expect(imgs[0]).toHaveAttribute('src', IMG);
    expect(imgs[0]).toHaveAttribute('alt', '');
    // The other two are plain card shapes with the position number.
    expect(container.querySelectorAll('svg.shape')).toHaveLength(2);
  });

  it('shows hostile text as text', () => {
    const evil = '<img src=x onerror="document.title=1"><script>document.title=2</script>';
    const { container } = render(ReportSheet, {
      content: reportContent({
        title: evil,
        practitioner_name: evil,
        client: { name: evil },
        summary: evil,
        interpretations: [
          { id: reportContent().interpretations[0]?.id ?? '', body: evil, position_key: null },
        ],
        disclaimers: [{ id: 'd', title: evil, body: evil }],
      }),
      version: 1,
    });
    expect(container.querySelectorAll('img, script')).toHaveLength(0);
    expect(screen.getAllByText(evil, { exact: false }).length).toBeGreaterThanOrEqual(5);
  });

  it('reads in Simplified Chinese and passes axe', async () => {
    await setUiLocale('zh-CN');
    render(ReportSheet, { content: reportContent({ followups: [] }), version: 1 });
    expect(screen.getByRole('heading', { name: '摘要' })).toBeVisible();
    expect(screen.getByText('出具人')).toBeVisible();
    expect(screen.getByText('线上')).toBeVisible();
    expect(screen.getByText('逆位')).toBeVisible();
    expect(screen.getByText('模板版本 1')).toBeVisible();
    expect(await axeViolations()).toEqual([]);
  });
});
