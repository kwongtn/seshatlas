import { describe, expect, it } from 'vitest';
import { HorizonInput } from '../domain/prediction.js';
import { crossCheckCards, type DrawnCard, normalizeCardName } from './cross-check.js';
import { detectLanguage } from './language.js';
import { predictionDrafts } from './predictions.js';

const draw: DrawnCard[] = [
  {
    card_ref: 'rws-1909/pentacles-08',
    canonical: 'tarot:pentacles:08',
    names: ['Eight of Pentacles', '星币八'],
  },
  {
    card_ref: 'rws-1909/swords-02',
    canonical: 'tarot:swords:02',
    names: ['Two of Swords', '宝剑二'],
  },
  { card_ref: 'rws-1909/major-18', canonical: 'tarot:major:18', names: ['The Moon', '月亮'] },
  { card_ref: 'rws-1909/major-14', canonical: 'tarot:major:14', names: ['Temperance', '节制'] },
  { card_ref: 'rws-1909/cups-01', canonical: 'tarot:cups:01', names: ['Ace of Cups', '圣杯首牌'] },
  { card_ref: 'kwongtn/oracle/tide', canonical: null, names: ['The Tide'] },
];

describe('crossCheckCards (SPEC §10.2 rule 3)', () => {
  it.each([
    'Eight of Pentacles',
    'eight of pentacles',
    '8 of Pentacles',
    'Eight of Pentacles (upright)',
    'Two of Swords reversed',
    'Two of Swords (R)',
    'Two of Swords, Reversed',
    'The Moon',
    'Moon',
    'XVIII The Moon',
    'XVIII – The Moon',
    '  Temperance  ',
    'TEMPERANCE.',
    '星币八',
    '宝剑二（逆位）',
    '逆位宝剑二',
    '星币八 (Eight of Pentacles)',
    '月亮 (The Moon)',
    '[节制]',
    'rws-1909/major-18',
    'major-18',
    'tarot:major:14',
    '1 of Cups',
    'Ace of Cups',
    'Tide',
    'Ｔｈｅ Ｍｏｏｎ',
  ])('%j matches the draw', (ref) => {
    expect(crossCheckCards({ cards_referenced: [ref] }, draw).invented_cards).toEqual([]);
  });

  it.each([
    'The Tower',
    '高塔',
    'Nine of Pentacles',
    '9 of Pentacles',
    'tarot:major:16',
    'Moonlight',
    'Swords',
    'R',
  ])('%j is invented', (ref) => {
    expect(crossCheckCards({ cards_referenced: [ref] }, draw).invented_cards).toEqual([ref]);
  });

  it('checks card_notes too, de-duplicates, keeps trailer order and ignores blanks', () => {
    const r = crossCheckCards(
      {
        cards_referenced: ['The Tower', 'The Moon', '', '   ', 'The Tower', '圣杯三'],
        card_notes: [
          { card: 'Temperance', note: 'ok' },
          { position: 'advice', card: 'The Tower', note: 'not drawn' },
        ],
      },
      draw,
    );
    expect(r.invented_cards).toEqual(['The Tower', '圣杯三']);
    expect(r.warnings).toEqual([
      { code: 'invented_card', reference: 'The Tower', field: 'cards_referenced' },
      { code: 'invented_card', reference: 'The Tower', field: 'cards_referenced' },
      { code: 'invented_card', reference: '圣杯三', field: 'cards_referenced' },
      { code: 'invented_card', reference: 'The Tower', field: 'card_notes' },
    ]);
  });

  it('flags everything against an empty draw and nothing for an empty trailer', () => {
    expect(crossCheckCards({ cards_referenced: ['The Moon'] }, []).invented_cards).toEqual([
      'The Moon',
    ]);
    expect(crossCheckCards({}, draw)).toEqual({ invented_cards: [], warnings: [] });
  });

  it('normalises names', () => {
    expect(normalizeCardName('The Two of Swords (Reversed)')).toBe('two of swords');
    expect(normalizeCardName('宝剑二（逆位）')).toBe('宝剑二');
    expect(normalizeCardName('10 of Cups')).toBe('ten of cups');
  });
});

const anchor = { occurred_at: '2026-10-31T17:48:00+08:00', tz: 'Asia/Kuala_Lumpur' };

describe('predictionDrafts (rule 4)', () => {
  it('parses relative horizons from occurred_at and uses check_in_after_days when given', () => {
    const drafts = predictionDrafts(
      {
        predictions: [
          {
            text: 'Stakeholder pressure eases once something visible ships.',
            horizon: { kind: 'relative', relative: '4-6 weeks' },
            confidence: 0.6,
            check_in_after_days: 35,
          },
          {
            text: 'A decision by the end of the month.',
            horizon: { kind: 'relative', relative: 'by end of month' },
          },
          { text: 'Within a year, a move.', horizon: { relative: 'within a year' } },
          {
            text: 'Next quarter looks calmer.',
            horizon: { kind: 'relative', relative: 'next quarter' },
          },
          {
            text: 'Something vague.',
            horizon: { kind: 'relative', relative: 'when the moon is full' },
          },
          { text: 'No horizon at all.' },
          { text: '   ' },
          { text: '' },
        ],
      },
      anchor,
    );
    expect(drafts).toEqual([
      {
        text: 'Stakeholder pressure eases once something visible ships.',
        horizon: { kind: 'relative', from: '2026-11-28', to: '2026-12-12', relative: '4-6 weeks' },
        confidence: 0.6,
        check_in_at: '2026-12-05T17:48:00+08:00',
      },
      {
        text: 'A decision by the end of the month.',
        horizon: {
          kind: 'relative',
          from: '2026-10-31',
          to: '2026-10-31',
          relative: 'by end of month',
        },
        confidence: null,
        check_in_at: '2026-10-31T17:48:00+08:00',
      },
      {
        text: 'Within a year, a move.',
        horizon: {
          kind: 'relative',
          from: '2026-10-31',
          to: '2027-10-31',
          relative: 'within a year',
        },
        confidence: null,
        check_in_at: '2027-10-31T17:48:00+08:00',
      },
      {
        text: 'Next quarter looks calmer.',
        horizon: {
          kind: 'relative',
          from: '2027-01-01',
          to: '2027-03-31',
          relative: 'next quarter',
        },
        confidence: null,
        check_in_at: '2027-03-31T17:48:00+08:00',
      },
      {
        text: 'Something vague.',
        horizon: { kind: 'open', from: null, to: null, relative: 'when the moon is full' },
        confidence: null,
        check_in_at: '2026-11-21T17:48:00+08:00',
      },
      {
        text: 'No horizon at all.',
        horizon: { kind: 'open', from: null, to: null, relative: null },
        confidence: null,
        check_in_at: '2026-11-21T17:48:00+08:00',
      },
    ]);
    for (const d of drafts) expect(HorizonInput.safeParse(d.horizon).success).toBe(true);
  });

  it('keeps absolute dates the model gave', () => {
    const [d] = predictionDrafts(
      {
        predictions: [
          { text: 'Launch.', horizon: { kind: 'absolute', from: '2027-01-15', to: '2027-01-10' } },
        ],
      },
      anchor,
    );
    expect(d?.horizon).toEqual({
      kind: 'absolute',
      from: '2027-01-10',
      to: '2027-01-15',
      relative: null,
    });
    expect(d?.check_in_at).toBe('2027-01-15T17:48:00+08:00');
  });

  it('is DST-aware in the reading tz', () => {
    const ny = { occurred_at: '2027-02-21T02:30:00-05:00', tz: 'America/New_York' };
    const [d] = predictionDrafts({ predictions: [{ text: 'x', check_in_after_days: 21 }] }, ny);
    expect(d?.check_in_at).toBe('2027-03-14T03:30:00-04:00'); // 02:30 does not exist that day
  });

  it('clips very long text', () => {
    const [d] = predictionDrafts({ predictions: [{ text: '字'.repeat(5000) }] }, anchor);
    expect([...(d?.text ?? '')].length).toBe(2000);
    expect(d?.text.endsWith('…')).toBe(true);
  });

  it('creates nothing without predictions', () => {
    expect(predictionDrafts({}, anchor)).toEqual([]);
  });
});

describe('detectLanguage', () => {
  it.each([
    ['The cards suggest that you take a slower path and look at what is in front of you.', 'en'],
    ['这张牌说明你现在需要慢下来，看看眼前的问题，而不是急着做决定。', 'zh-CN'],
    ['這張牌說明你現在需要慢下來，看看眼前的問題，而不是急著做決定。', 'zh-TW'],
    ['月亮正位，隐藏影响。', 'zh-CN'],
    ['カードはあなたがゆっくり進むべきだと示しています。', 'ja'],
    ['카드는 천천히 가라고 말합니다. 지금은 기다릴 때입니다.', 'ko'],
    [
      'Kad ini menunjukkan bahawa anda perlu berehat dan tidak tergesa-gesa dengan keputusan yang akan dibuat.',
      'ms',
    ],
    [
      '过去：星币八 (Eight of Pentacles)。现在：宝剑二 (Two of Swords)。整体来说是慢慢来。',
      'zh-CN',
    ],
    ['OK', 'und'],
    ['', 'und'],
    ['1234 5678 !!!', 'und'],
    ['Lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod', 'und'],
    [
      '```json\n{ "the": "and of to in is you that it for this with" }\n```\n这是解读的正文，用中文写的。',
      'zh-CN',
    ],
  ])('%j -> %s', (text, lang) => {
    expect(detectLanguage(text)).toBe(lang);
  });
});
