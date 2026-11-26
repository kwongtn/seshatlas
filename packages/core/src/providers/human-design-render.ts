// The Markdown of a Human Design payload (SPEC §12.12, zh-CN, zh-TW, en). Ids and numbers only: the labels are the
// structure of the payload and nothing says what an id means (P2). Each activation stands in its own table cell and the
// lists are separated by commas, never by a space, because the redactor reads two numbers with a space between them as a
// telephone number (§10.5; the Long Count lesson of ADR-0119).
import { HUMAN_DESIGN, type HumanDesignPayload } from './human-design.js';
import { isChinese, isTraditional } from './types.js';

/** The payload keys that are prompt variables `{{human_design.<key>}}`, and so the sections of the render, in order. */
export const HUMAN_DESIGN_VARIABLE_KEYS = [
  'design_instant',
  'birth',
  'design',
  'centres',
  'channels',
  'type_id',
  'authority_id',
  'profile',
  'definition_id',
  'cross',
] as const;
export type HumanDesignVariableKey = (typeof HUMAN_DESIGN_VARIABLE_KEYS)[number];
export type HumanDesignVariables = Record<HumanDesignVariableKey, string>;

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);
/** [zh-CN, zh-TW, en] */
type Term = readonly [string, string, string];

const T = {
  title: ['Human Design', 'Human Design', 'Human Design'],
  design_instant: ['设计时刻', '設計時刻', 'Design moment'],
  birth: ['出生时', '出生時', 'At birth'],
  design: ['在设计时刻', '在設計時刻', 'At the design moment'],
  centres: ['已定义的中心', '已定義的中心', 'Defined centres'],
  channels: ['已定义的通道', '已定義的通道', 'Defined channels'],
  type_id: ['类型', '類型', 'Type'],
  authority_id: ['权威', '權威', 'Authority'],
  profile: ['档案', '檔案', 'Profile'],
  definition_id: ['区域数', '區域數', 'Areas'],
  cross: ['角度与门号', '角度與門號', 'Angle and gates'],
  body: ['星体', '星體', 'Body'],
  cell: ['位置（门.线.色.调.基）', '位置（門.線.色.調.基）', 'Cell (gate.line.colour.tone.base)'],
  pack: ['数据包', '資料包', 'Pack'],
  school: ['流派', '流派', 'School'],
  node: ['月交点', '月交點', 'Node'],
  ephemeris: ['星历', '星曆', 'Ephemeris'],
  none: ['无', '無', 'none'],
} as const satisfies Record<string, Term>;

/** The bodies' names: the Western catalog's (the nodes and the Earth in its words). */
const BODY: Record<string, Term> = {
  sun: ['太阳', '太陽', 'Sun'],
  earth: ['地球', '地球', 'Earth'],
  moon: ['月亮', '月亮', 'Moon'],
  north_node: ['北交点', '北交點', 'North Node'],
  south_node: ['南交点', '南交點', 'South Node'],
  mercury: ['水星', '水星', 'Mercury'],
  venus: ['金星', '金星', 'Venus'],
  mars: ['火星', '火星', 'Mars'],
  jupiter: ['木星', '木星', 'Jupiter'],
  saturn: ['土星', '土星', 'Saturn'],
  uranus: ['天王星', '天王星', 'Uranus'],
  neptune: ['海王星', '海王星', 'Neptune'],
  pluto: ['冥王星', '冥王星', 'Pluto'],
};
const NODE: Record<string, Term> = {
  true: ['真交点', '真交點', 'true node'],
  mean: ['平交点', '平交點', 'mean node'],
};

/** A value the payload holds, as one plain table cell or list item whatever a stored payload says: no line break, no `|`. */
const clean = (x: unknown) =>
  String(x)
    .replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ')
    .replaceAll('|', '/');

function sections(p: HumanDesignPayload, locale: string): HumanDesignVariables {
  const lang = langOf(locale);
  const t = (term: Term) => term[lang];
  const pick = (cn: string, tw: string, en: string) => [cn, tw, en][lang] ?? en;
  const section = (term: Term, ...lines: string[]) =>
    [`### ${t(term)}`, '', ...lines.map((l) => `- ${l}`)].join('\n');
  const list = (xs: readonly unknown[]) => (xs.length === 0 ? t(T.none) : xs.map(clean).join(', '));
  const table = (term: Term, rows: HumanDesignPayload['birth']) =>
    [
      `### ${t(term)}`,
      '',
      `| ${t(T.body)} | ${t(T.cell)} |`,
      '|---|---|',
      ...rows.map(
        (c) =>
          `| ${t(BODY[c.body] ?? [clean(c.body), clean(c.body), clean(c.body)])} | ${clean(c.gate)}.${clean(c.line)}.${clean(c.colour)}.${clean(c.tone)}.${clean(c.base)} |`,
      ),
    ].join('\n');

  const areas = /^definition-(\d+)$/.exec(p.definition_id)?.[1];
  const cross = p.cross;
  return {
    design_instant: section(
      T.design_instant,
      pick(
        `${clean(p.design_instant)}（协调世界时；太阳的黄经比出生时落后 88 度）`,
        `${clean(p.design_instant)}（協調世界時；太陽的黃經比出生時落後 88 度）`,
        `${clean(p.design_instant)} (UTC; the Sun 88 degrees behind its birth longitude)`,
      ),
      ...(p.approximate_time
        ? [
            pick(
              '出生时间为大约值：设计时刻、月亮以及依赖它们的各项可能有误',
              '出生時間為大約值：設計時刻、月亮以及依賴它們的各項可能有誤',
              'Birth time is approximate: the design moment, the Moon and every cell that depends on them may be wrong',
            ),
          ]
        : []),
    ),
    birth: table(T.birth, p.birth),
    design: table(T.design, p.design),
    centres: section(T.centres, list(p.centres)),
    channels: section(T.channels, list(p.channels)),
    type_id: section(T.type_id, clean(p.type_id)),
    authority_id: section(T.authority_id, clean(p.authority_id)),
    profile: section(T.profile, clean(p.profile)),
    definition_id: section(
      T.definition_id,
      areas === undefined ? clean(p.definition_id) : `${areas} (${clean(p.definition_id)})`,
    ),
    cross: section(
      T.cross,
      cross.angle_id === null ? t(T.none) : clean(cross.angle_id),
      pick(
        `门号（出生时的太阳和地球，然后是设计时刻的）：${list(cross.gates)}`,
        `門號（出生時的太陽和地球，然後是設計時刻的）：${list(cross.gates)}`,
        `Gates (the Sun and the Earth at birth, then at the design moment): ${list(cross.gates)}`,
      ),
    ),
  };
}

/** The ten sections as prompt variables `{{human_design.<key>}}` (SPEC §12.12): Markdown without a footer. */
export const humanDesignVariables = (p: HumanDesignPayload, locale: string): HumanDesignVariables =>
  sections(p, locale);

/** The title, the ten sections and the pack line; the provider adds the footer. */
export function renderHumanDesignBody(p: HumanDesignPayload, locale: string): string {
  const lang = langOf(locale);
  const v = sections(p, locale);
  const node = NODE[p.options.node];
  return [
    `## ${T.title[lang]} v${HUMAN_DESIGN.version}`,
    ...HUMAN_DESIGN_VARIABLE_KEYS.map((k) => v[k]),
    `${T.pack[lang]}: ${clean(p.pack.pack ?? '-')} (${clean(p.pack.hash)}); ${T.school[lang]}: ${clean(p.pack.school)}; ${T.node[lang]}: ${node ? node[lang] : clean(p.options.node)}; ${T.ephemeris[lang]}: ${clean(p.library.name)} ${clean(p.library.version)}`,
  ].join('\n\n');
}
