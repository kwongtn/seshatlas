import { describe, expect, it } from 'vitest';
import { insertMention, mentionQuery, stillMentioned } from './mention.js';

describe('mentionQuery', () => {
  it('finds the @query at the caret', () => {
    expect(mentionQuery('Ask @al', 7)).toEqual({ start: 4, query: 'al' });
    expect(mentionQuery('@', 1)).toEqual({ start: 0, query: '' });
    expect(mentionQuery('(@Alex', 6)).toEqual({ start: 1, query: 'Alex' });
  });

  it('works inside Chinese text, which has no spaces', () => {
    expect(mentionQuery('我和@小亚', 5)).toEqual({ start: 2, query: '小亚' });
  });

  it('ignores emails, finished mentions and text after the caret', () => {
    expect(mentionQuery('mail a@b.com', 12)).toBeNull();
    expect(mentionQuery('@Alex Tan said', 14)).toBeNull();
    expect(mentionQuery('@al', 0)).toBeNull();
    expect(mentionQuery('no mention', 10)).toBeNull();
  });
});

describe('insertMention', () => {
  it('replaces the query with @Name and a space, caret after it', () => {
    expect(insertMention('Ask @al about it', 4, 7, 'Alex Tan')).toEqual({
      text: 'Ask @Alex Tan about it',
      caret: 13,
    });
    expect(insertMention('Ask @al', 4, 7, 'Alex Tan')).toEqual({
      text: 'Ask @Alex Tan ',
      caret: 14,
    });
  });
});

describe('stillMentioned', () => {
  it('matches the name or an alias, any case', () => {
    const e = { name: 'Alex Tan', aliases: ['小亚'] };
    expect(stillMentioned(['with @alex tan'], e)).toBe(true);
    expect(stillMentioned(['', '和@小亚'], e)).toBe(true);
    expect(stillMentioned(['Alex Tan without the at'], e)).toBe(false);
  });
});
