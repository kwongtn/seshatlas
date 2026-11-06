// M5 helpers: readings of the new methods recorded through the API, and the screenshot walk's output
// folder. Every card is named explicitly (P1): nothing here chooses one.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const LENORMAND = { method: 'lenormand', deck_ref: 'petit-lenormand-36@1.0.0' } as const;
const lenormandRef = (n: number) => `petit-lenormand-36/${String(n).padStart(2, '0')}`;

/** Lenormand card numbers laid row by row on a grid `cols` wide; the significator is one of them (no position). */
export function lenormandBody(
  cols: number,
  spread: string,
  cards: number[],
  over: Record<string, unknown> = {},
  significator?: number,
) {
  return {
    kind: 'reading',
    ...LENORMAND,
    occurred_at: '2026-10-31T17:48:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    question: 'Where does the move stand?',
    spread_ref: `${spread}@1.0.0`,
    placements: [
      ...cards.map((n, i) => ({
        role: 'position',
        position_key: `r${Math.floor(i / cols) + 1}c${(i % cols) + 1}`,
        card_ref: lenormandRef(n),
        sequence: i + 1,
      })),
      ...(significator
        ? [
            {
              role: 'significator',
              card_ref: lenormandRef(significator),
              sequence: cards.length + 1,
            },
          ]
        : []),
    ],
    ...over,
  };
}

/** The 36 cards in house order (card n in house n): a short Grand Tableau. */
export const GRAND_TABLEAU = Array.from({ length: 36 }, (_, i) => i + 1);

/** An I Ching reading: the person cast and typed in these lines (bottom first). */
export function ichingBody(
  lines: number[],
  over: Record<string, unknown> = {},
  technique = 'three-coin',
) {
  return {
    kind: 'reading',
    method: 'iching',
    occurred_at: '2026-10-31T17:48:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    question: 'Should I wait?',
    deck_ref: null,
    spread_ref: null,
    placements: [],
    cast: { technique, lines },
    ...over,
  };
}

/** The three-card playing-card reading of the spec: 7 of hearts, queen of spades, a joker. */
export function playingBody(over: Record<string, unknown> = {}) {
  const cards = ['hearts-7', 'spades-q', 'joker-red'];
  return {
    kind: 'reading',
    method: 'playing-cards',
    deck_ref: 'playing-cards-52@1.0.0',
    occurred_at: '2026-10-31T17:48:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    question: 'What is on my plate?',
    spread_ref: 'three-card@1.0.0',
    placements: cards.map((c, i) => ({
      role: 'position',
      position_key: `p${i + 1}`,
      card_ref: `playing-cards-52/${c}`,
      sequence: i + 1,
    })),
    ...over,
  };
}

/** A rune spread: fehu (reversed), gebo (cannot be) and othala. */
export function runesBody(over: Record<string, unknown> = {}) {
  const runes: [string, number][] = [
    ['fehu', 180],
    ['gebo', 0],
    ['othala', 0],
  ];
  return {
    kind: 'reading',
    method: 'runes',
    deck_ref: 'elder-futhark@1.0.0',
    occurred_at: '2026-10-31T17:48:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    question: 'What do the runes say about the move?',
    spread_ref: 'three-card@1.0.0',
    placements: runes.map(([key, rotation], i) => ({
      role: 'position',
      position_key: `p${i + 1}`,
      card_ref: `elder-futhark/${key}`,
      rotation_deg: rotation,
      sequence: i + 1,
    })),
    ...over,
  };
}

/** Serious or critical WCAG 2.x A/AA violations on the page now, one line each (`skip`: rule ids of a tracked finding). */
export async function serious(page: Page, skip: string[] = []): Promise<string[]> {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .disableRules(skip)
    .analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map(
      (v) =>
        `${v.id} (${v.impact}): ${v.help} -> ${v.nodes
          .map((n) => n.target.join(' '))
          .slice(0, 3)
          .join(' | ')}`,
    );
}

/** The screen has finished loading (a heading, no skeletons). */
export async function settled(page: Page) {
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('.sk')).toHaveCount(0);
}

/** No sideways scrolling at the page level. */
export const fitsWidth = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** `M5_SHOTS=<dir>`: where the screenshot walk writes (nothing is committed); null when not asked for. */
export function shotsDir(...parts: string[]): string | null {
  const root = process.env.M5_SHOTS;
  if (!root) return null;
  const dir = join(root, ...parts);
  mkdirSync(dir, { recursive: true });
  return dir;
}
