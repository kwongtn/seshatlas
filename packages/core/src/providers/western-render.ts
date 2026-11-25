// Western astrology rendering (zh-CN, zh-TW, en): deterministic Markdown tables. The provider adds the footer.
// No interpretation text (P2): positions, houses, angles, aspects and the options that produced them.

import type { Ayanamsa, HouseSystem } from './ephemeris.js';
import type { ZodiacSign } from './moon.js';
import { SIGN_ZH } from './moon-render.js';
import { forLocale, isChinese, isTraditional } from './types.js';
import { displayMinute } from './wall.js';
import type {
  BodyPosition,
  Missing,
  WesternAspect,
  WesternHouses,
  WesternPayload,
} from './western.js';
import type { Names } from './western-data.js';
import { DEFAULT_WESTERN_DATA } from './western-defaults.js';
import type { LotMissing } from './western-lots.js';

type Lang = 0 | 1 | 2; // zh-CN, zh-TW, en
const langOf = (locale: string): Lang => (isChinese(locale) ? (isTraditional(locale) ? 1 : 0) : 2);
type Term = readonly [string, string, string];

const SIGN_TW: Readonly<Record<ZodiacSign, string>> = {
  aries: '白羊座',
  taurus: '金牛座',
  gemini: '雙子座',
  cancer: '巨蟹座',
  leo: '獅子座',
  virgo: '處女座',
  libra: '天秤座',
  scorpio: '天蠍座',
  sagittarius: '射手座',
  capricorn: '摩羯座',
  aquarius: '水瓶座',
  pisces: '雙魚座',
};

/** House systems and sidereal zodiacs are code (library features), so their names live here. */
const HOUSE_SYSTEM: Readonly<Record<HouseSystem, Term>> = {
  placidus: ['普拉西德制', '普拉西德制', 'Placidus'],
  koch: ['科赫制', '科赫制', 'Koch'],
  'whole-sign': ['整宫制', '整宮制', 'Whole Sign'],
  equal: ['等宫制（上升点起）', '等宮制（上升點起）', 'Equal (from the Ascendant)'],
  porphyry: ['波菲利制', '波菲利制', 'Porphyry'],
  regiomontanus: ['雷格蒙塔努斯制', '雷格蒙塔努斯制', 'Regiomontanus'],
  campanus: ['坎帕纳斯制', '坎帕納斯制', 'Campanus'],
  topocentric: ['托波森特里克制（Topocentric）', '托波森特里克制（Topocentric）', 'Topocentric'],
};

const AYANAMSA: Readonly<Record<Ayanamsa, Term>> = {
  lahiri: ['拉希里', '拉希里', 'Lahiri'],
  'fagan-bradley': ['法根-布拉德利', '法根-布拉德利', 'Fagan-Bradley'],
  raman: ['拉曼', '拉曼', 'Raman'],
  krishnamurti: ['克里希那穆提', '克里希那穆提', 'Krishnamurti'],
  j2000: ['J2000', 'J2000', 'J2000'],
  'true-citra': ['真奇特拉（真斯皮卡）', '真奇特拉（真斯皮卡）', 'True Citra (Spica)'],
};

const REASON: Readonly<Record<Missing, Term>> = {
  place_withheld: [
    '出生地点不在此次导出范围内，故不含宫位和四轴',
    '出生地點不在此次匯出範圍內，故不含宮位和四軸',
    'the birth place is not part of this export, so houses and angles are left out',
  ],
  location_required: [
    '缺少出生地点（经纬度）',
    '缺少出生地點（經緯度）',
    'the birth place (latitude and longitude) is not known',
  ],
  ephemeris_not_loaded: [
    '瑞士星历未能载入，已改用 astronomy-engine',
    '瑞士星曆未能載入，已改用 astronomy-engine',
    'the Swiss Ephemeris could not be loaded; astronomy-engine is used',
  ],
  unsupported: [
    '此星历后端不支持',
    '此星曆後端不支援',
    'this ephemeris backend does not support it',
  ],
  needs_data_files: [
    '需要星历数据文件（ephemeris/ 文件夹）',
    '需要星曆資料檔（ephemeris/ 資料夾）',
    'the ephemeris data files are needed (the ephemeris/ folder)',
  ],
  out_of_range: [
    '超出星历数据覆盖的年代',
    '超出星曆資料涵蓋的年代',
    'outside the years the ephemeris data covers',
  ],
  error: ['计算失败', '計算失敗', 'the calculation failed'],
};

const T = {
  transits: ['行运', '行運', 'Transits'],
  natal: ['本命盘', '本命盤', 'Natal chart'],
  t2n: ['行运对本命相位', '行運對本命相位', 'Transit-to-natal aspects'],
  at: ['时刻', '時刻', 'At'],
  born: ['出生', '出生', 'Born'],
  body: ['天体', '天體', 'Body'],
  lon: ['黄经', '黃經', 'Longitude'],
  sign: ['星座', '星座', 'Sign'],
  pos: ['度数', '度數', 'Position'],
  motion: ['运行', '運行', 'Motion'],
  retro: ['逆行', '逆行', 'retrograde'],
  direct: ['顺行', '順行', 'direct'],
  aspects: ['相位', '相位', 'Aspects'],
  orb: ['容许度', '容許度', 'Orb'],
  transiting: ['行运天体', '行運天體', 'Transiting'],
  natalBody: ['本命天体', '本命天體', 'Natal'],
  none: ['（无）', '（無）', '(none)'],
  house: ['宫位', '宮位', 'House'],
  natalHouse: ['本命宫位', '本命宮位', 'Natal house'],
  houses: ['宫位', '宮位', 'Houses'],
  cusp: ['宫头', '宮頭', 'Cusp'],
  angles: ['四轴', '四軸', 'Angles'],
  approx: [
    '出生时间为大约值：月亮、四轴、宫位及其相位可能不准',
    '出生時間為大約值：月亮、四軸、宮位及其相位可能不準',
    'Birth time is approximate: the Moon, the angles, the houses and their aspects may be wrong',
  ],
  noTime: [
    '本命盘未计算：缺少出生时刻（不做猜测）',
    '本命盤未計算：缺少出生時刻（不做猜測）',
    'Natal chart not computed: the birth time is not known (no guess is made)',
  ],
  tropical: [
    '地心、视位置、回归黄道（当日春分点）',
    '地心、視位置、回歸黃道（當日春分點）',
    'Geocentric, apparent, tropical ecliptic of date',
  ],
  sidereal: [
    '地心、视位置、恒星黄道',
    '地心、視位置、恆星黃道',
    'Geocentric, apparent, sidereal ecliptic',
  ],
  ayanamsa: ['岁差值（回归减恒星）', '歲差值（回歸減恆星）', 'Ayanamsa (tropical minus sidereal)'],
  system: ['宫位制', '宮位制', 'House system'],
  fallback: [
    '极圈内此宫位制无定义，改用波菲利制',
    '極圈內此宮位制無定義，改用波菲利制',
    'this system is undefined inside the polar circle; Porphyry is used',
  ],
  ephemeris: ['星历', '星曆', 'Ephemeris'],
  notComputed: ['未计算', '未計算', 'Not computed'],
  orbs: ['容许度', '容許度', 'Orbs'],
  preset: ['预设', '預設', 'preset'],
  moieties: [
    '各天体容许度（两者半值相加）',
    '各天體容許度（兩者半值相加）',
    'Orb per body (half of each, added)',
  ],
  nodeKind: ['月交点', '月交點', 'Lunar nodes'],
  true: ['真', '真', 'true'],
  mean: ['平均', '平均', 'mean'],
  lilithKind: ['黑月莉莉丝', '黑月莉莉絲', 'Lilith'],
  osculating: ['真（密切）', '真（密切）', 'true (osculating)'],
  lots: ['阿拉伯点（Lots）', '阿拉伯點（Lots）', 'Lots'],
  lotSet: ['点组', '點組', 'Lot set'],
  sect: ['日夜判定', '日夜判定', 'Day or night'],
  day: ['日间', '日間', 'day'],
  night: ['夜间', '夜間', 'night'],
  lot: ['点', '點', 'Lot'],
  formula: ['公式', '公式', 'Formula'],
  notShown: [
    '星盘未显示所需的天体或轴点',
    '星盤未顯示所需的天體或軸點',
    'a body or angle it needs is not shown in this chart',
  ],
  patterns: ['相位格局', '相位格局', 'Aspect patterns'],
  pattern: ['格局', '格局', 'Pattern'],
  members: ['成员', '成員', 'Bodies'],
  notSearched: ['未搜索', '未搜尋', 'Not searched'],
  aspectNotInUse: ['相位未启用', '相位未啟用', 'aspect not in use'],
  parallels: ['赤纬平行', '赤緯平行', 'Declination parallels'],
  decl: ['赤纬', '赤緯', 'Declination'],
  oob: ['越界', '越界', 'Out of bounds'],
  yes: ['是', '是', 'yes'],
  kind: ['类型', '類型', 'Kind'],
  parallel: ['平行', '平行', 'parallel'],
  contraparallel: ['反平行', '反平行', 'contraparallel'],
  obliquity: ['平黄赤交角（当日）', '平黃赤交角（當日）', 'Mean obliquity of date'],
  packNote: ['数据包说明', '資料包說明', 'Pack note'],
  fixedStars: ['恒星', '恆星', 'Fixed stars'],
  starSet: ['恒星组', '恆星組', 'Star set'],
  star: ['恒星', '恆星', 'Star'],
  lat: ['黄纬', '黃緯', 'Latitude'],
  magV: ['星等（V）', '星等（V）', 'Magnitude (V)'],
  magClass: ['星等级', '星等級', 'Class'],
  diff: ['黄经差', '黃經差', 'Difference'],
  starOrbs: ['容许度（按星等级）', '容許度（按星等級）', 'Orb by magnitude class'],
  degraded: [
    '瑞士星历未能载入：宫位、月交点及其余天体未计算',
    '瑞士星曆未能載入：宮位、月交點及其餘天體未計算',
    'The Swiss Ephemeris could not be loaded: houses, nodes and the other extra bodies are not computed',
  ],
} as const satisfies Record<string, Term>;

const offsetOf = (ts: string) => /(Z|[+-]\d{2}:\d{2})$/.exec(ts)?.[1] ?? '';

const dms = (degree: number) => {
  const h = Math.round(degree * 100);
  return `${Math.floor(h / 100)}°${String(Math.floor(((h % 100) * 60) / 100)).padStart(2, '0')}′`;
};

/** The prompt variables `{{western.natal}}` and `{{western.transits}}` (ADR-0047): Markdown without a footer. */
export interface WesternVariables {
  /** The natal positions and aspects, or the line saying why they are not computed; the frame note ends it. */
  natal: string;
  /** The transiting positions, then the transit-to-natal aspects when a natal chart exists; the frame note ends it. */
  transits: string;
  /** The extra natal blocks (SPEC §12.4): the section of a block, with the frame note, present only while the block is on. `natal` never holds them. */
  lots?: string;
  patterns?: string;
  parallels?: string;
  fixed_stars?: string;
}

function westernSections(p: WesternPayload, locale: string) {
  const lang = langOf(locale);
  const t = (term: Term) => term[lang];
  // A name is one plain line whatever the payload holds (a stored payload is data): no line break to forge a heading, no `|`.
  const clean = (x: string | undefined) =>
    x?.replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ').replaceAll('|', '/');
  const pick = (names: Names | undefined): string | undefined => {
    if (!names) return undefined;
    if (lang === 0) return clean(names['zh-CN'] ?? names.zh ?? names.en);
    if (lang === 1) {
      const zh = names['zh-CN'] ?? names.zh;
      return clean(names['zh-TW'] ?? (zh ? forLocale(locale, zh) : names.en));
    }
    return clean(names.en ?? Object.values(names)[0]);
  };
  const dflt = DEFAULT_WESTERN_DATA;
  // The pack's names travel in the payload (`labels`); an older payload falls back to the built-in names.
  const body = (id: string) =>
    pick(p.labels?.bodies[id] ?? dflt.bodies.find((b) => b.id === id)?.names) ?? id;
  const aspect = (id: string) =>
    pick(p.labels?.aspects[id] ?? dflt.aspects.find((a) => a.id === id)?.names) ?? id;
  const sign = (s: ZodiacSign) =>
    lang === 0 ? SIGN_ZH[s] : lang === 1 ? SIGN_TW[s] : s.charAt(0).toUpperCase() + s.slice(1);
  const head = (cols: readonly string[]) => [
    `| ${cols.join(' | ')} |`,
    `|${'---|'.repeat(cols.length)}`,
  ];
  const table = (rows: readonly BodyPosition[], houseKey?: 'house' | 'natal_house') => {
    const withHouse = houseKey !== undefined && rows.some((r) => r[houseKey] !== undefined);
    return [
      ...head(
        [t(T.body), t(T.sign), t(T.pos), t(T.lon), t(T.motion)].concat(
          withHouse ? [t(houseKey === 'house' ? T.house : T.natalHouse)] : [],
        ),
      ),
      ...rows.map((r) => {
        const cells = [
          body(r.body),
          sign(r.sign),
          dms(r.degree),
          `${r.longitude.toFixed(2)}°`,
          r.retrograde ? t(T.retro) : t(T.direct),
        ];
        if (withHouse) cells.push(String(r[houseKey] ?? ''));
        return `| ${cells.join(' | ')} |`;
      }),
    ];
  };
  const anglesTable = (rows: readonly BodyPosition[]) => [
    ...head([t(T.angles), t(T.sign), t(T.pos), t(T.lon), t(T.house)]),
    ...rows.map(
      (r) =>
        `| ${body(r.body)} | ${sign(r.sign)} | ${dms(r.degree)} | ${r.longitude.toFixed(2)}° | ${r.house ?? ''} |`,
    ),
  ];
  const housesTable = (h: Extract<WesternHouses, { status: 'ok' }>) => [
    ...head([t(T.house), t(T.sign), t(T.pos), t(T.lon)]),
    ...h.cusps.map(
      (c) => `| ${c.house} | ${sign(c.sign)} | ${dms(c.degree)} | ${c.longitude.toFixed(2)}° |`,
    ),
  ];
  const aspectTable = (rows: readonly WesternAspect[], first: Term, second: Term) => [
    ...head([t(first), t(T.aspects), t(second), t(T.orb)]),
    ...(rows.length
      ? rows.map(
          (r) => `| ${body(r.a)} | ${aspect(r.aspect)} | ${body(r.b)} | ${r.orb.toFixed(2)}° |`,
        )
      : [`| ${t(T.none)} | | | |`]),
  ];
  const missingLine = (xs: readonly { id: string; reason: Missing }[]) =>
    xs.length
      ? [
          '',
          `- ${t(T.notComputed)}: ${xs.map((x) => `${body(x.id)} (${t(REASON[x.reason] ?? REASON.error)})`).join('; ')}`,
        ]
      : [];

  const transit: string[] = [
    `### ${t(T.transits)}`,
    '',
    `- ${t(T.at)}: ${displayMinute(p.as_of)} (${offsetOf(p.as_of)})`,
    '',
    ...table(p.transit, 'natal_house'),
    ...missingLine(p.transit_unavailable ?? []),
  ];
  const natal: string[] = [];
  const t2n: string[] = [];
  const lots: string[] = [];
  const patterns: string[] = [];
  const parallels: string[] = [];
  const fixedStars: string[] = [];
  if (p.natal?.status === 'ok') {
    const n = p.natal;
    natal.push(
      `### ${t(T.natal)}`,
      '',
      `- ${t(T.born)}: ${displayMinute(n.at)} (${offsetOf(n.at)})${n.approximate_time ? ` — ${t(T.approx)}` : ''}`,
      '',
      ...table(n.bodies, 'house'),
      ...missingLine(n.unavailable ?? []),
    );
    const h = n.houses;
    if (h?.status === 'ok') {
      natal.push(
        '',
        ...(n.angles?.length ? [...anglesTable(n.angles), ''] : []),
        ...housesTable(h),
      );
    } else if (h)
      natal.push(
        '',
        `- ${t(T.houses)} / ${t(T.angles)}: ${t(T.notComputed)} (${t(REASON[h.reason] ?? REASON.error)})`,
      );
    natal.push('', ...aspectTable(n.aspects, T.body, T.body));
    if (p.transit_to_natal)
      t2n.push(
        `### ${t(T.t2n)}`,
        '',
        ...aspectTable(p.transit_to_natal, T.transiting, T.natalBody),
      );
    // The extra blocks: one section each, only while the block is on (the payload has the key only then).
    const reasonOf = (r: LotMissing) =>
      r === 'operand_not_shown' ? t(T.notShown) : t(REASON[r] ?? REASON.error);
    const note = (src: string) => (src ? ['', `- ${t(T.packNote)}: ${clean(src)}`] : []);
    const noneRow = (cols: number) => `| ${t(T.none)} |${' |'.repeat(cols - 1)}`;
    if (n.lots) {
      const l = n.lots;
      const lotName = (id: string) => pick(p.labels?.lots?.[id]) ?? id;
      const operand = (id: string) => (p.labels?.lots?.[id] ? lotName(id) : body(id));
      lots.push(`### ${t(T.lots)}`, '');
      if (l.status !== 'ok') lots.push(`- ${t(T.notComputed)} (${reasonOf(l.reason)})`);
      else
        lots.push(
          `- ${t(T.lotSet)}: ${pick(p.labels?.lot_set) ?? l.lot_set}`,
          `- ${t(T.sect)}: ${t(l.sect.chart === 'day' ? T.day : T.night)} (${pick(p.labels?.sect_rule) ?? l.sect.rule})`,
          '',
          ...head([t(T.lot), t(T.formula), t(T.sign), t(T.pos), t(T.lon), t(T.house)]),
          ...(l.lots.length
            ? l.lots.map(
                (x) =>
                  `| ${lotName(x.lot)} | ${operand(x.plus)} + ${operand(x.add)} - ${operand(x.subtract)} | ${sign(x.sign)} | ${dms(x.degree)} | ${x.longitude.toFixed(2)}° | ${x.house} |`,
              )
            : [noneRow(6)]),
          ...(l.unavailable.length
            ? [
                '',
                `- ${t(T.notComputed)}: ${l.unavailable.map((x) => `${lotName(x.id)} (${reasonOf(x.reason)})`).join('; ')}`,
              ]
            : []),
          ...note(l.source),
        );
    }
    if (n.patterns) {
      const q = n.patterns;
      const name = (id: string) => pick(p.labels?.patterns?.[id]) ?? id;
      patterns.push(`### ${t(T.patterns)}`, '');
      if (q.status !== 'ok') patterns.push(`- ${t(T.notComputed)} (${reasonOf(q.reason)})`);
      else
        patterns.push(
          ...head([t(T.pattern), t(T.members), t(T.aspects)]),
          ...(q.found.length
            ? q.found.map(
                (x) =>
                  `| ${name(x.pattern)} | ${x.bodies.map(body).join(', ')} | ${
                    x.sign
                      ? sign(x.sign)
                      : x.aspects
                          .map(
                            (a) =>
                              `${body(a.a)} ${aspect(a.aspect)} ${body(a.b)} ${a.orb.toFixed(2)}°`,
                          )
                          .join('; ')
                  } |`,
              )
            : [noneRow(3)]),
          ...(q.not_searched.length
            ? [
                '',
                `- ${t(T.notSearched)}: ${q.not_searched.map((x) => `${name(x.pattern)} (${t(T.aspectNotInUse)}: ${x.aspects.map(aspect).join(', ')})`).join('; ')}`,
              ]
            : []),
          ...note(q.source),
        );
    }
    if (n.parallels) {
      const r = n.parallels;
      const signed = (d: number) => `${d < 0 ? '-' : '+'}${Math.abs(d).toFixed(2)}°`;
      parallels.push(`### ${t(T.parallels)}`, '');
      if (r.status !== 'ok') parallels.push(`- ${t(T.notComputed)} (${reasonOf(r.reason)})`);
      else
        parallels.push(
          `- ${t(T.orb)}: ${r.orb.toFixed(2)}°`,
          `- ${t(T.obliquity)}: ${r.obliquity.toFixed(4)}°`,
          '',
          ...head([t(T.body), t(T.decl), t(T.oob)]),
          ...(r.declinations.length
            ? r.declinations.map(
                (x) =>
                  `| ${body(x.body)} | ${signed(x.declination)} | ${x.out_of_bounds ? t(T.yes) : ''} |`,
              )
            : [noneRow(3)]),
          '',
          ...head([t(T.body), t(T.kind), t(T.body), t(T.orb)]),
          ...(r.pairs.length
            ? r.pairs.map(
                (x) =>
                  `| ${body(x.a)} | ${t(x.kind === 'parallel' ? T.parallel : T.contraparallel)} | ${body(x.b)} | ${x.orb.toFixed(2)}° |`,
              )
            : [noneRow(4)]),
          ...missingLine(r.unavailable),
          ...note(r.source),
        );
    }
    if (n.fixed_stars) {
      const f = n.fixed_stars;
      const starName = (id: string) => pick(p.labels?.stars?.[id]) ?? id;
      const signed = (d: number) => `${d < 0 ? '-' : '+'}${Math.abs(d).toFixed(2)}°`;
      fixedStars.push(`### ${t(T.fixedStars)}`, '');
      if (f.status !== 'ok') fixedStars.push(`- ${t(T.notComputed)} (${reasonOf(f.reason)})`);
      else
        fixedStars.push(
          `- ${t(T.starSet)}: ${pick(p.labels?.star_set) ?? f.star_set}`,
          `- ${t(T.starOrbs)}: ${Object.entries(f.orbs)
            .sort(([a], [b]) => Number(a) - Number(b))
            .map(([k, v]) => `${k}: ${v.toFixed(2)}°`)
            .join(', ')}`,
          '',
          ...head([
            t(T.star),
            t(T.sign),
            t(T.lon),
            t(T.lat),
            t(T.magV),
            t(T.magClass),
            t(T.body),
            t(T.diff),
          ]),
          ...(f.conjunctions.length
            ? f.conjunctions.map(
                (x) =>
                  `| ${starName(x.star)} | ${sign(x.sign)} | ${x.longitude.toFixed(2)}° | ${signed(x.latitude)} | ${x.mag.toFixed(2)} | ${x.magnitude_class} | ${body(x.body)} | ${signed(x.difference)} |`,
              )
            : [noneRow(8)]),
          ...(f.unavailable.length
            ? [
                '',
                `- ${t(T.notComputed)}: ${f.unavailable.map((x) => `${starName(x.id)} (${reasonOf(x.reason)})`).join('; ')}`,
              ]
            : []),
          ...note(f.source),
        );
    }
  } else if (p.natal) natal.push(`- ${t(T.noTime)}`);

  const o = p.options;
  const foot: string[] = [];
  if (o.zodiac === 'sidereal' && o.ayanamsa) {
    const deg = o.ayanamsa_degrees;
    foot.push(
      `- ${t(T.sidereal)}; ${t(T.ayanamsa)}: ${AYANAMSA[o.ayanamsa][lang]}${deg ? ` ${dms(deg.as_of)}${deg.natal === null ? '' : ` / ${dms(deg.natal)}`}` : ''}`,
    );
  } else foot.push(`- ${t(T.tropical)}`);
  if (p.natal?.status === 'ok') {
    const h = p.natal.houses;
    if (h?.status === 'ok')
      foot.push(
        `- ${t(T.system)}: ${HOUSE_SYSTEM[h.used][lang]}${h.fallback ? ` (${HOUSE_SYSTEM[h.system][lang]}: ${t(T.fallback)})` : ''}`,
      );
  }
  const all = [...p.transit, ...(p.natal?.status === 'ok' ? p.natal.bodies : [])];
  const has = (id: string) => all.some((b) => b.body === id);
  const kinds = [
    has('north_node') ? `${t(T.nodeKind)}: ${t(o.node === 'mean' ? T.mean : T.true)}` : '',
    has('lilith') ? `${t(T.lilithKind)}: ${t(o.lilith === 'mean' ? T.mean : T.osculating)}` : '',
  ].filter(Boolean);
  if (kinds.length) foot.push(`- ${kinds.join('; ')}`);
  if (p.ephemeris)
    foot.push(
      `- ${t(T.ephemeris)}: ${p.ephemeris.backend} ${p.ephemeris.version} (${p.ephemeris.modes.length ? p.ephemeris.modes.join(', ') : p.ephemeris.data}${p.ephemeris.files?.length ? `; ${p.ephemeris.files.join(', ')}` : ''})`,
    );
  if (p.ephemeris?.degraded) foot.push(`- ${t(T.degraded)} (${p.ephemeris.degraded.reason})`);
  const presetName = pick(p.labels?.preset) ?? o.orb_preset;
  foot.push(
    o.body_orbs
      ? `- ${t(T.orbs)} (${presetName}): ${t(T.moieties)}: ${Object.entries(o.body_orbs)
          .map(([k, v]) => `${k === 'default' ? '*' : body(k)} ${v}°`)
          .join(', ')}`
      : `- ${t(T.orbs)}${presetName ? ` (${presetName})` : ''}: ${Object.entries(o.orbs)
          .map(([k, v]) => `${aspect(k)} ${v}°`)
          .join(', ')}`,
  );
  return {
    transit,
    natal,
    lots,
    patterns,
    parallels,
    fixedStars,
    t2n,
    foot,
    pick,
    body,
    sign,
    approx: t(T.approx),
  };
}

/**
 * What the Western timing render reuses (SPEC §12.11): the tables of the `natal` half without its heading and its "Born" line, the frame
 * notes, the approximate-time note, and the name helpers of the locale. Nothing of the existing render changes.
 */
export function westernChartParts(p: WesternPayload, locale: string) {
  const { natal, foot, pick, body, sign, approx } = westernSections(p, locale);
  return { chart: natal.slice(4), foot, pick, body, sign, approx };
}

export function westernVariables(p: WesternPayload, locale: string): WesternVariables {
  const { transit, natal, lots, patterns, parallels, fixedStars, t2n, foot } = westernSections(
    p,
    locale,
  );
  const join = (...parts: readonly (readonly string[])[]) =>
    parts
      .filter((x) => x.length)
      .map((x) => x.join('\n'))
      .join('\n\n');
  return {
    natal: join(natal, foot),
    transits: join(transit, t2n, foot),
    ...(lots.length && { lots: join(lots, foot) }),
    ...(patterns.length && { patterns: join(patterns, foot) }),
    ...(parallels.length && { parallels: join(parallels, foot) }),
    ...(fixedStars.length && { fixed_stars: join(fixedStars, foot) }),
  };
}

export function renderWesternBody(p: WesternPayload, locale: string): string {
  const { transit, natal, lots, patterns, parallels, fixedStars, t2n, foot } = westernSections(
    p,
    locale,
  );
  return [transit, natal, lots, patterns, parallels, fixedStars, t2n, foot]
    .filter((x) => x.length)
    .map((x) => x.join('\n'))
    .join('\n\n');
}
