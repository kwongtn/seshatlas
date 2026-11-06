import { describe, expect, it } from 'vitest';
import { type HorizonAnchor, parseRelativeHorizon } from './parse.js';

const KL = 'Asia/Kuala_Lumpur'; // +08:00, no DST
const NY = 'America/New_York';
const LONDON = 'Europe/London';

/** Wednesday 2026-11-04 10:00 in Kuala Lumpur. */
const A: HorizonAnchor = { occurred_at: '2026-11-04T10:00:00+08:00', tz: KL };
const at = (date: string, tz = KL): HorizonAnchor => ({
  occurred_at: `${date}T12:00:00+08:00`,
  tz,
});

type Row = [phrase: string, from: string, to: string];
const expectSpan = (phrase: string, from: string, to: string, anchor = A) =>
  expect(parseRelativeHorizon(phrase, anchor)).toEqual({ from, to });

describe('SPEC phrases (§5.11, §10.2)', () => {
  it.each<Row>([
    ['2-3 weeks', '2026-11-18', '2026-11-25'],
    ['by end of month', '2026-11-04', '2026-11-30'],
    ['within a year', '2026-11-04', '2027-11-04'],
    ['next quarter', '2027-01-01', '2027-03-31'],
  ])('%s -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to));
});

describe('form 1: ranges', () => {
  it.each<Row>([
    ['2-3 weeks', '2026-11-18', '2026-11-25'],
    ['2–3 weeks', '2026-11-18', '2026-11-25'],
    ['2 - 3 wks', '2026-11-18', '2026-11-25'],
    ['2-3wks', '2026-11-18', '2026-11-25'],
    ['2 to 3 weeks', '2026-11-18', '2026-11-25'],
    ['2 or 3 months', '2027-01-04', '2027-02-04'],
    ['2~3 weeks', '2026-11-18', '2026-11-25'],
    ['between 2 and 3 weeks', '2026-11-18', '2026-11-25'],
    ['between two and four days', '2026-11-06', '2026-11-08'],
    ['two to three weeks', '2026-11-18', '2026-11-25'],
    ['two-three weeks', '2026-11-18', '2026-11-25'],
    ['one or two years', '2027-11-04', '2028-11-04'],
    ['1-2 years', '2027-11-04', '2028-11-04'],
    ['2-2 weeks', '2026-11-18', '2026-11-18'],
    ['3-6 months', '2027-02-04', '2027-05-04'],
    ['1-2 quarters', '2027-02-04', '2027-05-04'],
    ['10-14 days', '2026-11-14', '2026-11-18'],
    ['in 2-3 weeks', '2026-11-18', '2026-11-25'],
    ['about 2-3 weeks', '2026-11-18', '2026-11-25'],
    ['in about 2 to 3 months', '2027-01-04', '2027-02-04'],
    ['2-3 weeks from now', '2026-11-18', '2026-11-25'],
    ['eleven to twelve months', '2027-10-04', '2027-11-04'],
  ])('%s -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to));
});

describe('form 2: within', () => {
  it.each<Row>([
    ['within 6 weeks', '2026-11-04', '2026-12-16'],
    ['within a week', '2026-11-04', '2026-11-11'],
    ['within 2 to 3 weeks', '2026-11-04', '2026-11-25'],
    ['within the next 2 months', '2026-11-04', '2027-01-04'],
    ['within the next month', '2026-11-04', '2026-12-04'],
    ['in the next week', '2026-11-04', '2026-11-11'],
    ['in the next 3 days', '2026-11-04', '2026-11-07'],
    ['over the next year', '2026-11-04', '2027-11-04'],
    ['over the next six months', '2026-11-04', '2027-05-04'],
    ['the next 2 weeks', '2026-11-04', '2026-11-18'],
    ['next 10 days', '2026-11-04', '2026-11-14'],
    ['next two weeks', '2026-11-04', '2026-11-18'],
    ['next 1 month', '2026-11-04', '2026-12-04'],
    ['next 2 quarters', '2026-11-04', '2027-05-04'],
    ['6 weeks', '2026-11-04', '2026-12-16'],
    ['a month', '2026-11-04', '2026-12-04'],
    ['one month', '2026-11-04', '2026-12-04'],
    ['a fortnight', '2026-11-04', '2026-11-18'],
    ['2 fortnights', '2026-11-04', '2026-12-02'],
    ['a couple of weeks', '2026-11-04', '2026-11-18'],
    ['couple of days', '2026-11-04', '2026-11-06'],
    ['a couple weeks', '2026-11-04', '2026-11-18'],
    ['within half a year', '2026-11-04', '2027-05-04'],
    ['half a month', '2026-11-04', '2026-11-19'],
    ['within half a month', '2026-11-04', '2026-11-19'],
    ['3mo', '2026-11-04', '2027-02-04'],
    ['2 mos', '2026-11-04', '2027-01-04'],
    ['1y', '2026-11-04', '2027-11-04'],
    ['2 yrs', '2026-11-04', '2028-11-04'],
    ['1 yr', '2026-11-04', '2027-11-04'],
    ['10d', '2026-11-04', '2026-11-14'],
    ['3 w', '2026-11-04', '2026-11-25'],
    ['1 wk', '2026-11-04', '2026-11-11'],
    ['a quarter', '2026-11-04', '2027-02-04'],
    ['within a few weeks', '2026-11-04', '2026-12-02'],
    ['within the next few weeks', '2026-11-04', '2026-12-02'],
    ['next few days', '2026-11-04', '2026-11-08'],
    ['the next couple of months', '2026-11-04', '2027-01-04'],
    ['within 3 weeks from now', '2026-11-04', '2026-11-25'],
    ['within 999 days', '2026-11-04', '2029-07-30'],
  ])('%s -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to));
});

describe('form 3: points', () => {
  it.each<Row>([
    ['in 3 weeks', '2026-11-25', '2026-11-25'],
    ['in a week', '2026-11-11', '2026-11-11'],
    ['in about 3 weeks', '2026-11-25', '2026-11-25'],
    ['in around 2 months', '2027-01-04', '2027-01-04'],
    ['in roughly a month', '2026-12-04', '2026-12-04'],
    ['in approximately 10 days', '2026-11-14', '2026-11-14'],
    ['about 10 days', '2026-11-14', '2026-11-14'],
    ['around two weeks', '2026-11-18', '2026-11-18'],
    ['roughly a month', '2026-12-04', '2026-12-04'],
    ['approximately 6 months', '2027-05-04', '2027-05-04'],
    ['~3 weeks', '2026-11-25', '2026-11-25'],
    ['~ 3 weeks', '2026-11-25', '2026-11-25'],
    ['in ~3 weeks', '2026-11-25', '2026-11-25'],
    ['after 2 weeks', '2026-11-18', '2026-11-18'],
    ['after a week', '2026-11-11', '2026-11-11'],
    ['3 weeks from now', '2026-11-25', '2026-11-25'],
    ['a year from now', '2027-11-04', '2027-11-04'],
    ['about a month from now', '2026-12-04', '2026-12-04'],
    ['in a quarter', '2027-02-04', '2027-02-04'],
    ['in 2 quarters', '2027-05-04', '2027-05-04'],
    ['in half a year', '2027-05-04', '2027-05-04'],
    ['in a fortnight', '2026-11-18', '2026-11-18'],
    ['in twelve months', '2027-11-04', '2027-11-04'],
  ])('%s -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to));
});

describe('form 4: calendar periods (D = Wednesday 2026-11-04)', () => {
  it.each<Row>([
    ['end of week', '2026-11-04', '2026-11-08'],
    ['end of the week', '2026-11-04', '2026-11-08'],
    ['by end of week', '2026-11-04', '2026-11-08'],
    ['by the end of the week', '2026-11-04', '2026-11-08'],
    ['by the end of this week', '2026-11-04', '2026-11-08'],
    ['by week end', '2026-11-04', '2026-11-08'],
    ['this week', '2026-11-04', '2026-11-08'],
    ['end of month', '2026-11-04', '2026-11-30'],
    ['by the end of the month', '2026-11-04', '2026-11-30'],
    ['by end of this month', '2026-11-04', '2026-11-30'],
    ['by month end', '2026-11-04', '2026-11-30'],
    ['by month-end', '2026-11-04', '2026-11-30'],
    ['month-end', '2026-11-04', '2026-11-30'],
    ['month end', '2026-11-04', '2026-11-30'],
    ['this month', '2026-11-04', '2026-11-30'],
    ['end of quarter', '2026-11-04', '2026-12-31'],
    ['by quarter end', '2026-11-04', '2026-12-31'],
    ['quarter-end', '2026-11-04', '2026-12-31'],
    ['this quarter', '2026-11-04', '2026-12-31'],
    ['end of the year', '2026-11-04', '2026-12-31'],
    ['by year end', '2026-11-04', '2026-12-31'],
    ['year-end', '2026-11-04', '2026-12-31'],
    ['by year-end', '2026-11-04', '2026-12-31'],
    ['this year', '2026-11-04', '2026-12-31'],
    ['next week', '2026-11-09', '2026-11-15'],
    ['next month', '2026-12-01', '2026-12-31'],
    ['next quarter', '2027-01-01', '2027-03-31'],
    ['next year', '2027-01-01', '2027-12-31'],
    ['by end of next week', '2026-11-04', '2026-11-15'],
    ['by the end of next month', '2026-11-04', '2026-12-31'],
    ['end of next quarter', '2026-11-04', '2027-03-31'],
    ['by the end of next year', '2026-11-04', '2027-12-31'],
  ])('%s -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to));
});

describe('form 4: months and quarters (D = 2026-11-04)', () => {
  it.each<Row>([
    ['by March', '2026-11-04', '2027-03-31'],
    ['by end of March', '2026-11-04', '2027-03-31'],
    ['by the end of march', '2026-11-04', '2027-03-31'],
    ['end of March', '2026-11-04', '2027-03-31'],
    ['by mar', '2026-11-04', '2027-03-31'],
    ['by November', '2026-11-04', '2026-11-30'], // the current month is its next occurrence
    ['by December', '2026-11-04', '2026-12-31'],
    ['by October', '2026-11-04', '2027-10-31'], // passed this year: next year
    ['by end of september', '2026-11-04', '2027-09-30'],
    ['by the end of Sept 2027', '2026-11-04', '2027-09-30'],
    ['by aug', '2026-11-04', '2027-08-31'],
    ['by November 2026', '2026-11-04', '2026-11-30'],
    ['by March 2028', '2026-11-04', '2028-03-31'],
    ['in March', '2027-03-01', '2027-03-31'],
    ['in dec', '2026-12-01', '2026-12-31'],
    ['in November', '2026-11-04', '2026-11-30'], // from = max(D, first day)
    ['in November 2026', '2026-11-04', '2026-11-30'],
    ['in October', '2027-10-01', '2027-10-31'],
    ['in May 2027', '2027-05-01', '2027-05-31'],
    ['in january 2028', '2028-01-01', '2028-01-31'],
    ['march', '2027-03-01', '2027-03-31'],
    ['February 2028', '2028-02-01', '2028-02-29'],
    ['by Q2', '2026-11-04', '2027-06-30'],
    ['by end of Q3 2027', '2026-11-04', '2027-09-30'],
    ['by q4', '2026-11-04', '2026-12-31'],
    ['by Q1 2028', '2026-11-04', '2028-03-31'],
    ['Q3', '2027-07-01', '2027-09-30'],
    ['q4', '2026-11-04', '2026-12-31'],
    ['Q4 2026', '2026-11-04', '2026-12-31'],
    ['in Q3 2027', '2027-07-01', '2027-09-30'],
    ['in Q1', '2027-01-01', '2027-03-31'],
  ])('%s -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to));

  it.each([
    'by October 2026',
    'in October 2026',
    'by March 2026',
    'October 2026',
    'by end of Q3 2026',
    'Q3 2026',
    'in Q1 2026',
    'by march 0001',
  ])('%s names a month or quarter already past -> null', (phrase) => {
    expect(parseRelativeHorizon(phrase, A)).toBeNull();
  });
});

describe('form 5: fuzzy counts (2..4)', () => {
  it.each<Row>([
    ['a few weeks', '2026-11-18', '2026-12-02'],
    ['few weeks', '2026-11-18', '2026-12-02'],
    ['several days', '2026-11-06', '2026-11-08'],
    ['few months', '2027-01-04', '2027-03-04'],
    ['in a few days', '2026-11-06', '2026-11-08'],
    ['a few years', '2028-11-04', '2030-11-04'],
    ['几天', '2026-11-06', '2026-11-08'],
    ['几周', '2026-11-18', '2026-12-02'],
    ['幾週', '2026-11-18', '2026-12-02'],
    ['几个月', '2027-01-04', '2027-03-04'],
    ['幾個月', '2027-01-04', '2027-03-04'],
    ['几年', '2028-11-04', '2030-11-04'],
    ['几周内', '2026-11-04', '2026-12-02'],
    ['几个月后', '2027-01-04', '2027-03-04'],
  ])('%s -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to));
});

describe('form 6: Chinese (Simplified and Traditional)', () => {
  it.each<Row>([
    // ranges
    ['两三周', '2026-11-18', '2026-11-25'],
    ['兩三週', '2026-11-18', '2026-11-25'],
    ['三四个月', '2027-02-04', '2027-03-04'],
    ['三四個月', '2027-02-04', '2027-03-04'],
    ['一两天', '2026-11-05', '2026-11-06'],
    ['一兩天', '2026-11-05', '2026-11-06'],
    ['两三个星期', '2026-11-18', '2026-11-25'],
    ['2到3周', '2026-11-18', '2026-11-25'],
    ['2-3周', '2026-11-18', '2026-11-25'],
    ['2 - 3 週', '2026-11-18', '2026-11-25'],
    ['两到三周', '2026-11-18', '2026-11-25'],
    ['兩到三週', '2026-11-18', '2026-11-25'],
    ['二至三个月', '2027-01-04', '2027-02-04'],
    ['二至三個月', '2027-01-04', '2027-02-04'],
    ['两三个月内', '2026-11-04', '2027-02-04'],
    ['两三月内', '2026-11-04', '2027-02-04'],
    ['两三周后', '2026-11-18', '2026-11-25'],
    // within
    ['两周', '2026-11-04', '2026-11-18'],
    ['三周', '2026-11-04', '2026-11-25'],
    ['两个星期', '2026-11-04', '2026-11-18'],
    ['两周内', '2026-11-04', '2026-11-18'],
    ['兩週內', '2026-11-04', '2026-11-18'],
    ['在两周内', '2026-11-04', '2026-11-18'],
    ['三星期内', '2026-11-04', '2026-11-25'],
    ['三个月内', '2026-11-04', '2027-02-04'],
    ['三個月內', '2026-11-04', '2027-02-04'],
    ['三月内', '2026-11-04', '2027-02-04'],
    ['三天之内', '2026-11-04', '2026-11-07'],
    ['三天之內', '2026-11-04', '2026-11-07'],
    ['三日内', '2026-11-04', '2026-11-07'],
    ['十天内', '2026-11-04', '2026-11-14'],
    ['二十一天内', '2026-11-04', '2026-11-25'],
    ['九十九天', '2026-11-04', '2027-02-11'],
    ['一年内', '2026-11-04', '2027-11-04'],
    ['一年之内', '2026-11-04', '2027-11-04'],
    ['一年以內', '2026-11-04', '2027-11-04'],
    ['半年内', '2026-11-04', '2027-05-04'],
    ['半年', '2026-11-04', '2027-05-04'],
    ['半个月', '2026-11-04', '2026-11-19'],
    ['半個月內', '2026-11-04', '2026-11-19'],
    ['半月内', '2026-11-04', '2026-11-19'],
    ['一个季度内', '2026-11-04', '2027-02-04'],
    ['两年', '2026-11-04', '2028-11-04'],
    ['10天内', '2026-11-04', '2026-11-14'],
    ['大概两周内', '2026-11-04', '2026-11-18'],
    // points
    ['两周后', '2026-11-18', '2026-11-18'],
    ['兩週後', '2026-11-18', '2026-11-18'],
    ['两个礼拜后', '2026-11-18', '2026-11-18'],
    ['兩個禮拜以後', '2026-11-18', '2026-11-18'],
    ['三个月后', '2027-02-04', '2027-02-04'],
    ['三个月以后', '2027-02-04', '2027-02-04'],
    ['三個月之後', '2027-02-04', '2027-02-04'],
    ['三月后', '2027-02-04', '2027-02-04'],
    ['三日后', '2026-11-07', '2026-11-07'],
    ['十二个月后', '2027-11-04', '2027-11-04'],
    ['两个季度后', '2027-05-04', '2027-05-04'],
    ['半年后', '2027-05-04', '2027-05-04'],
    ['约两周', '2026-11-18', '2026-11-18'],
    ['約兩週', '2026-11-18', '2026-11-18'],
    ['大约两周', '2026-11-18', '2026-11-18'],
    ['大約 3 週', '2026-11-25', '2026-11-25'],
    ['大概一个月', '2026-12-04', '2026-12-04'],
    ['差不多一个月', '2026-12-04', '2026-12-04'],
    ['两周左右', '2026-11-18', '2026-11-18'],
    ['一个月左右', '2026-12-04', '2026-12-04'],
    ['大约三个月后', '2027-02-04', '2027-02-04'],
    ['在三个月后', '2027-02-04', '2027-02-04'],
    // periods
    ['月底', '2026-11-04', '2026-11-30'],
    ['本月底', '2026-11-04', '2026-11-30'],
    ['这个月底', '2026-11-04', '2026-11-30'],
    ['這個月底', '2026-11-04', '2026-11-30'],
    ['月末', '2026-11-04', '2026-11-30'],
    ['本月内', '2026-11-04', '2026-11-30'],
    ['本月內', '2026-11-04', '2026-11-30'],
    ['这个月', '2026-11-04', '2026-11-30'],
    ['這個月', '2026-11-04', '2026-11-30'],
    ['月底前', '2026-11-04', '2026-11-30'],
    ['本月底之前', '2026-11-04', '2026-11-30'],
    ['在月底', '2026-11-04', '2026-11-30'],
    ['年底', '2026-11-04', '2026-12-31'],
    ['年末', '2026-11-04', '2026-12-31'],
    ['今年年底', '2026-11-04', '2026-12-31'],
    ['今年内', '2026-11-04', '2026-12-31'],
    ['今年內', '2026-11-04', '2026-12-31'],
    ['今年', '2026-11-04', '2026-12-31'],
    ['年底前', '2026-11-04', '2026-12-31'],
    ['本周', '2026-11-04', '2026-11-08'],
    ['本週', '2026-11-04', '2026-11-08'],
    ['这周', '2026-11-04', '2026-11-08'],
    ['這週', '2026-11-04', '2026-11-08'],
    ['这个星期', '2026-11-04', '2026-11-08'],
    ['這個星期', '2026-11-04', '2026-11-08'],
    ['周末前', '2026-11-04', '2026-11-08'],
    ['週末前', '2026-11-04', '2026-11-08'],
    ['季度末', '2026-11-04', '2026-12-31'],
    ['本季度', '2026-11-04', '2026-12-31'],
    ['下个月', '2026-12-01', '2026-12-31'],
    ['下月', '2026-12-01', '2026-12-31'],
    ['下個月', '2026-12-01', '2026-12-31'],
    ['下个月内', '2026-12-01', '2026-12-31'],
    ['下周', '2026-11-09', '2026-11-15'],
    ['下星期', '2026-11-09', '2026-11-15'],
    ['下个星期', '2026-11-09', '2026-11-15'],
    ['下個星期', '2026-11-09', '2026-11-15'],
    ['下週', '2026-11-09', '2026-11-15'],
    ['下禮拜', '2026-11-09', '2026-11-15'],
    ['下礼拜', '2026-11-09', '2026-11-15'],
    ['下季度', '2027-01-01', '2027-03-31'],
    ['下个季度', '2027-01-01', '2027-03-31'],
    ['下個季度', '2027-01-01', '2027-03-31'],
    ['明年', '2027-01-01', '2027-12-31'],
    ['明年内', '2027-01-01', '2027-12-31'],
    ['下个月底', '2026-11-04', '2026-12-31'],
    ['下周末', '2026-11-04', '2026-11-15'],
    ['下季度末', '2026-11-04', '2027-03-31'],
    ['明年年底', '2026-11-04', '2027-12-31'],
    ['明天', '2026-11-05', '2026-11-05'],
    ['后天', '2026-11-06', '2026-11-06'],
    ['後天', '2026-11-06', '2026-11-06'],
  ])('%s -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to));
});

describe('normalisation', () => {
  it.each<Row>([
    ['Next Quarter.', '2027-01-01', '2027-03-31'],
    ['  2-3   WEEKS!! ', '2026-11-18', '2026-11-25'],
    ['By End Of Month;', '2026-11-04', '2026-11-30'],
    ['within\ta\nyear,', '2026-11-04', '2027-11-04'],
    ['next week?', '2026-11-09', '2026-11-15'],
    ['两三周。', '2026-11-18', '2026-11-25'],
    ['两三周！', '2026-11-18', '2026-11-25'],
    ['２－３週', '2026-11-18', '2026-11-25'], // full-width digits and hyphen
    ['２－３ｗｅｅｋｓ', '2026-11-18', '2026-11-25'],
    ['ＩＮ　３　ＷＥＥＫＳ', '2026-11-25', '2026-11-25'], // full-width letters and ideographic space
    ['2-3 weeks . ', '2026-11-18', '2026-11-25'],
  ])('%j -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to));

  it('accepts 100 characters and rejects 101', () => {
    const hundred = `2-3${' '.repeat(92)}weeks`;
    expect(hundred).toHaveLength(100);
    expect(parseRelativeHorizon(hundred, A)).toEqual({ from: '2026-11-18', to: '2026-11-25' });
    expect(parseRelativeHorizon(`2-3${' '.repeat(93)}weeks`, A)).toBeNull();
  });
});

describe('not in the grammar -> null', () => {
  it.each([
    '',
    '   ',
    '.',
    'soon',
    'eventually',
    'when the moon is full',
    'weeks',
    'month',
    'next',
    'within',
    'the next month', // ambiguous: calendar month or a month from D
    'by next month',
    'by this month',
    'next weeks',
    'a week or two',
    'early next month',
    'mid March',
    'late 2027',
    'by 2027',
    '2027-01-15',
    'by March 15',
    'by March 27',
    'in end of March',
    '5-2 weeks',
    '0 weeks',
    '0-2 weeks',
    'within 0 days',
    'in 00 days',
    '1000 days',
    '12345 days',
    '1.5 years',
    'thirteen weeks',
    'half a week',
    'half a day',
    'half a quarter',
    'a half year',
    'a several weeks',
    'next a week',
    'the next a month',
    'in 3 weeks from now',
    'after 2 weeks from now',
    'in 3 weeks ago',
    'over 3 weeks',
    'weekend',
    'by the weekend',
    'q5',
    'q0',
    'Q12',
    'by Q2 27',
    'next month 2027',
    'a',
    'an',
    '-',
    '~',
    'between 2 and weeks',
    'between 2 or 3 weeks',
    '2 weeks!?x',
    "2 weeks'",
    '2 weeks (roughly)',
    'within 2 weeks内',
    'in 3周内',
    // Chinese
    '三月', // March
    '十二月', // December
    '三日', // the 3rd
    '2-3月', // February to March
    '几月', // which month?
    '两十天',
    '一十天',
    '十十天',
    '二三十天',
    '十一二天',
    '三个天',
    '两个年',
    '半天',
    '半个星期',
    '一年半',
    '下个月前',
    '明天前',
    '下',
    '周',
    '星期三',
    '礼拜三',
    '下个月初',
    '月初',
    '一段时间',
    '很快',
  ])('%j', (phrase) => {
    expect(parseRelativeHorizon(phrase, A)).toBeNull();
  });
});

describe('month arithmetic clamps to the month length', () => {
  it.each<[string, string, string]>([
    ['2027-01-31', 'in 1 month', '2027-02-28'],
    ['2028-01-31', 'in 1 month', '2028-02-29'],
    ['2026-01-31', 'in a month', '2026-02-28'],
    ['2026-03-31', 'in a month', '2026-04-30'],
    ['2026-08-31', 'in 6 months', '2027-02-28'],
    ['2026-08-31', 'in half a year', '2027-02-28'],
    ['2028-02-29', 'in 1 year', '2029-02-28'],
    ['2028-02-29', 'in 4 years', '2032-02-29'],
    ['2028-02-29', 'in 1 month', '2028-03-29'],
    ['2026-12-31', 'in 2 months', '2027-02-28'],
    ['2026-05-31', 'in 1 quarter', '2026-08-31'],
    ['2026-11-30', 'in 3 months', '2027-02-28'],
    ['2026-12-15', 'in a month', '2027-01-15'],
  ])('%s + %s = %s', (date, phrase, to) => expectSpan(phrase, to, to, at(date)));

  it('within a month from Jan 31 ends on the last day of February', () => {
    expectSpan('within a month', '2027-01-31', '2027-02-28', at('2027-01-31'));
    expectSpan('within a month', '2028-01-31', '2028-02-29', at('2028-01-31'));
  });
});

describe('year rollover (D = Tuesday 2026-12-15)', () => {
  const dec = at('2026-12-15');
  it.each<Row>([
    ['next month', '2027-01-01', '2027-01-31'],
    ['下个月', '2027-01-01', '2027-01-31'],
    ['next quarter', '2027-01-01', '2027-03-31'],
    ['下季度', '2027-01-01', '2027-03-31'],
    ['next year', '2027-01-01', '2027-12-31'],
    ['明年', '2027-01-01', '2027-12-31'],
    ['by end of next month', '2026-12-15', '2027-01-31'],
    ['1 month', '2026-12-15', '2027-01-15'],
    ['in 1 month', '2027-01-15', '2027-01-15'],
    ['end of quarter', '2026-12-15', '2026-12-31'],
    ['end of year', '2026-12-15', '2026-12-31'],
    ['by March', '2026-12-15', '2027-03-31'],
    ['in December', '2026-12-15', '2026-12-31'],
    ['by December 2026', '2026-12-15', '2026-12-31'],
    ['by November', '2026-12-15', '2027-11-30'],
    ['next week', '2026-12-21', '2026-12-27'],
  ])('%s -> %s..%s', (phrase, from, to) => expectSpan(phrase, from, to, dec));

  it('weeks cross the year (D = Thursday 2026-12-31)', () => {
    const nye = at('2026-12-31');
    expectSpan('end of week', '2026-12-31', '2027-01-03', nye);
    expectSpan('next week', '2027-01-04', '2027-01-10', nye);
    expectSpan('明天', '2027-01-01', '2027-01-01', nye);
    expectSpan('next quarter', '2027-01-01', '2027-03-31', nye);
  });

  it('by March from November is next March', () => {
    expectSpan('by March', '2026-11-30', '2027-03-31', at('2026-11-30'));
  });
});

describe('ISO weeks', () => {
  it.each<[string, string, string, string]>([
    ['2026-11-01', 'end of week', '2026-11-01', '2026-11-01'], // Sunday
    ['2026-11-01', 'this week', '2026-11-01', '2026-11-01'],
    ['2026-11-01', '本周', '2026-11-01', '2026-11-01'],
    ['2026-11-01', 'next week', '2026-11-02', '2026-11-08'],
    ['2026-11-01', '下周', '2026-11-02', '2026-11-08'],
    ['2026-11-01', 'by end of next week', '2026-11-01', '2026-11-08'],
    ['2026-11-02', 'end of week', '2026-11-02', '2026-11-08'], // Monday
    ['2026-11-02', 'next week', '2026-11-09', '2026-11-15'],
    ['2026-11-02', 'by end of next week', '2026-11-02', '2026-11-15'],
  ])('%s %s -> %s..%s', (date, phrase, from, to) => expectSpan(phrase, from, to, at(date)));
});

describe("the reading's local date is used, not the UTC date", () => {
  it('Kuala Lumpur just after midnight is the previous UTC day', () => {
    const a = { occurred_at: '2026-11-01T00:30:00+08:00', tz: KL }; // 2026-10-31T16:30Z
    expectSpan('end of month', '2026-11-01', '2026-11-30', a);
    expectSpan('明天', '2026-11-02', '2026-11-02', a);
    expectSpan('end of week', '2026-11-01', '2026-11-01', a);
  });

  it('a UTC timestamp is read in the reading tz', () => {
    const a = { occurred_at: '2026-10-31T16:30:00Z', tz: KL };
    expectSpan('end of month', '2026-11-01', '2026-11-30', a);
  });

  it('Kuala Lumpur late evening stays on its own day', () => {
    const a = { occurred_at: '2026-10-31T23:30:00+08:00', tz: KL }; // 15:30Z
    expectSpan('end of month', '2026-10-31', '2026-10-31', a);
    expectSpan('next month', '2026-11-01', '2026-11-30', a);
    expectSpan('明天', '2026-11-01', '2026-11-01', a);
  });

  it('New York evening is the next UTC day', () => {
    const a = { occurred_at: '2026-11-01T03:00:00Z', tz: NY }; // 2026-10-31 23:00 EDT
    expectSpan('end of month', '2026-10-31', '2026-10-31', a);
    expectSpan('next month', '2026-11-01', '2026-11-30', a);
  });
});

describe('DST zones', () => {
  it.each<[HorizonAnchor, string, string, string]>([
    // New York springs forward 2026-03-08 02:00 and falls back 2026-11-01 02:00.
    [
      { occurred_at: '2026-03-08T01:30:00-05:00', tz: NY },
      'end of week',
      '2026-03-08',
      '2026-03-08',
    ],
    [{ occurred_at: '2026-03-08T03:30:00-04:00', tz: NY }, 'in 1 week', '2026-03-15', '2026-03-15'],
    [{ occurred_at: '2026-03-07T23:30:00-05:00', tz: NY }, 'next week', '2026-03-09', '2026-03-15'],
    [
      { occurred_at: '2026-11-01T01:30:00-04:00', tz: NY },
      'end of month',
      '2026-11-01',
      '2026-11-30',
    ],
    [{ occurred_at: '2026-11-01T01:30:00-05:00', tz: NY }, '2-3 weeks', '2026-11-15', '2026-11-22'],
    [{ occurred_at: '2026-11-01T23:30:00-05:00', tz: NY }, '明天', '2026-11-02', '2026-11-02'],
    // London: BST ends 2026-10-25 02:00 BST, starts 2026-03-29 01:00 GMT.
    [
      { occurred_at: '2026-10-25T00:30:00+01:00', tz: LONDON },
      'end of week',
      '2026-10-25',
      '2026-10-25',
    ],
    [
      { occurred_at: '2026-10-25T00:30:00+01:00', tz: LONDON },
      'next week',
      '2026-10-26',
      '2026-11-01',
    ],
    [{ occurred_at: '2026-10-24T23:30:00Z', tz: LONDON }, 'this month', '2026-10-25', '2026-10-31'],
    [{ occurred_at: '2026-03-29T00:30:00Z', tz: LONDON }, '3 days', '2026-03-29', '2026-04-01'],
    [{ occurred_at: '2026-03-28T23:30:00Z', tz: LONDON }, 'next month', '2026-04-01', '2026-04-30'],
  ])('%j %s -> %s..%s', (anchor, phrase, from, to) => expectSpan(phrase, from, to, anchor));
});

describe('limits', () => {
  it('rejects results past 9999-12-31', () => {
    const late = { occurred_at: '9999-06-01T00:00:00Z', tz: 'UTC' };
    expect(parseRelativeHorizon('next year', late)).toBeNull();
    expect(parseRelativeHorizon('within a year', late)).toBeNull();
    expect(parseRelativeHorizon('in 999 days', late)).toBeNull();
    expectSpan('end of year', '9999-06-01', '9999-12-31', late);
    expectSpan('next month', '9999-07-01', '9999-07-31', late);
  });

  it('caps counts at three digits (so N <= 999 < 1200)', () => {
    expectSpan('in 999 years', '3025-11-04', '3025-11-04');
    expect(parseRelativeHorizon('1200 weeks', A)).toBeNull();
  });

  it('throws RangeError for an invalid anchor', () => {
    expect(() => parseRelativeHorizon('2 weeks', { occurred_at: 'yesterday', tz: KL })).toThrow(
      RangeError,
    );
    expect(() =>
      parseRelativeHorizon('2 weeks', { occurred_at: A.occurred_at, tz: 'Mars/Olympus' }),
    ).toThrow(RangeError);
  });
});

describe('adversarial input is rejected quickly', () => {
  const big = 100_000;
  it.each([
    ['100k letters', 'a'.repeat(big)],
    ['100k digits', '1'.repeat(big)],
    ['1-1-1-…', '1-'.repeat(big / 2)],
    ['1-1-1-… under the cap', `${'1-'.repeat(49)}1`],
    ['within within …', 'within '.repeat(big / 7)],
    ['within within … under the cap', `${'within '.repeat(13)}2 weeks`],
    ['next next …', `${'next '.repeat(19)}week`],
    ['the end of the end of …', `${'end of '.repeat(13)}month`],
    ['repeated Chinese numerals', '一'.repeat(big)],
    ['repeated Chinese numerals under the cap', `${'两三'.repeat(49)}周`],
    ['repeated 十', `${'十'.repeat(99)}天`],
    ['repeated 内', `两周${'内'.repeat(98)}`],
    ['repeated 在', `${'在'.repeat(98)}月底`],
    ['repeated tildes', '~'.repeat(big)],
    ['many separators', `2${' to 3'.repeat(19)} weeks`],
    ['punctuation tail', `2 weeks${'.'.repeat(big)}`],
    ['dashes', '-'.repeat(100)],
    ['emoji', '😀'.repeat(big)],
  ])('%s', (_, phrase) => {
    const start = performance.now();
    expect(parseRelativeHorizon(phrase, A)).toBeNull();
    expect(performance.now() - start).toBeLessThan(50);
  });

  it('leading whitespace is trimmed before the length cap, still quickly', () => {
    const start = performance.now();
    expectSpan(`${' '.repeat(big)}2 weeks${' '.repeat(big)}`, '2026-11-04', '2026-11-18');
    expect(performance.now() - start).toBeLessThan(50);
  });
});
