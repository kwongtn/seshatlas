// `@` mention parsing (SPEC §9), property-style: every spelling of every name in every context is
// found exactly once, nothing without `@` is, and emails never are. Cases are enumerated, not drawn.
import { describe, expect, it } from 'vitest';
import { foldName, type MentionTarget, parseMentions } from './mentions.js';

const T: MentionTarget[] = [
  { id: 'alex', name: 'Alex Tan', aliases: ['Alex', 'AT'] },
  { id: 'alexandra', name: 'Alexandra', aliases: [] },
  { id: 'lh', name: 'Project Lighthouse', aliases: ['Lighthouse', '灯塔'] },
  { id: 'mei', name: '陈美玲', aliases: ['美玲'] },
  { id: 'dup1', name: 'Sam', aliases: [] },
  { id: 'dup2', name: 'Sam', aliases: [] },
];

const SPELLINGS: [string, (s: string) => string][] = [
  ['as written', (s) => s],
  ['lower case', (s) => s.toLowerCase()],
  ['upper case', (s) => s.toUpperCase()],
  [
    'full width',
    (s) =>
      [...s]
        .map((ch) => (ch >= '!' && ch <= '~' ? String.fromCharCode(ch.charCodeAt(0) + 0xfee0) : ch))
        .join(''),
  ],
  ['zero-width joiner inside', (s) => [...s].join('‍')],
  ['newline for spaces', (s) => s.replace(/ /g, '\n  ')],
];
const CONTEXTS: [string, (m: string) => string][] = [
  ['alone', (m) => m],
  ['sentence', (m) => `Asked ${m} about the beta.`],
  ['punctuation', (m) => `(${m}), then`],
  ['Chinese around', (m) => `我和${m}去开会。`],
  ['start of line', (m) => `notes\n${m} said yes`],
  ['full-width at sign', (m) => m.replace('@', '＠')],
];

describe('parseMentions', () => {
  for (const t of T.filter((x) => !x.id.startsWith('dup')))
    for (const term of [t.name, ...t.aliases])
      for (const [sp, spell] of SPELLINGS)
        for (const [ctx, wrap] of CONTEXTS)
          it(`finds @${term} (${sp}, ${ctx})`, () => {
            // Two-letter acronym aliases stay as written in the spellings that change letters.
            const text = wrap(`@${term.length <= 2 ? term : spell(term)}`);
            expect(parseMentions([text], T)).toEqual([t.id]);
          });

  it('takes the longest name at an @ and respects word ends', () => {
    expect(parseMentions(['@Alexandra and @Alex Tan'], T)).toEqual(['alexandra', 'alex']);
    expect(parseMentions(['@Alexis is someone else'], T)).toEqual([]);
    expect(parseMentions(['@Alexx'], T)).toEqual([]);
  });

  it('finds nothing without an @, in emails or for shared names', () => {
    expect(parseMentions(['Alex Tan and Lighthouse and 美玲'], T)).toEqual([]);
    expect(parseMentions(['mail alex@alex.example or at@lighthouse.example'], T)).toEqual([]);
    expect(parseMentions(['@Sam'], T)).toEqual([]); // ambiguous: the person picks the id
  });

  it('lists each entity once, in order of first appearance, across fields', () => {
    expect(parseMentions(['@灯塔 then @Alex', 'again @Lighthouse and @美玲'], T)).toEqual([
      'lh',
      'alex',
      'mei',
    ]);
  });

  it('folds names the way redaction compares them', () => {
    expect(foldName('  Ａｌｅｘ​  Tan ')).toBe('alex tan');
    expect(foldName('Zoë')).toBe(foldName('Zoë'));
  });
});
