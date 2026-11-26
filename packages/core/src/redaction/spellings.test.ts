// MM.3c.1 (SPEC 10.5, rounds R-3c E6a to E6c): the spellings typed for numerology and gematria are name terms beside
// `name` and `aliases`, and a Hebrew term is a substring match that ignores the points of the text.
import { describe, expect, it } from 'vitest';
import { nameReplacer, termBody } from './names.js';
import { createRedactor } from './redactor.js';
import type { RedactableEntity } from './types.js';

const rowan: RedactableEntity = {
  id: '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b',
  type: 'person',
  name: 'Rowan Pike',
  relationship: 'colleague',
  pseudonym: 'Person A',
  // a spelling that is not the display name, as typed for numerology and gematria
  spellings: { latin: 'Rohan Quillfeather', hebrew: 'רואן פייק' },
};

describe('a spelling is a name term', () => {
  const note = 'Asked about Rohan Quillfeather and, in Hebrew, רואן פייק; also Rowan Pike.';

  it('is replaced by the pseudonym under pseudonymize, beside the name', () => {
    const R = createRedactor('pseudonymize', [rowan]);
    expect(R.text(note)).toBe('Asked about Person A and, in Hebrew, Person A; also Person A.');
  });

  it('is replaced by the role word under strip', () => {
    const R = createRedactor('strip', [rowan]);
    expect(R.text(note)).toBe(
      'Asked about [a colleague] and, in Hebrew, [a colleague]; also [a colleague].',
    );
  });

  it('is left alone under none, which redacts nothing', () => {
    expect(createRedactor('none', [rowan]).text(note)).toBe(note);
  });

  it('matches in any case and across spaces, like a name', () => {
    const R = createRedactor('pseudonymize', [rowan]);
    expect(R.text('ROHAN   quillfeather wrote')).toBe('Person A wrote');
  });

  it('is replaced with only a Latin spelling, or only a Hebrew one, or none', () => {
    const latin = createRedactor('pseudonymize', [{ ...rowan, spellings: { latin: 'Rohan Q' } }]);
    expect(latin.text('Rohan Q and רואן פייק')).toBe('Person A and רואן פייק');
    const hebrew = createRedactor('pseudonymize', [
      { ...rowan, spellings: { hebrew: 'רואן פייק' } },
    ]);
    expect(hebrew.text('Rohan Quillfeather and רואן פייק')).toBe('Rohan Quillfeather and Person A');
    for (const spellings of [null, undefined, {}])
      expect(createRedactor('pseudonymize', [{ ...rowan, spellings }]).text(note)).toBe(
        'Asked about Rohan Quillfeather and, in Hebrew, רואן פייק; also Person A.',
      );
  });

  it('a spelling of two or three capitals is matched in exact case, like an alias, and a name is not', () => {
    const at: RedactableEntity = { ...rowan, spellings: { latin: 'AT' } };
    const R = createRedactor('pseudonymize', [at]);
    expect(R.text('AT said it at noon')).toBe('Person A said it at noon');
    // the same two letters as the primary name stay case-insensitive (a name is never case-sensitive)
    const named = createRedactor('pseudonymize', [{ ...rowan, name: 'AT', spellings: null }]);
    expect(named.text('AT said it at noon')).toBe('Person A said it Person A noon');
  });

  it('a spelling is replaced longest first, so a longer spelling is not cut by a shorter name', () => {
    const e: RedactableEntity = {
      ...rowan,
      name: 'Rohan',
      spellings: { latin: 'Rohan Quillfeather' },
    };
    expect(createRedactor('pseudonymize', [e]).text('Rohan Quillfeather arrived')).toBe(
      'Person A arrived',
    );
  });

  it('its pseudonym is kept as itself, so redacting twice equals once', () => {
    const R = createRedactor('pseudonymize', [rowan]);
    const once = R.text(note);
    expect(R.text(once)).toBe(once);
  });
});

describe('a Hebrew term (SPEC 10.5, E6a): a substring, with the points of the text ignored', () => {
  const shalom = (name: string): RedactableEntity => ({
    id: 'h',
    type: 'person',
    name,
    pseudonym: 'Person H',
  });
  const pointed = 'שָׁלוֹם';
  const plain = 'שלום';

  it('matches a word that carries a prefix letter, which the whole-word rule would miss', () => {
    const R = createRedactor('pseudonymize', [shalom(plain)]);
    expect(R.text('אמרתי לשלום ולשלום')).toBe('אמרתי לPerson H ולPerson H');
    expect(R.text(`ו${plain}`)).toBe('וPerson H');
  });

  it('matches the pointed form of the text with the unpointed term, and the whole pointed run is replaced', () => {
    const R = createRedactor('pseudonymize', [shalom(plain)]);
    expect(R.text(`קראתי ל${pointed} אתמול`)).toBe('קראתי לPerson H אתמול');
    // points after every letter, several to a letter
    expect(R.text('שָׁלְוֹם')).toBe('Person H');
  });

  it('matches an unpointed text with a term stored with points (an existing Hebrew name)', () => {
    const R = createRedactor('pseudonymize', [shalom(pointed)]);
    expect(R.text(`אמרתי ${plain}`)).toBe('אמרתי Person H');
    expect(R.text(`אמרתי ${pointed}`)).toBe('אמרתי Person H');
  });

  it('applies to a Hebrew name, an alias and a spelling alike', () => {
    const e: RedactableEntity = {
      id: 'h',
      type: 'person',
      name: 'דוד כהן',
      aliases: ['דודי'],
      spellings: { hebrew: 'דָּוִד כֹּהֵן לֵוִי' },
      pseudonym: 'Person H',
    };
    const R = createRedactor('pseudonymize', [e]);
    expect(R.text('לדוד כהן ולדודי ולדוד כהן לוי')).toBe('לPerson H ולPerson H ולPerson H');
  });

  it('matches words separated by any run of spaces, like a Latin name', () => {
    const R = createRedactor('pseudonymize', [shalom('דוד כהן')]);
    expect(R.text('דוד   כהן')).toBe('Person H');
  });

  it('leaves Hebrew text that does not hold the term, and a Latin name beside Hebrew text, as they are', () => {
    const R = createRedactor('pseudonymize', [shalom(plain), { ...rowan, spellings: null }]);
    expect(R.text('עולם טוב. Rowan Pike כותב')).toBe('עולם טוב. Person A כותב');
  });

  it('ignores a Hebrew term of one letter, counting the letters and not the points', () => {
    const one = nameReplacer([{ text: 'אָ', replacement: 'X' }]);
    expect(one('אבא אב')).toBe('אבא אב');
    const two = nameReplacer([{ text: 'אב', replacement: 'X' }]);
    expect(two('אבא אב')).toBe('Xא X');
  });

  it('a mention of a Hebrew name is still `@` and the term', () => {
    const scrub = nameReplacer([{ text: plain, replacement: 'Person H' }], { mentions: true });
    expect(scrub(`שלח @${pointed} את זה`)).toBe('שלח @Person H את זה');
    expect(scrub(`שלח ${plain} את זה`)).toBe(`שלח ${plain} את זה`);
  });

  it('keeps the Latin and CJK rules as they were', () => {
    const R = createRedactor('pseudonymize', [
      { id: 'l', type: 'person', name: 'Alex', pseudonym: 'Person L' },
      { id: 'c', type: 'person', name: '陈大明', pseudonym: '甲' },
    ]);
    expect(R.text('Alexander, Alex; 我和陈大明去')).toBe('Alexander, Person L; 我和甲去');
  });
});

describe('termBody for a Hebrew term (the pre-check of the unlinked-names filter)', () => {
  it('finds the term in a pointed text, which is what a match of the real pattern needs', () => {
    const body = termBody('שלום');
    expect(body).not.toBeNull();
    const re = new RegExp(body as string, 'iu');
    expect(re.test('שלום')).toBe(true);
    expect(re.test('שָׁלוֹם')).toBe(true);
    expect(re.test('לשלום')).toBe(true);
    expect(re.test('שלם')).toBe(false);
  });

  it('removes the points of the term first and ignores a one-letter term', () => {
    expect(termBody('שָׁלוֹם')).toBe(termBody('שלום'));
    expect(termBody('אָ')).toBeNull();
  });
});
