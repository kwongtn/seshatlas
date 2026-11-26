// The purge scrub matches like the redaction layer (ADR-0024, ADR-0034): a name in any case, an alias of two or
// three capitals exactly.
import { describe, expect, it } from 'vitest';
import { scrubCast, scrubClient, scrubReadingFields, textScrubber } from './scrub.js';

const plain = { mentions: false, plain_names: true };

describe('textScrubber case rules', () => {
  it('finds a name recorded in capitals however it is written, and keeps a short capital alias exact', () => {
    const s = textScrubber(
      { name: 'JOHN SMITH', aliases: ['JS', 'JOHNNY'], pseudonym: 'Person J' },
      [],
      'gone',
      plain,
    );
    expect(s.text('John Smith, john  smith and JOHN SMITH; Johnny, JS, js')).toBe(
      'gone, gone and gone; gone, gone, js',
    );
  });

  it('keeps the @ mention behaviour: any case after an @', () => {
    const s = textScrubber({ name: 'Ann', aliases: ['AT'], pseudonym: 'Person A' }, [], 'gone', {
      mentions: true,
      plain_names: false,
    });
    expect(s.text('@at and @AT and at')).toBe('@gone and @gone and at');
  });
});

describe('textScrubber spellings (MM.3c.1)', () => {
  const target = {
    name: 'Rowan Pike',
    aliases: [],
    spellings: ['Rohan Quillfeather', 'AT', 'רואן פייק'],
    pseudonym: 'Person R',
  };

  it('scrubs a typed spelling like an alias: any case, a short capital one exactly, Hebrew as a substring with points ignored', () => {
    const s = textScrubber(target, [], 'gone', plain);
    expect(s.text('ROHAN quillfeather, AT and at; לרואן פייק, רָאוּן פייק')).toBe(
      'gone, gone and at; לgone, רָאוּן פייק',
    );
    // a pointed pasted form of the same letters is matched, whatever the marks
    expect(s.text('רוּאָן פַּיְיק')).toBe('gone');
    expect(s.text('רוּאן פייק')).toBe('gone');
  });

  it('scrubs @ mentions of a spelling, and leaves a spelling another entry also holds alone', () => {
    const mention = textScrubber(target, [], 'gone', { mentions: true, plain_names: false });
    expect(mention.text('@Rohan Quillfeather said hi; Rohan Quillfeather stays')).toBe(
      '@gone said hi; Rohan Quillfeather stays',
    );
    const shared = textScrubber(target, ['rohan quillfeather'], 'gone', plain);
    expect(shared.skipped).toBe(1);
    expect(shared.text('Rohan Quillfeather and Rowan Pike')).toBe('Rohan Quillfeather and gone');
  });

  it('is unchanged when the target has none', () => {
    const s = textScrubber(
      { name: target.name, aliases: [], pseudonym: target.pseudonym },
      [],
      'gone',
      plain,
    );
    expect(s.text('Rohan Quillfeather and Rowan Pike')).toBe('Rohan Quillfeather and gone');
  });
});

describe('the field walkers the purge and the transfer export share', () => {
  const up = (s: string) => s.replaceAll('x', 'X');

  it('rewrite the prose of a reading and leave its data and its nulls alone', () => {
    const r = {
      question: 'x?',
      context_notes: 'xx',
      question_category: null,
      cast: { note: 'x', lines: [1, 2] },
      session: {
        duration_min: 50,
        mode: 'online' as const,
        fee: 5,
        currency: 'MYR' as const,
        booking_ref: 'x1',
        client_visible_summary: null,
      },
      mentions: ['kept'],
    };
    expect(scrubReadingFields(up, r)).toEqual({
      ...r,
      question: 'X?',
      context_notes: 'XX',
      cast: { note: 'X', lines: [1, 2] },
      session: { ...r.session, booking_ref: 'X1' },
    });
    expect(scrubReadingFields(up, { ...r, cast: null, session: null })).toMatchObject({
      cast: null,
      session: null,
    });
    expect(scrubCast(up, { lines: [1] })).toEqual({ lines: [1] });
  });

  it('rewrite a client’s notes and source, never the contact', () => {
    const client = {
      contact: 'enc:v1:xxx',
      preferred_language: 'x',
      intake_notes: 'x',
      referral_source: null,
      purge_after_months: 3,
    };
    expect(scrubClient(up, client)).toEqual({ ...client, intake_notes: 'X' });
  });
});
