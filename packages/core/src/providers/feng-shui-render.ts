// The Markdown of a Feng Shui payload (SPEC §12.14, zh-CN, zh-TW, en). Names and numbers only: a label is the name of a pack key and
// nothing says what a direction, a mansion, a star, a mountain, a period or a year means (P2). Each palace and each number stands in
// its own table cell and the lists are separated by commas, never by a space, because the redactor reads a row of digits with
// spaces, or two numbers joined by a hyphen, as a telephone number (§10.5; the Long Count lesson of ADR-0119). The names come from
// the payload's own `labels`, so a stored payload renders in every locale without the pack.
import {
  FENG_SHUI,
  type FengShuiAnnual,
  type FengShuiFlying,
  type FengShuiKua,
  type FengShuiMissing,
  type FengShuiName,
  type FengShuiPayload,
} from './feng-shui.js';
import { isChinese, isTraditional } from './types.js';

/** The payload keys that are prompt variables `{{feng_shui.<key>}}`, and so the sections of the render, in order. */
export const FENG_SHUI_VARIABLE_KEYS = ['kua', 'flying_stars', 'annual'] as const;
export type FengShuiVariableKey = (typeof FENG_SHUI_VARIABLE_KEYS)[number];
export type FengShuiVariables = Record<FengShuiVariableKey, string>;

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);
/** [zh-CN, zh-TW, en] */
type Term = readonly [string, string, string];

const T = {
  title: ['风水', '風水', 'Feng Shui'],
  kua: ['命卦', '命卦', 'Kua'],
  flying: ['飞星', '飛星', 'Flying Stars'],
  annual: ['流年星', '流年星', 'Annual stars'],
  year: ['所读年份', '所讀年份', 'Year read'],
  atLichun: ['立春', '立春', '立春'],
  atNewYear: ['农历正月初一', '農曆正月初一', 'lunar new year'],
  number: ['命卦数', '命卦數', 'Kua number'],
  from: ['原为', '原為', 'from'],
  trigram: ['卦', '卦', 'Trigram'],
  group: ['组', '組', 'Group'],
  direction: ['方位', '方位', 'Direction'],
  mansion: ['八宅', '八宅', 'Mansion'],
  facing: ['朝向', '朝向', 'Facing'],
  sitting: ['坐', '坐', 'Sitting'],
  mountain: ['山', '山', 'mountain'],
  palace: ['宫', '宮', 'palace'],
  palaceCol: ['宫', '宮', 'Palace'],
  degrees: ['度', '度', 'degrees'],
  period: ['运', '運', 'Period'],
  typed: ['已输入', '已輸入', 'typed'],
  fromDate: ['取自日期', '取自日期', 'from the date'],
  mountainPlate: ['山盘中宫', '山盤中宮', 'Mountain plate centre'],
  waterPlate: ['水盘中宫', '水盤中宮', 'Water plate centre'],
  forward: ['顺飞', '順飛', 'forward'],
  reverse: ['逆飞', '逆飛', 'reverse'],
  base: ['基盘', '基盤', 'Base'],
  mountainCol: ['山', '山', 'Mountain'],
  waterCol: ['水', '水', 'Water'],
  star: ['星', '星', 'Star'],
  centreStar: ['中宫星', '中宮星', 'Centre star'],
  target: ['所输入的年或日期', '所輸入的年或日期', 'Target'],
  star5: ['五所在宫', '五所在宮', 'Star 5 in the palace'],
  taiSui: ['太岁', '太歲', 'Tai Sui'],
  killings: ['三煞', '三煞', 'Three Killings'],
  killing: ['名称', '名稱', 'Name'],
  branch: ['支', '支', 'Branch'],
  month: ['月', '月', 'Month'],
  monthIndex: ['第几月（寅月为一）', '第幾月（寅月為一）', 'Month number (the month of 寅 is 1)'],
  pack: ['数据包', '資料包', 'Pack'],
  school: ['流派', '流派', 'School'],
  yearFrom: ['年份起算', '年份起算', 'Year read from'],
  library: ['历法库', '曆法庫', 'Calendar library'],
  none: ['无', '無', 'none'],
  notComputed: ['未计算', '未計算', 'Not computed'],
  approximate: [
    '出生时间为大约值：所读年份可能有误',
    '出生時間為大約值：所讀年份可能有誤',
    'Birth time is approximate: the year read may be wrong',
  ],
  compassFixed: [
    '朝向为罗盘实测读数，不作磁偏角修正。',
    '朝向為羅盤實測讀數，不作磁偏角修正。',
    'Facing as measured with a compass; no correction for magnetic declination is applied.',
  ],
  turn: [
    '年和月在立春与各节当天的 00:00 更替。',
    '年和月在立春與各節當天的 00:00 更替。',
    'Years and months turn at 00:00 of the 立春 and 節 dates.',
  ],
  original: [
    '未使用替卦：此为原盘；各盘顺逆飞依照由已发表星盘拟合得出的规则，并非引自文献。',
    '未使用替卦：此為原盤；各盤順逆飛依照由已發表星盤擬合得出的規則，並非引自文獻。',
    'No replacement star is applied: this is the original chart. The flight direction of each plate follows a rule fitted to published charts, not quoted from a text.',
  ],
  palaceOrder: [
    '各宫按绘制顺序排列（南在上，自左而右）。',
    '各宮按繪製順序排列（南在上，自左而右）。',
    'Palaces are listed in the drawing order (South at the top, left to right).',
  ],
} as const satisfies Record<string, Term>;

const COMPASS_T: Record<string, Term> = {
  N: ['北', '北', 'N'],
  NE: ['东北', '東北', 'NE'],
  E: ['东', '東', 'E'],
  SE: ['东南', '東南', 'SE'],
  S: ['南', '南', 'S'],
  SW: ['西南', '西南', 'SW'],
  W: ['西', '西', 'W'],
  NW: ['西北', '西北', 'NW'],
  centre: ['中', '中', 'centre'],
};
const REASON: Record<FengShuiMissing, Term> = {
  birth_missing: ['缺少出生资料', '缺少出生資料', 'the birth data is missing'],
  gender_missing: ['缺少性别', '缺少性別', 'the gender is missing'],
  gender_unsupported: [
    '性别既非男也非女，且未设定按何者计算',
    '性別既非男也非女，且未設定按何者計算',
    'the gender is neither male nor female and no reading for it is set',
  ],
  birth_time_unknown: [
    '出生日期正是立春日，而出生时刻不详，无法判定属于哪一年',
    '出生日期正是立春日，而出生時刻不詳，無法判定屬於哪一年',
    'the birth date is the day the year changes at 立春 and the time of day is not known',
  ],
  facing_missing: ['尚未输入朝向', '尚未輸入朝向', 'no facing is typed'],
  period_missing: [
    '尚未输入运，也没有可据以推算的日期',
    '尚未輸入運，也沒有可據以推算的日期',
    'no period is typed and there is no date to read it from',
  ],
  date_out_of_range: [
    '日期在支持范围之外（1582-10-15 至 2400-12-31）',
    '日期在支持範圍之外（1582-10-15 至 2400-12-31）',
    'the date is outside the supported dates (1582-10-15 to 2400-12-31)',
  ],
  target_required: [
    '尚未在设置中输入年份或日期（没有默认值）',
    '尚未在設定中輸入年份或日期（沒有預設值）',
    'no year or date is typed in Settings (there is no default)',
  ],
};

/** A value the payload holds, as one plain table cell or list item whatever a stored payload says: no line break, no `|`. */
const clean = (x: unknown) =>
  String(x)
    .replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ')
    .replaceAll('|', '/');

function sections(p: FengShuiPayload, locale: string): FengShuiVariables {
  const lang = langOf(locale);
  const t = (term: Term) => term[lang];
  const line = (label: string, value: string) => `${label}: ${value}`;
  const section = (term: Term, ...lines: string[]) =>
    [`### ${t(term)}`, '', ...lines.map((l) => `- ${l}`)].join('\n');
  const table = (head: string[], rows: string[][]) =>
    [
      `| ${head.map(clean).join(' | ')} |`,
      `|${head.map(() => '---').join('|')}|`,
      ...rows.map((r) => `| ${r.map(clean).join(' | ')} |`),
    ].join('\n');
  const compass = (c: string) => t(COMPASS_T[c] ?? ([clean(c), clean(c), clean(c)] as const));
  /** A pack name in the language of the locale; English adds the Chinese in brackets. */
  const nameIn = (n: FengShuiName | undefined, id: string) => {
    if (!n) return clean(id);
    const zh = lang === 1 ? (n['zh-TW'] ?? n['zh-CN']) : (n['zh-CN'] ?? n['zh-TW']);
    if (lang !== 2) return clean(zh ?? n.en);
    const cn = n['zh-CN'] ?? n['zh-TW'];
    return clean(cn ? `${n.en} (${cn})` : n.en);
  };
  const lab = p.labels;
  const mountain = (id: string) => nameIn(lab.mountain[id], id);
  const branch = (id: string) => nameIn(lab.branch[id], id);
  /** The star by its pack name (which carries its number); the bare number when the payload holds no label. */
  const star = (n: number) => nameIn(lab.star[String(n)], String(n));
  const palaceCompass = (id: string) => compass(lab.palace[id] ?? id);
  const unavailable = (term: Term, reason: FengShuiMissing) =>
    section(
      term,
      `${t(T.notComputed)}: ${t(REASON[reason] ?? ([clean(reason), clean(reason), clean(reason)] as const))}`,
    );

  const kua = (k: FengShuiKua): string => {
    if (k.status !== 'ok') return unavailable(T.kua, k.reason);
    const yb = k.year_boundary === 'lunar_new_year' ? T.atNewYear : T.atLichun;
    return [
      section(
        T.kua,
        line(t(T.year), `${clean(k.year)} (${t(yb)})`),
        line(
          t(T.number),
          `${clean(k.number)}${k.converted ? ` (${t(T.from)} ${clean(k.raw)})` : ''}`,
        ),
        line(t(T.trigram), nameIn(lab.trigram[k.trigram], k.trigram)),
        line(t(T.group), nameIn(lab.group[k.group], k.group)),
      ),
      '',
      table(
        [t(T.direction), t(T.mansion)],
        k.mansions.map((m) => [compass(m.direction), nameIn(lab.mansion[m.id], m.id)]),
      ),
      ...(p.approximate_time ? ['', `- ${t(T.approximate)}`] : []),
    ].join('\n');
  };

  const flying = (f: FengShuiFlying): string => {
    if (f.status !== 'ok') return unavailable(T.flying, f.reason);
    const way = (d: 'forward' | 'reverse') => t(d === 'forward' ? T.forward : T.reverse);
    return [
      section(
        T.flying,
        line(
          t(T.facing),
          `${clean(f.facing.degrees.toFixed(1))} ${t(T.degrees)}, ${t(T.mountain)} ${mountain(f.facing.mountain)}, ${t(T.palace)} ${palaceCompass(f.facing.palace)}`,
        ),
        t(T.compassFixed),
        line(
          t(T.sitting),
          `${t(T.mountain)} ${mountain(f.sitting.mountain)}, ${t(T.palace)} ${palaceCompass(f.sitting.palace)}`,
        ),
        line(
          t(T.period),
          `${clean(f.period.number)} (${t(f.period.source === 'typed' ? T.typed : T.fromDate)})`,
        ),
        line(
          t(T.mountainPlate),
          `${star(f.mountain_plate.centre)}, ${way(f.mountain_plate.direction)}`,
        ),
        line(t(T.waterPlate), `${star(f.water_plate.centre)}, ${way(f.water_plate.direction)}`),
        t(T.original),
        t(T.palaceOrder),
      ),
      '',
      table(
        [t(T.palaceCol), t(T.base), t(T.mountainCol), t(T.waterCol)],
        f.palaces.map((r) => [
          palaceCompass(r.palace),
          String(r.base),
          String(r.mountain),
          String(r.water),
        ]),
      ),
      ...(p.approximate_time && f.period.source === 'date' ? ['', `- ${t(T.approximate)}`] : []),
    ].join('\n');
  };

  const annual = (a: FengShuiAnnual): string => {
    if (a.status !== 'ok') return unavailable(T.annual, a.reason);
    const place = (x: { mountain: string; palace: string }) =>
      `${t(T.mountain)} ${mountain(x.mountain)}, ${t(T.palace)} ${palaceCompass(x.palace)}`;
    const grid = (rows: { palace: string; star: number }[]) =>
      table(
        [t(T.palaceCol), t(T.star)],
        rows.map((r) => [palaceCompass(r.palace), String(r.star)]),
      );
    return [
      section(
        T.annual,
        line(t(T.target), clean(a.target)),
        line(t(T.year), clean(a.year)),
        line(t(T.centreStar), star(a.centre_star)),
        line(t(T.star5), palaceCompass(a.star_5_palace)),
        line(t(T.taiSui), `${branch(a.tai_sui.branch)}, ${place(a.tai_sui)}`),
        t(T.turn),
      ),
      '',
      grid(a.palaces),
      '',
      `#### ${t(T.killings)}`,
      '',
      table(
        [t(T.killing), t(T.branch), t(T.mountainCol), t(T.palaceCol)],
        a.three_killings.map((k) => [
          nameIn(lab.killing[k.id], k.id),
          branch(k.branch),
          mountain(k.mountain),
          palaceCompass(k.palace),
        ]),
      ),
      ...(a.month
        ? [
            '',
            `#### ${t(T.month)}`,
            '',
            `- ${line(t(T.monthIndex), clean(a.month.index))}`,
            `- ${line(t(T.branch), branch(a.month.branch))}`,
            `- ${line(t(T.centreStar), star(a.month.centre_star))}`,
            '',
            grid(a.month.palaces),
          ]
        : []),
    ].join('\n');
  };

  return { kua: kua(p.kua), flying_stars: flying(p.flying_stars), annual: annual(p.annual) };
}

/** The three sections as prompt variables `{{feng_shui.<key>}}` (SPEC §12.14): Markdown without a footer. */
export const fengShuiVariables = (p: FengShuiPayload, locale: string): FengShuiVariables =>
  sections(p, locale);

/** The title, the three sections and the pack line; the provider adds the footer. */
export function renderFengShuiBody(p: FengShuiPayload, locale: string): string {
  const lang = langOf(locale);
  const v = sections(p, locale);
  const yb = p.options.year_boundary === 'lunar_new_year' ? T.atNewYear : T.atLichun;
  const lib = Object.entries(p.library)
    .map(([k, x]) => `${clean(k)} ${clean(x)}`)
    .join(', ');
  return [
    `## ${T.title[lang]} v${FENG_SHUI.version}`,
    ...FENG_SHUI_VARIABLE_KEYS.map((k) => v[k]),
    `${T.pack[lang]}: ${clean(p.pack.pack ?? '-')} (${clean(p.pack.hash)}); ${T.school[lang]}: ${clean(p.pack.school)}; ${T.yearFrom[lang]}: ${yb[lang]}; ${T.library[lang]}: ${lib}`,
  ].join('\n\n');
}
