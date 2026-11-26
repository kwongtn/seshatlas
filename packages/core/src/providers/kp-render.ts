// The Markdown of a KP payload (SPEC §12.17, zh-CN, zh-TW, en). Names and numbers only: a label is the name of a pack key and
// nothing says what a lord, a cusp or a body means (P2). Each value stands in its own table cell: a run of numbers with spaces
// between them is read as a telephone number by the redactor (§10.5; the lesson of ADR-0119), and the arcseconds of the pack
// are never rendered.
import { KP, type KpCuspRow, type KpMissing, type KpPayload, type KpPlanetRow } from './kp.js';
import { forLocale, isChinese, isTraditional } from './types.js';

/** The payload keys that are prompt variables `{{kp.<key>}}`, and so the sections of the render, in order. */
export const KP_VARIABLE_KEYS = ['planets', 'cusps'] as const;
export type KpVariableKey = (typeof KP_VARIABLE_KEYS)[number];
export type KpVariables = Record<KpVariableKey, string>;

/** [zh-CN, en]: the Traditional text is made from the Simplified one, unless a third entry is given. */
type Term = readonly [string, string] | readonly [string, string, string];

const T = {
  title: ['KP（Krishnamurti Paddhati）', 'KP (Krishnamurti Paddhati)'],
  planets: ['行星', 'Planets'],
  cusps: ['宫头', 'Cusps'],
  body: ['天体', 'Body'],
  cusp: ['宫头', 'Cusp'],
  longitude: ['恒星黄经', 'Sidereal longitude'],
  sign: ['星座', 'Sign'],
  degree: ['度数', 'Degree'],
  nakshatra: ['Nakshatra', 'Nakshatra'],
  signLord: ['星座守护星', 'Sign lord'],
  starLord: ['Nakshatra 守护星', 'Star lord'],
  subLord: ['细分守护星', 'Sub lord'],
  subSubLord: ['再细分守护星', 'Sub-sub lord'],
  system: ['宫位制', 'House system'],
  fallback: [
    '极圈内此宫位制无定义，改用波菲利制',
    'this system is undefined inside the polar circle; Porphyry is used',
    '極圈內此宮位制無定義，改用波菲利制',
  ],
  pack: ['数据包', 'Pack', '資料包'],
  school: ['流派', 'School'],
  ayanamsa: ['岁差（Ayanamsa）', 'Ayanamsa'],
  node: ['月交点', 'Node'],
  subSub: ['再细分层', 'Sub-sub level'],
  on: ['开', 'on'],
  off: ['关', 'off'],
  ephemeris: ['星历', 'Ephemeris'],
} as const satisfies Record<string, Term>;

/** The nine lords' names: the Western catalog's for the seven, the traditional ones for the two nodes. */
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
const HOUSE_SYSTEM: Record<string, Term> = {
  placidus: ['普拉西德制', 'Placidus'],
  porphyry: ['波菲利制', 'Porphyry'],
};
const NODE: Record<string, Term> = { true: ['真交点', 'true node'], mean: ['平交点', 'mean node'] };
const AYANAMSA: Record<string, Term> = {
  krishnamurti: ['克里希那穆提', 'Krishnamurti', '克里希那穆提'],
};
const REASON: Record<KpMissing, Term> = {
  location_required: [
    '缺少出生地点（经纬度）',
    'the birth place (latitude and longitude) is not known',
  ],
  place_withheld: [
    '出生地点不在此次导出范围内',
    'the birth place is not part of this export',
    '出生地點不在此次匯出範圍內',
  ],
};

/** A value the payload holds, as one plain table cell whatever a stored payload says: no line break, no `|`. */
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

function sections(p: KpPayload, locale: string): KpVariables {
  const t = (term: Term) => termIn(locale, term);
  const L = p.labels;
  const label = (g: Record<string, string> | undefined, id: string) => clean(g?.[id] ?? cap(id));
  const lord = (id: string | null) =>
    id === null ? '-' : GRAHA[id] ? t(GRAHA[id] as Term) : label(L.lord, id);
  const row = (...cells: unknown[]) => `| ${cells.map(clean).join(' | ')} |`;
  const rule = (n: number) => `|${'---|'.repeat(n)}`;
  const point = (r: KpPlanetRow | KpCuspRow) => [
    fixed4(r.longitude),
    label(L.rashi, r.rashi),
    fixed4(r.degree),
    label(L.nakshatra, r.nakshatra),
    lord(r.sign_lord),
    lord(r.star_lord),
    lord(r.sub_lord),
    lord(r.sub_sub_lord),
  ];
  const heads = (first: Term) =>
    row(
      t(first),
      t(T.longitude),
      t(T.sign),
      t(T.degree),
      t(T.nakshatra),
      t(T.signLord),
      t(T.starLord),
      t(T.subLord),
      t(T.subSubLord),
    );
  const approx = !p.approximate_time
    ? []
    : [
        !isChinese(locale)
          ? 'Birth time is approximate: the Moon, the cusps and every part that depends on them may be wrong'
          : forLocale(locale, '出生时间为大约值：月亮、宫头以及依赖它们的各项可能有误'),
        '',
      ];

  const planets = [
    `### ${t(T.planets)}`,
    '',
    ...approx,
    heads(T.body),
    rule(9),
    ...p.planets.map((g) =>
      row(GRAHA[g.body] ? t(GRAHA[g.body] as Term) : cap(g.body), ...point(g)),
    ),
  ].join('\n');

  const c = p.cusps;
  const why = (reason: KpMissing) => {
    const r = REASON[reason];
    return !isChinese(locale)
      ? `Not shown: ${r[1]}`
      : isTraditional(locale)
        ? `未列出：${r[2] ?? forLocale(locale, r[0])}`
        : `未列出：${r[0]}`;
  };
  const cusps =
    c.status === 'ok'
      ? [
          `### ${t(T.cusps)}`,
          '',
          `- ${t(T.system)}: ${HOUSE_SYSTEM[c.used] ? t(HOUSE_SYSTEM[c.used] as Term) : clean(c.used)}${c.fallback === null ? '' : `; ${t(T.fallback)}`}`,
          '',
          heads(T.cusp),
          rule(9),
          ...c.rows.map((r) => row(r.cusp, ...point(r))),
        ].join('\n')
      : [`### ${t(T.cusps)}`, '', `- ${why(c.reason)}`].join('\n');

  return { planets, cusps };
}

/** The two sections as prompt variables `{{kp.<key>}}` (SPEC §12.17): Markdown without a footer. */
export const kpVariables = (p: KpPayload, locale: string): KpVariables => sections(p, locale);

/** The title, the two sections and the pack line; the provider adds the footer. */
export function renderKpBody(p: KpPayload, locale: string): string {
  const t = (term: Term) => termIn(locale, term);
  const v = sections(p, locale);
  const o = p.options;
  const word = (m: Record<string, Term>, k: string) => (m[k] ? t(m[k] as Term) : clean(k));
  return [
    `## ${t(T.title)} v${KP.version}`,
    ...KP_VARIABLE_KEYS.map((k) => v[k]),
    [
      `${t(T.pack)}: ${clean(p.pack.pack ?? '-')} (${clean(p.pack.hash)}); ${t(T.school)}: ${clean(p.pack.school)}`,
      `${t(T.ayanamsa)}: ${word(AYANAMSA, o.ayanamsa)}, ${clean(o.ayanamsa_degrees)}`,
      `${t(T.node)}: ${word(NODE, o.node)}; ${t(T.subSub)}: ${t(o.sub_sub ? T.on : T.off)}; ${t(T.system)}: ${word(HOUSE_SYSTEM, o.house_system)}`,
      `${t(T.ephemeris)}: ${Object.entries(p.library)
        .map(([k, x]) => `${clean(k)} ${clean(x)}`)
        .join(', ')}`,
    ].join('; '),
  ].join('\n\n');
}
