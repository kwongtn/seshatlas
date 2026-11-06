// Fixed bundle text (SPEC §10.1, §10.2, Appendix B). Changing any of it changes bundle bytes: bump
// BUNDLE_RENDERER_VERSION and update the snapshots in fixtures/bundles.
import type { BundleToggles } from '../domain/export.js';

/** Bump on every change to rendered output (Markdown or sidecar). Recorded in the sidecar. */
export const BUNDLE_RENDERER_VERSION = '1.0.0';
export const BUNDLE_SCHEMA_ID = 'seshatlas/bundle/v1';
export const DEFAULT_TOKEN_BUDGET = 8000;
export const MAX_HISTORY = 20;

/** Every toggle with a value (BundleToggles after defaults). */
export type EffectiveToggles = {
  [K in keyof BundleToggles]-?: Exclude<BundleToggles[K], undefined>;
};

/** Toggles a template binds (has a context block for) but gives no default. */
export const DEFAULT_TOGGLES: EffectiveToggles = {
  deck_meanings: true,
  spread_meanings: true,
  orientation_hints: true,
  querent: true,
  entities: true,
  history: 3,
  astro: false,
  charts: false,
};

/** Toggles a template neither binds nor sets: the section stays out. */
export const OFF_TOGGLES: EffectiveToggles = {
  deck_meanings: false,
  spread_meanings: false,
  orientation_hints: false,
  querent: false,
  entities: false,
  history: 0,
  astro: false,
  charts: false,
};

/** Fixed, machine-stable English headings, in section order. */
export const HEADINGS = {
  instructions: '## Instructions',
  question: '## Question',
  draw: '## Draw',
  spread: '## Spread positions',
  meanings: "## Card meanings (user's deck and overlays)",
  facts: '## Method facts',
  querent: '## Querent',
  entities: '## Mentioned entities',
  related: '## Related readings',
  calendar: '## Calendar and sky',
  charts: '## Charts',
  attachments: '## Attachments',
  previous: '## Previous interpretation',
  followup: '## Follow-up question',
  output: '## Output format',
} as const;

/** SPEC §10.1, verbatim. In `## Instructions` for every variant except `history`. */
export const AUTHORITY_CLAUSE = [
  '- The Draw section is the complete and authoritative record of a physical draw made by the user. Do not add, remove, replace, reorder or "draw" cards, and do not propose that a card be drawn.',
  '- Use the card meanings in this bundle as primary. You may add traditional knowledge, but label it as such and never contradict an orientation or position given here.',
  '- If context is insufficient, ask questions instead of guessing; list them under questions_for_querent in the trailer.',
  '- Do not present outcomes as certain. Mark time-bound claims as predictions with a horizon so they can be checked later.',
  '- Do not give medical, legal or financial instructions; flag such topics instead.',
  '- End your answer with the JSON trailer described under Output format.',
].join('\n');

/** The trailer request after the output blocks (Appendix B); the skeleton validates as a Trailer. */
export const TRAILER_REQUEST = [
  'Finish with a fenced JSON block exactly like this, filled in:',
  '',
  '```json',
  '{',
  '  "seshatlas_trailer": 1,',
  '  "summary": "",',
  '  "themes": [],',
  '  "card_notes": [{ "position": "", "card": "", "note": "" }],',
  '  "advice": [],',
  '  "predictions": [{ "text": "", "horizon": { "kind": "relative", "relative": "" }, "confidence": 0.5, "check_in_after_days": 21 }],',
  '  "questions_for_querent": [],',
  '  "cards_referenced": [],',
  '  "flags": []',
  '}',
  '```',
].join('\n');

export const ROLE_TITLES: Readonly<Record<string, string>> = {
  jumper: 'Jumper (fell out while shuffling)',
  clarifier: 'Clarifier',
  significator: 'Significator',
  extra: 'Extra card',
};
