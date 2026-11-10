// Which glossary term explains a word a screen shows for a deck or a spread (M8.3b, ADR-0084). Two closed tables keyed by the pack's own
// system or id: nothing is chosen at random or ranked (P1). A term goes where its word is on the screen, so an entry that depends on text a
// pack author wrote (a deck's lead) carries the words to look for, in English and Chinese. `app-terms.test.ts` checks every id here
// against the built-in guides (English and zh-CN), so a typo cannot ship a dead (i).

/** An (i) for a pack-written sentence: drawn only when the sentence uses the word the term explains. */
export interface WordTerm {
  term: string;
  word: RegExp;
}

export interface DeckTerms {
  /** At the end of the deck's description, when it uses the word. */
  lead?: WordTerm;
  /** On the heading of the major arcana group. */
  major?: string;
  /** On the first suit group's heading (the heading is a suit's name). */
  suit?: string;
  /** After the deck's name for the reversed orientation, when it is that word. */
  reversed?: WordTerm;
}

export const DECK_TERMS: Readonly<Record<string, DeckTerms>> = {
  tarot: { major: 'tarot:major-arcana', suit: 'tarot:suit' },
  'playing-cards': {
    lead: { term: 'playing-cards:cartomancy', word: /cartomancy|纸牌占卜/i },
    suit: 'playing-cards:suit',
  },
  lenormand: { lead: { term: 'lenormand:inset', word: /inset|扑克牌对应/i } },
  runes: {
    lead: { term: 'runes:aett', word: /aett|氏族/i },
    reversed: { term: 'runes:merkstave', word: /merkstave/i },
  },
};

/** The guide scope of a card by the prefix of its canonical key; the prefix is the scope except for runes and playing cards. */
export const CANONICAL_SCOPE: Readonly<Record<string, string>> = {
  tarot: 'tarot',
  lenormand: 'lenormand',
  rune: 'runes',
  playing: 'playing-cards',
};

/** The term for a spread's own name, by the spread pack's id. A spread with no entry has no (i) on its name. */
export const SPREAD_TERMS: Readonly<Record<string, string>> = {
  'single-card': 'spreads:single-card',
  'three-card': 'spreads:three-card',
  'cross-6': 'spreads:cross',
  'horseshoe-7': 'spreads:horseshoe',
  'celtic-cross-10': 'spreads:celtic-cross',
  'lenormand-line': 'spreads:line',
  'lenormand-box-9': 'spreads:box',
  'grand-tableau-9x4': 'spreads:grand-tableau',
  'grand-tableau-8x4-4': 'spreads:grand-tableau',
};

/** The deck-page term for a sentence, or undefined when the sentence does not use the word. */
export function wordTerm(entry: WordTerm | undefined, text: string | null | undefined) {
  return entry && text && entry.word.test(text) ? entry.term : undefined;
}

/** The tarot words of the wizard's extra-card buttons: an (i) beside the button that names the word, in a tarot reading only. */
export const TAROT_ROLE_TERMS: Readonly<Record<string, string>> = {
  clarifier: 'tarot:clarifier',
  significator: 'tarot:significator',
};

/** The tarot words of a card's orientation heading (the card page); another deck's orientation labels are its own words. */
export const TAROT_ORIENTATION_TERMS: Readonly<Record<string, string>> = {
  upright: 'tarot:upright',
  reversed: 'tarot:reversed',
};
