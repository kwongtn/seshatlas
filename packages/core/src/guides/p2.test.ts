import { describe, expect, test } from 'vitest';
import { p2Findings } from './p2.js';
import { P2_LANGUAGES } from './p2-words.js';

const found = (text: string, locale = 'en') =>
  p2Findings(text, locale).map((f) => `${f.category}:${f.word}`);

describe('the P2 lint, English', () => {
  test('a gloss and a history pass', () => {
    expect(
      found(
        'The 22 major arcana are numbered 0 to 21. The pack goes back to a game published in Nuremberg in 1799; Waite wrote that the dog stands for fidelity.',
      ),
    ).toEqual([]);
  });

  test('second person, predictive modals and value words are found, whole words only', () => {
    expect(found('Your cards')).toEqual(['second-person:your']);
    expect(found('You will see; it should happen')).toEqual([
      'second-person:you',
      'predictive:will',
      'predictive:should',
    ]);
    expect(found("It won't, and it's going to rain")).toEqual([
      "predictive:won't",
      'predictive:going to',
    ]);
    expect(found('A lucky, FAVOURABLE card')).toEqual(['value:lucky', 'value:favourable']);
    expect(found('Willow, youth and shoulder are words')).toEqual([]);
    expect(found('The same word twice: you and You')).toEqual(['second-person:you']);
  });

  test('a link target is not prose', () => {
    expect(found('See [the page](https://example.org/you/will/be-lucky).')).toEqual([]);
  });

  test('a curly apostrophe is read as a straight one', () => {
    expect(found('It won’t')).toEqual(["predictive:won't"]);
  });
});

describe('the P2 lint, Chinese', () => {
  test('second person, predictive and value words', () => {
    expect(found('你的牌', 'zh-CN')).toEqual(['second-person:你']);
    expect(found('您将会遇到好运', 'zh-CN')).toEqual([
      'second-person:您',
      'predictive:将会',
      'value:好运',
    ]);
    expect(found('此牌应该是吉', 'zh-TW')).toEqual(['predictive:应该', 'value:吉']);
    expect(found('這是凶', 'zh-TW')).toEqual(['value:凶']);
    expect(found('明天会下雨', 'zh-CN')).toEqual(['predictive:会']);
  });

  test('neutral compounds that contain 会 or 吉 pass', () => {
    expect(found('三方四正会照，命宫与迁移宫会合。', 'zh-CN')).toEqual([]);
    expect(found('社会、机会与协会；吉林和吉他', 'zh-CN')).toEqual([]);
    expect(found('三方四正會照；社會', 'zh-TW')).toEqual([]);
  });

  test('a language without a list is not linted', () => {
    expect(found('Sie werden Glück haben', 'de')).toEqual([]);
  });
});

describe('the word lists are data', () => {
  test('every rule has words; every exception holds a word of its rule', () => {
    for (const [language, { rules }] of Object.entries(P2_LANGUAGES)) {
      for (const rule of rules) {
        expect(rule.words.length, `${language} ${rule.category}`).toBeGreaterThan(0);
        for (const x of rule.except ?? [])
          expect(
            rule.words.some((w) => x.includes(w)),
            `${language}: "${x}" holds no ${rule.category} word`,
          ).toBe(true);
      }
    }
  });
});
