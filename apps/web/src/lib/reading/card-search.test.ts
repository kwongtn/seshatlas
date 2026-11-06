import { describe, expect, it } from 'vitest';
import { rwsDeck } from '../../test/fixtures.js';
import { lenormandDeck, playingDeck, runesDeck } from '../../test/fixtures-m5.js';
import { groupCards, indexDeck, searchDeck } from './card-search.js';

const deck = rwsDeck();
const index = indexDeck(deck.cards);
const first = (q: string) => searchDeck(index, q)[0]?.name;

describe('card search', () => {
  it('matches nothing for an empty query (nothing is offered unasked)', () => {
    expect(searchDeck(index, '')).toEqual([]);
    expect(searchDeck(index, '   ')).toEqual([]);
  });

  it('finds cards by English name, prefix and words in any order of entry', () => {
    expect(first('the moon')).toBe('The Moon');
    expect(first('moon')).toBe('The Moon');
    expect(first('hanged')).toBe('The Hanged Man');
    expect(first('queen sw')).toBe('Queen of Swords');
    expect(first('3 cups')).toBe('Three of Cups');
    expect(first('three of cups')).toBe('Three of Cups');
  });

  it('finds cards by short codes, numbers and roman numerals', () => {
    expect(first('3c')).toBe('Three of Cups');
    expect(first('10p')).toBe('Ten of Pentacles');
    expect(first('qs')).toBe('Queen of Swords');
    expect(first('kw')).toBe('King of Wands');
    expect(first('knc')).toBe('Knight of Cups');
    expect(first('ap')).toBe('Ace of Pentacles');
    expect(first('18')).toBe('The Moon');
    expect(first('xviii')).toBe('The Moon');
    expect(first('0')).toBe('The Fool');
  });

  it('finds cards by Chinese name and by canonical key', () => {
    expect(first('月亮')).toBe('The Moon');
    expect(first('圣杯')).toBeDefined();
    expect(first('tarot:cups:03')).toBe('Three of Cups');
  });

  it('groups by arcana and suit', () => {
    const groups = groupCards(deck.cards, deck.suit_names, {
      major: 'Major Arcana',
      other: 'Other',
    });
    expect(groups.map((g) => [g.label, g.cards.length])).toEqual([
      ['Major Arcana', 22],
      ['Wands', 14],
      ['Cups', 14],
      ['Swords', 14],
      ['Pentacles', 14],
    ]);
  });
});

describe('card search: Lenormand, playing cards and runes', () => {
  const lenormand = indexDeck(lenormandDeck().cards);
  const playing = indexDeck(playingDeck().cards);
  const runes = indexDeck(runesDeck().cards);
  const top = (idx: typeof lenormand, q: string) => searchDeck(idx, q)[0]?.name;

  it('finds a Lenormand card by number, name in either language and playing-card inset', () => {
    expect(top(lenormand, '1')).toBe('Rider');
    expect(top(lenormand, '01')).toBe('Rider');
    expect(top(lenormand, '3')).toBe('Ship');
    expect(top(lenormand, '12')).toBe('Birds');
    expect(top(lenormand, '36')).toBe('Cross');
    expect(top(lenormand, 'rider')).toBe('Rider');
    expect(top(lenormand, '9h')).toBe('Rider');
    expect(top(lenormand, '9♥')).toBe('Rider');
    expect(top(lenormand, 'kh')).toBe('House');
    expect(top(lenormand, '船')).toBe('Ship');
  });

  it('a number is an exact match, not a prefix (1 is the Rider, not the Birds)', () => {
    expect(searchDeck(lenormand, '1')[0]?.name).toBe('Rider');
    expect(searchDeck(lenormand, '12')[0]?.name).toBe('Birds');
  });

  it('finds playing cards by rank and suit, tens, aces and jokers', () => {
    expect(top(playing, '7h')).toBe('Seven of Hearts');
    expect(top(playing, 'qs')).toBe('Queen of Spades');
    expect(top(playing, 'as')).toBe('Ace of Spades');
    expect(top(playing, '10c')).toBe('Ten of Clubs');
    expect(top(playing, 'kd')).toBe('King of Diamonds');
    expect(top(playing, '7♥')).toBe('Seven of Hearts');
    expect(top(playing, 'jr')).toBe('Joker (red)');
    expect(top(playing, 'joker')).toMatch(/^Joker/);
    expect(top(playing, '红心A')).toBe('Ace of Hearts');
  });

  it('finds a rune by name, glyph and letter', () => {
    expect(top(runes, 'fehu')).toBe('Fehu');
    expect(top(runes, 'ᚠ')).toBe('Fehu');
    expect(top(runes, 'f')).toBe('Fehu');
    expect(top(runes, 'othala')).toBe('Othala');
  });

  it('never offers a card for input that is not a card (P1)', () => {
    expect(searchDeck(lenormand, '99')).toEqual([]);
    expect(searchDeck(playing, 'zz')).toEqual([]);
    expect(searchDeck(runes, '???')).toEqual([]);
    expect(searchDeck(lenormand, '   ')).toEqual([]);
  });

  it('groups runes by aett and playing cards by suit with the jokers last', () => {
    const labels = { major: 'M', other: 'Jokers', aett: (k: string) => `aett ${k}` };
    expect(groupCards(runesDeck().cards, {}, labels).map((g) => [g.label, g.cards.length])).toEqual(
      [
        ['aett freyr', 8],
        ['aett hagal', 8],
        ['aett tyr', 8],
        ['Jokers', 1],
      ],
    );
    const suits = groupCards(playingDeck().cards, playingDeck().suit_names, labels);
    expect(suits.map((g) => g.label)).toEqual(['Hearts', 'Diamonds', 'Clubs', 'Spades', 'Jokers']);
  });
});
