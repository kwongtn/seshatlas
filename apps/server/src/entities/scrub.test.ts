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
