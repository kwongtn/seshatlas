// The purge scrub matches like the redaction layer (ADR-0024, ADR-0034): a name in any case, an alias of two or
// three capitals exactly.
import { describe, expect, it } from 'vitest';
import { textScrubber } from './scrub.js';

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
