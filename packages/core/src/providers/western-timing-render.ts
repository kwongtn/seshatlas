// The Western timing view rendering (SPEC §12.11; zh-CN, zh-TW, en): a heading that names the technique, the target and the moment, the
// technique's facts as plain lines, then the Western chart tables of the payload's `natal` half (reused from western-render.ts).
// Facts only (P2): no meaning for a house, a ruler, a sign or a return. The provider adds the footer.
import { isChinese, isTraditional } from './types.js';
import { westernChartParts } from './western-render.js';
import type { TimingTechnique, WesternTimingPayload } from './western-timing.js';

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
type Term = readonly [string, string, string];
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);

const TECHNIQUE: Readonly<Record<TimingTechnique, Term>> = {
  'solar-return': ['太阳回归', '太陽回歸', 'Solar return'],
  'lunar-return': ['月亮回归', '月亮回歸', 'Lunar return'],
  'planetary-return': ['行星回归', '行星回歸', 'Planetary return'],
  'secondary-progression': ['次限推运', '次限推運', 'Secondary progression'],
  'solar-arc': ['太阳弧', '太陽弧', 'Solar arc'],
  profection: ['西方小限', '西方小限', 'Profection'],
};

const T = {
  target: ['目标', '目標', 'target'],
  moment: ['时刻', '時刻', 'moment'],
  place: ['地点', '地點', 'Place'],
  lat: ['纬度', '緯度', 'latitude'],
  lon: ['经度', '經度', 'longitude'],
  birthPlace: ['出生地', '出生地', 'birth place'],
  typedPlace: ['所输入的地点', '所輸入的地點', 'typed place'],
  body: ['天体', '天體', 'Body'],
  geocentric: ['地心黄经重合点', '地心黃經重合點', 'geocentric crossings'],
  pass: ['第 {n} 次', '第 {n} 次', 'Pass {n}'],
  chosen: ['所选', '所選', 'chosen'],
  direct: ['顺行', '順行', 'direct'],
  retro: ['逆行', '逆行', 'retrograde'],
  yearLength: ['年长', '年長', 'Year length'],
  days: ['日', '日', 'days'],
  targetMoment: ['目标时刻', '目標時刻', 'Target moment'],
  arc: ['弧', '弧', 'Arc'],
  trueArc: [
    '真弧：推运太阳减本命太阳',
    '真弧：推運太陽減本命太陽',
    'true: the progressed Sun minus the natal Sun',
  ],
  naibodArc: [
    'Naibod：年龄乘以 0.9856473°',
    'Naibod：年齡乘以 0.9856473°',
    'Naibod: age times 0.9856473°',
  ],
  age: ['已满的生日数', '已滿的生日數', 'Age (completed birthdays)'],
  house: ['宫位', '宮位', 'House'],
  sign: ['星座', '星座', 'Sign'],
  ruler: ['守护星', '守護星', 'Ruler'],
  rulerSet: ['守护星体系', '守護星體系', 'Rulership set'],
  chart: ['星盘', '星盤', 'Chart'],
  castAt: [
    '星盘为上述时刻在该地点所起',
    '星盤為上述時刻在該地點所起',
    'The chart is cast for the moment above at the place',
  ],
  natalMoved: [
    '星盘为本命盘，各天体与轴点的黄经加上该弧；宫头仍为本命宫头',
    '星盤為本命盤，各天體與軸點的黃經加上該弧；宮頭仍為本命宮頭',
    'The chart is the natal chart with every longitude moved on by the arc; the cusps stay the natal cusps',
  ],
  natalAsIs: ['星盘为本命盘', '星盤為本命盤', 'The chart is the natal chart'],
} as const satisfies Record<string, Term>;

/** One plain line whatever the payload holds (a stored payload is data): no line break to forge a heading, no `|`. */
const clean = (x: string) => x.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').replaceAll('|', '/');
/** `2026-06-15T04:53:42.123Z` as `2026-06-15 04:53:42 UTC`. */
const moment = (ts: string) => `${clean(ts).slice(0, 19).replace('T', ' ')} UTC`;

export function renderWesternTimingBody(p: WesternTimingPayload, locale: string): string {
  const lang = langOf(locale);
  const t = (term: Term) => term[lang];
  const zh = lang !== 2;
  const colon = zh ? '：' : ': ';
  const comma = zh ? '，' : ', ';
  const [open, close] = zh ? ['（', '）'] : [' (', ')'];
  const { chart, foot, pick, body, sign, approx } = westernChartParts(p, locale);
  const k = p.technique;
  const name = t(TECHNIQUE[k.technique] ?? ['', '', k.technique]);

  const head = `### ${name}${colon}${t(T.target)} ${clean(k.target)}${
    k.instant ? `${comma}${t(T.moment)} ${moment(k.instant)}` : ''
  }`;
  const lines: string[] = [head, ''];
  const place = k.options.place;
  lines.push(
    `- ${t(T.place)}${colon}${t(T.lat)} ${place.lat}${comma}${t(T.lon)} ${place.lon}${open}${t(place.source === 'typed' ? T.typedPlace : T.birthPlace)}${close}`,
  );
  const yearLength = () => {
    const y = k.options.progression_year_length;
    if (!y) return;
    // A pack's name often holds the days already; the days are always shown once.
    const named = pick(p.labels.year_length) ?? clean(y.id);
    lines.push(
      `- ${t(T.yearLength)}${colon}${named.includes(String(y.days)) ? named : `${named}${open}${y.days} ${t(T.days)}${close}`}`,
    );
  };

  if (k.passes) {
    lines.push(`- ${t(T.body)}${colon}${body(k.passes.body)}${open}${t(T.geocentric)}${close}`);
    for (const x of k.passes.list)
      lines.push(
        `- ${t(T.pass).replace('{n}', String(x.n))}${colon}${moment(x.instant)}${comma}${t(x.direction === 'retrograde' ? T.retro : T.direct)}${
          x.n === k.passes.chosen ? `${open}${t(T.chosen)}${close}` : ''
        }`,
      );
  } else if (k.arc) {
    lines.push(
      `- ${t(T.arc)}${colon}${k.arc.degrees}°${open}${t(k.arc.kind === 'naibod' ? T.naibodArc : T.trueArc)}${close}`,
    );
    yearLength();
    lines.push(`- ${t(T.targetMoment)}${colon}${moment(p.as_of)}`);
  } else if (k.profection) {
    const r = k.profection;
    lines.push(
      `- ${t(T.age)}${colon}${r.age}`,
      `- ${t(T.house)}${colon}${r.house}`,
      `- ${t(T.sign)}${colon}${sign(r.sign)}`,
      `- ${t(T.ruler)}${colon}${body(r.ruler)}`,
      `- ${t(T.rulerSet)}${colon}${pick(p.labels.rulership_set) ?? ''}`,
      `- ${t(T.targetMoment)}${colon}${moment(p.as_of)}`,
    );
  } else yearLength();

  lines.push(
    `- ${t(k.arc ? T.natalMoved : k.profection ? T.natalAsIs : T.castAt)}`,
    '',
    `### ${t(T.chart)}`,
    '',
    ...(p.natal?.status === 'ok' && p.natal.approximate_time ? [`- ${approx}`, ''] : []),
    ...chart,
    '',
    ...foot,
  );
  return lines.join('\n');
}
