// How a person sees and enters I Ching casts (ADR-0161): a few conventions that differ between traditions. They change what the
// screen shows and how what is typed is read, never what a cast stores (six values 6 to 9, bottom line first, SPEC §7.7), so a
// saved reading, search, export and MCP read the same under every choice. Only the person sets them.
import { z } from 'zod';
import { CHANGING_LINES, ENTRY_FROM } from '../methods/iching-input.js';
import { HEXAGRAM_ORDERS } from '../methods/iching-order.js';

/** The three hexagrams of a cast: 本卦, 之卦 (only when a line changes) and 互卦. */
export const HEXAGRAM_PARTS = ['primary', 'relating', 'nuclear'] as const;
export type HexagramPart = (typeof HEXAGRAM_PARTS)[number];

export const IChingSettings = z.strictObject({
  /** The numbering of the hexagrams shown and typed. */
  hexagram_order: z.enum(HEXAGRAM_ORDERS).default('king-wen'),
  /** Which of the three hexagrams comes first, second and third in the preview and on the reading page. */
  hexagram_sequence: z
    .array(z.enum(HEXAGRAM_PARTS))
    .length(3)
    .refine((a) => new Set(a).size === 3, 'Each hexagram is placed once')
    .default([...HEXAGRAM_PARTS]),
  /** Stacked, or side by side where there is room. */
  hexagram_flow: z.enum(['column', 'row']).default('column'),
  /** How a changing line is marked: a ring on yang and a cross on yin (the traditional marks), a dot, or a cross, at the centre of the line. */
  changing_mark: z.enum(['traditional', 'dot', 'cross']).default('traditional'),
  /** What 6 to 9 mean to the person entering a cast (`storedLine`). */
  changing_lines: z.enum(CHANGING_LINES).default('usual'),
  /** The line a person starts with when they give six lines in a row. */
  entry_from: z.enum(ENTRY_FROM).default('bottom'),
});
export type IChingSettings = z.infer<typeof IChingSettings>;

/** What an absent `iching` group means: the traditional way. */
export const DEFAULT_ICHING: IChingSettings = IChingSettings.parse({});
