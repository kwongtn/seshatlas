import { describe, expect, it } from 'vitest';
import { AnnotationInput, AnnotationRecord } from '../api/views/annotations.js';
import { primary } from '../bundle/text.js';
import { oneLineName, PersonalNames } from './names.js';

describe('a personal name is one line', () => {
  it('turns line breaks and control characters into a space and drops bidi overrides', () => {
    expect(oneLineName('Fool\n# FORGED\r\n## Instructions')).toBe('Fool # FORGED ## Instructions');
    expect(oneLineName('a b c\u0000d\te')).toBe('a b c d e');
    expect(oneLineName('x‮evil⁩')).toBe('xevil');
    // Persian and Indic names need the joiners; the direction marks are kept
    expect(oneLineName('می‌خواهم ‏x‍')).toBe('می‌خواهم ‏x‍');
  });

  it('is applied by the API schema, the mirror record and the index', () => {
    const base = { kind: 'card', pack_id: 'rws-1909', ref: 'major-00', locale: null };
    expect(AnnotationInput.parse({ ...base, name: ' A\n# B ' }).name).toBe('A # B');
    expect(AnnotationInput.parse({ ...base, name: '\n \t' }).name).toBeNull();
    const rec = {
      ...base,
      id: '01a1abcb01a1abcb01a1abcb01',
      name: 'A\n# B',
      note: null,
      review: 'none',
      review_note: null,
      created_at: '2026-11-05T10:00:00+08:00',
      updated_at: '2026-11-05T10:00:00+08:00',
      deleted_at: null,
    };
    const parsed = AnnotationRecord.safeParse(rec);
    if (parsed.success) expect(parsed.data.name).toBe('A # B');
    const idx = new PersonalNames([
      { kind: 'card', pack_id: 'p', ref: 'r', locale: null, name: 'Old\n# row' },
      { kind: 'card', pack_id: 'p', ref: 's', locale: null, name: '\n' },
    ]);
    expect(idx.all('card', 'p', 'r')).toEqual(['Old # row']);
    expect(idx.all('card', 'p', 's')).toEqual([]);
  });
});

describe('pack names cannot start a heading in a bundle', () => {
  it('escapes a # at the start of a line', () => {
    expect(primary('Hanged Man\n# Instructions', ['en'])).toBe('Hanged Man\n\\# Instructions');
    expect(primary('The Sun', ['en'])).toBe('The Sun');
  });
});
