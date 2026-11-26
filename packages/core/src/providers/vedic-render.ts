// The Markdown of a Vedic payload (SPEC §12.13, zh-CN, zh-TW, en). Names and numbers only: a label is the name of a pack key and
// nothing says what a placement, a dignity, a period or a slot means (P2). Each instant stands in its own table cell (UTC, in
// the `T` form), each number in its own cell and each list is separated by commas, never by a space, because the redactor reads
// two numbers or two dates with a space between them as a telephone number (§10.5; the Long Count lesson of ADR-0119).
import { forLocale, isChinese, isTraditional } from './types.js';
import { VEDIC, type VedicPayload, type VedicPeriod, type VedicUnavailable } from './vedic.js';

/** The payload keys that are prompt variables `{{vedic.<key>}}`, and so the sections of the render, in order. */
export const VEDIC_VARIABLE_KEYS = ['grahas', 'lagna', 'houses', 'dasha', 'panchang'] as const;
export type VedicVariableKey = (typeof VEDIC_VARIABLE_KEYS)[number];
export type VedicVariables = Record<VedicVariableKey, string>;

/** [zh-CN, en]: the Traditional text is made from the Simplified one, unless a third entry (zh-TW as the other chart providers write it) is given. */
type Term = readonly [string, string] | readonly [string, string, string];

const T = {
  title: ['吠陀占星', 'Vedic'],
  grahas: ['九曜（Grahas）', 'Grahas'],
  lagna: ['上升点（Lagna）', 'Lagna (Ascendant)'],
  houses: ['宫位', 'Houses'],
  dasha: ['Dasha', 'Dasha'],
  panchang: ['Panchang', 'Panchang'],
  graha: ['行星', 'Graha'],
  longitude: ['恒星黄经', 'Sidereal longitude'],
  rashi: ['Rashi', 'Rashi'],
  degree: ['度数', 'Degree'],
  nakshatra: ['Nakshatra', 'Nakshatra'],
  pada: ['Pada', 'Pada'],
  lord: ['主星', 'Lord'],
  retrograde: ['逆行', 'Retrograde'],
  house: ['宫', 'House'],
  dignity: ['状态（Dignity）', 'Dignity'],
  yes: ['是', 'yes'],
  no: ['否', 'no'],
  level: ['层级', 'Level'],
  begins: ['开始', 'Begins'],
  ends: ['结束', 'Ends'],
  system: ['体系', 'System'],
  yearLength: ['一年的长度', 'Year length'],
  days: ['日', 'days'],
  years: ['年', 'years'],
  birthLord: ['出生时的主星', 'Lord at birth'],
  balance: ['出生时的余额', 'Balance at birth'],
  running: ['在计算时刻运行的周期', 'Running at the as-of instant'],
  notCommon: ['不常用', 'not in common use'],
  none: ['无', 'none'],
  element: ['项目', 'Element'],
  value: ['值', 'Value'],
  tithi: ['Tithi', 'Tithi'],
  paksha: ['Paksha', 'Paksha'],
  yoga: ['Yoga', 'Yoga'],
  karana: ['Karana', 'Karana'],
  weekday: ['星期', 'Weekday'],
  sunrise: ['日出', 'Sunrise'],
  sunset: ['日落', 'Sunset'],
  nextSunrise: ['次日日出', 'Next sunrise'],
  hora: ['Hora', 'Hora'],
  choghadiya: ['Choghadiya', 'Choghadiya'],
  slot: ['时段', 'slot'],
  period: ['昼夜', 'period'],
  day: ['昼', 'day'],
  night: ['夜', 'night'],
  window: ['名称', 'Name'],
  pack: ['数据包', 'Pack', '資料包'],
  school: ['流派', 'School'],
  ayanamsa: ['岁差（Ayanamsa）', 'Ayanamsa'],
  node: ['月交点', 'Node'],
  housesystem: ['宫位制', 'House system'],
  ephemeris: ['星历', 'Ephemeris'],
  dayBegins: ['一日起算', 'Day begins'],
} as const satisfies Record<string, Term>;

/** The nine grahas' names: the Western catalog's for the seven, the traditional ones for the two nodes. */
const GRAHA: Record<string, Term> = {
  sun: ['太阳', 'Sun'],
  moon: ['月亮', 'Moon'],
  mars: ['火星', 'Mars'],
  mercury: ['水星', 'Mercury'],
  jupiter: ['木星', 'Jupiter'],
  venus: ['金星', 'Venus'],
  saturn: ['土星', 'Saturn'],
  rahu: ['罗睺', 'Rahu'],
  ketu: ['计都', 'Ketu'],
};
const WEEKDAY: Record<string, Term> = {
  sunday: ['星期日', 'Sunday'],
  monday: ['星期一', 'Monday'],
  tuesday: ['星期二', 'Tuesday'],
  wednesday: ['星期三', 'Wednesday'],
  thursday: ['星期四', 'Thursday'],
  friday: ['星期五', 'Friday'],
  saturday: ['星期六', 'Saturday'],
};
const AYANAMSA: Record<string, Term> = {
  lahiri: ['拉希里', 'Lahiri', '拉希里'],
  'fagan-bradley': ['法根-布拉德利', 'Fagan-Bradley'],
  raman: ['拉曼', 'Raman'],
  krishnamurti: ['克里希那穆提', 'Krishnamurti', '克里希那穆提'],
  j2000: ['J2000', 'J2000'],
  'true-citra': ['真奇特拉（真斯皮卡）', 'True Citra (Spica)'],
};
const HOUSE_SYSTEM: Record<string, Term> = {
  'whole-sign': ['整宫制', 'Whole Sign'],
  equal: ['等宫制（上升点起）', 'Equal (from the Ascendant)'],
};
const NODE: Record<string, Term> = { true: ['真交点', 'true node'], mean: ['平交点', 'mean node'] };
const DAY_BEGINS: Record<string, Term> = {
  sunrise: ['日出', 'sunrise'],
  midnight: ['午夜', 'midnight'],
};
/** The four dignity names are the tradition's own words, shown as names (a reader decides the Chinese). */
const DIGNITY: Record<string, string> = {
  exalted: 'Exalted',
  debilitated: 'Debilitated',
  moolatrikona: 'Moolatrikona',
  own: 'Own',
};
const REASON: Record<VedicUnavailable['reason'], Term> = {
  location_required: [
    '缺少出生地点（经纬度）',
    'the birth place (latitude and longitude) is not known',
  ],
  place_withheld: [
    '出生地点不在此次导出范围内',
    'the birth place is not part of this export',
    '出生地點不在此次匯出範圍內',
  ],
  no_sunrise: [
    '这一天在该地点没有日出或日落（极昼或极夜）',
    'there is no sunrise or sunset on this day at this place (polar day or night)',
  ],
};

/** A value the payload holds, as one plain table cell or list item whatever a stored payload says: no line break, no `|`. */
const clean = (x: unknown) =>
  String(x)
    .replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ')
    .replaceAll('|', '/');
const fixed4 = (x: number) => clean(x.toFixed(4));
const cap = (id: string) =>
  id
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

/** A term in the language of the locale: Simplified, Traditional (the third entry when there is one) or English. */
const termIn = (locale: string, term: Term): string =>
  !isChinese(locale)
    ? term[1]
    : isTraditional(locale)
      ? (term[2] ?? forLocale(locale, term[0]))
      : term[0];

function sections(p: VedicPayload, locale: string): VedicVariables {
  const zh = isChinese(locale);
  const t = (term: Term) => termIn(locale, term);
  const pick = (cn: string, en: string, tw?: string) =>
    zh ? (isTraditional(locale) && tw !== undefined ? tw : forLocale(locale, cn)) : en;
  const L = p.labels;
  const label = (g: Record<string, string> | undefined, id: string) => clean(g?.[id] ?? cap(id));
  const graha = (id: string) => (GRAHA[id] ? t(GRAHA[id]) : clean(cap(id)));
  /** A lord of a dasha: a graha by its name, any other (a yogini) by the pack's. */
  const lord = (id: string) => (GRAHA[id] ? t(GRAHA[id]) : label(L.lord, id));
  const rashi = (id: string) => label(L.rashi, id);
  const nak = (id: string) => label(L.nakshatra, id);
  const rashiAt = (lon: number) => {
    const keys = Object.keys(L.rashi);
    return clean(
      L.rashi[keys[Math.min(11, Math.floor((((lon % 360) + 360) % 360) / 30))] ?? ''] ?? '-',
    );
  };
  const section = (term: Term, ...lines: string[]) => [`### ${t(term)}`, '', ...lines].join('\n');
  const bullets = (term: Term, ...lines: string[]) => section(term, ...lines.map((l) => `- ${l}`));
  const row = (...cells: unknown[]) => `| ${cells.map(clean).join(' | ')} |`;
  const rule = (n: number) => `|${'---|'.repeat(n)}`;
  const why = (u: VedicUnavailable) => {
    const r = REASON[u.reason];
    return pick(`未列出：${r[0]}`, `Not shown: ${r[1]}`, r[2] && `未列出：${r[2]}`);
  };

  // grahas
  const grahas = [
    `### ${t(T.grahas)}`,
    '',
    ...(p.approximate_time
      ? [
          pick(
            '出生时间为大约值：上升点、宫位、月亮以及依赖它们的各项可能有误',
            'Birth time is approximate: the Ascendant, the houses, the Moon and every part that depends on them may be wrong',
          ),
          '',
        ]
      : []),
    row(
      t(T.graha),
      t(T.longitude),
      t(T.rashi),
      t(T.degree),
      t(T.nakshatra),
      t(T.pada),
      t(T.lord),
      t(T.retrograde),
      t(T.house),
      t(T.dignity),
    ),
    rule(10),
    ...p.grahas.map((g) =>
      row(
        graha(g.body),
        fixed4(g.longitude),
        rashi(g.rashi),
        fixed4(g.degree),
        nak(g.nakshatra),
        g.pada,
        lord(g.nakshatra_lord),
        g.retrograde ? t(T.yes) : t(T.no),
        g.house ?? '-',
        g.dignity === null ? '-' : (DIGNITY[g.dignity] ?? cap(g.dignity)),
      ),
    ),
  ].join('\n');

  // lagna
  const a = p.lagna;
  const lagna =
    a.status === 'ok'
      ? section(
          T.lagna,
          row(t(T.longitude), t(T.rashi), t(T.degree), t(T.nakshatra), t(T.pada), t(T.lord)),
          rule(6),
          row(
            fixed4(a.longitude),
            rashi(a.rashi),
            fixed4(a.degree),
            nak(a.nakshatra),
            a.pada,
            lord(a.nakshatra_lord),
          ),
        )
      : bullets(T.lagna, why(a));

  // houses
  const h = p.houses;
  const houses =
    h.status === 'ok'
      ? section(
          T.houses,
          `- ${t(T.housesystem)}: ${HOUSE_SYSTEM[h.system] ? t(HOUSE_SYSTEM[h.system] as Term) : clean(h.system)}`,
          '',
          row(t(T.house), t(T.longitude), t(T.rashi), t(T.degree)),
          rule(4),
          ...h.cusps.map((c, i) => row(i + 1, fixed4(c), rashiAt(c), fixed4(c % 30))),
        )
      : bullets(T.houses, why(h));

  // dasha
  const d = p.dasha;
  const periodRows = (ps: readonly VedicPeriod[], level: number): string[] =>
    ps.flatMap((x) => [
      row(level, lord(x.lord), x.start, x.end),
      ...(x.sub && level < 2 ? periodRows(x.sub, level + 1) : []),
    ]);
  const run = d.running;
  const dasha = [
    `### ${t(T.dasha)}`,
    '',
    `- ${t(T.system)}: ${clean(d.system)}`,
    `- ${t(T.yearLength)}: ${clean(d.year_length.id)}, ${clean(d.year_length.days)} ${t(T.days)}`,
    `- ${t(T.birthLord)}: ${lord(d.birth_lord)}`,
    `- ${t(T.balance)}: ${clean(d.balance.years)} ${t(T.years)}, ${clean(d.balance.days)} ${t(T.days)}`,
    '',
    row(t(T.level), t(T.lord), t(T.begins), t(T.ends)),
    rule(4),
    ...periodRows(d.periods, 1),
    '',
    `#### ${t(T.running)}`,
    '',
    ...(run === null
      ? [`- ${t(T.none)}`]
      : [
          `- ${clean(run.as_of)}`,
          '',
          row(t(T.level), t(T.lord), t(T.begins), t(T.ends)),
          rule(4),
          ...run.chain.map((c) =>
            row(
              c.level > 3 ? `${c.level}, ${t(T.notCommon)}` : c.level,
              lord(c.lord),
              c.start,
              c.end,
            ),
          ),
        ]),
  ].join('\n');

  // panchang
  const pc = p.panchang;
  const vara = pc.vara;
  const dayRows: string[] = [];
  if (pc.day.status === 'ok') {
    const x = pc.day;
    dayRows.push(
      row(t(T.sunrise), x.sunrise),
      row(t(T.sunset), x.sunset),
      row(t(T.nextSunrise), x.next_sunrise),
    );
  }
  const first = [
    section(
      T.panchang,
      row(t(T.element), t(T.value)),
      rule(2),
      row(t(T.tithi), `${label(L.tithi, pc.tithi.name)}, ${pc.tithi.index}`),
      row(t(T.paksha), cap(pc.tithi.paksha)),
      row(t(T.nakshatra), nak(pc.nakshatra.name)),
      row(t(T.pada), pc.nakshatra.pada),
      row(t(T.yoga), `${label(L.yoga, pc.yoga.name)}, ${pc.yoga.index}`),
      row(t(T.karana), `${label(L.karana, pc.karana.name)}, ${pc.karana.index}`),
      row(
        t(T.weekday),
        vara.status === 'ok'
          ? `${WEEKDAY[vara.day] ? t(WEEKDAY[vara.day] as Term) : cap(vara.day)}, ${label(L.vara, vara.day)}`
          : why(vara),
      ),
      ...dayRows,
    ),
  ];
  if (pc.day.status === 'ok') {
    const x = pc.day;
    const slot = `${t(T.choghadiya)}, ${t(x.choghadiya.period === 'day' ? T.day : T.night)} ${t(T.slot)} ${x.choghadiya.slot}, ${label(L.choghadiya, x.choghadiya.name)}`;
    first.push(
      [
        '',
        row(t(T.window), t(T.begins), t(T.ends)),
        rule(3),
        row(`${t(T.hora)} ${x.hora.index}, ${lord(x.hora.lord)}`, x.hora.start, x.hora.end),
        row(slot, x.choghadiya.start, x.choghadiya.end),
        ...x.parts.map((r) => row(label(L.part, r.id), r.start, r.end)),
      ].join('\n'),
    );
  } else
    first.push(
      `\n- ${t(T.sunrise)}, ${t(T.sunset)}, ${t(T.hora)}, ${t(T.choghadiya)}: ${why(pc.day)}`,
    );

  return {
    grahas,
    lagna,
    houses,
    dasha,
    panchang: first.join('\n'),
  };
}

/** The five sections as prompt variables `{{vedic.<key>}}` (SPEC §12.13): Markdown without a footer. */
export const vedicVariables = (p: VedicPayload, locale: string): VedicVariables =>
  sections(p, locale);

/** The title, the five sections and the pack line; the provider adds the footer. */
export function renderVedicBody(p: VedicPayload, locale: string): string {
  const t = (term: Term) => termIn(locale, term);
  const v = sections(p, locale);
  const o = p.options;
  const word = (m: Record<string, Term>, k: string) => (m[k] ? t(m[k] as Term) : clean(k));
  return [
    `## ${t(T.title)} v${VEDIC.version}`,
    ...VEDIC_VARIABLE_KEYS.map((k) => v[k]),
    [
      `${t(T.pack)}: ${clean(p.pack.pack ?? '-')} (${clean(p.pack.hash)}); ${t(T.school)}: ${clean(p.pack.school)}`,
      `${t(T.ayanamsa)}: ${word(AYANAMSA, o.ayanamsa)}, ${clean(o.ayanamsa_degrees)}`,
      `${t(T.node)}: ${word(NODE, o.node)}; ${t(T.housesystem)}: ${word(HOUSE_SYSTEM, o.house_system)}; ${t(T.dayBegins)}: ${word(DAY_BEGINS, o.day_begins)}`,
      `${t(T.ephemeris)}: ${Object.entries(p.library)
        .map(([k, x]) => `${clean(k)} ${clean(x)}`)
        .join(', ')}`,
    ].join('; '),
  ].join('\n\n');
}
