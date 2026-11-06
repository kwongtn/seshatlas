// Ids of the method adapters with code in this build (SPEC §6.6). Kept free of imports so the pack
// loader can read it without pulling in the adapters; registry.ts checks the two lists agree.
export const adapterIds = [
  'tarot',
  'lenormand',
  'oracle',
  'runes',
  'playing-cards',
  'iching',
  'freeform',
] as const;

export type AdapterId = (typeof adapterIds)[number];
