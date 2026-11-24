// The Mesoamerican calendar arithmetic (SPEC §12.9) against published day counts and against an independent path.
// PUBLISHED values (cited per row, docs/handoffs/mm-3a-status.md section 4.1) are the only confirmed ones. Every other
// civil-date row is COMPUTED ON TWO INDEPENDENT PATHS (the status file's scripts and `walk` below) and is NOT a
// published value; the tests say so and must not be read as a confirmation.
import { describe, expect, it } from 'vitest';
import { ChartError } from './chart.js';
import {
  aztecDay,
  checkDateRange,
  haab,
  jdnOf,
  longCount,
  lordOfNight,
  thirteenDayGroup,
  tzolkin,
  yearBearer,
} from './mesoamerican-calendar.js';

const MAYA = [
  'Imix',
  "Ik'",
  "Ak'bal",
  "K'an",
  'Chikchan',
  'Kimi',
  "Manik'",
  'Lamat',
  'Muluk',
  'Ok',
  'Chuwen',
  'Eb',
  'Ben',
  'Ix',
  'Men',
  'Kib',
  'Kaban',
  "Etz'nab",
  'Kawak',
  'Ajaw',
];
const NAHUATL = [
  'Cipactli',
  'Ehecatl',
  'Calli',
  'Cuetzpalin',
  'Coatl',
  'Miquiztli',
  'Mazatl',
  'Tochtli',
  'Atl',
  'Itzcuintli',
  'Ozomatli',
  'Malinalli',
  'Acatl',
  'Ocelotl',
  'Cuauhtli',
  'Cozcacuauhtli',
  'Ollin',
  'Tecpatl',
  'Quiyahuitl',
  'Xochitl',
];
const HAAB = [
  'Pop',
  'Wo',
  'Sip',
  "Sotz'",
  'Sek',
  'Xul',
  "Yaxk'in",
  'Mol',
  "Ch'en",
  'Yax',
  'Sak',
  'Keh',
  'Mak',
  "K'ank'in",
  'Muwan',
  'Pax',
  "K'ayab",
  "Kumk'u",
  'Wayeb',
];

const date = (iso: string) => {
  const [y = 0, m = 0, d = 0] = iso.split('-').map(Number);
  return { y, m, d };
};
const jdnOfIso = (iso: string) => jdnOf(date(iso));
/** The Long Count as text, from the counts. */
const lc = (n: number) => Object.values(longCount(n)).join('.');
const lcToN = (s: string) => {
  const [b = 0, k = 0, t = 0, w = 0, d = 0] = s.split('.').map(Number);
  return b * 144_000 + k * 7_200 + t * 360 + w * 20 + d;
};
const cr = (n: number) => {
  const t = tzolkin(n);
  const h = haab(n);
  return `${t.number} ${MAYA[t.sign]} ${h.day} ${HAAB[h.month]}`;
};
const day = (d: { number: number; sign: number }) => `${d.number} ${MAYA[d.sign]}`;
const group = (n: number) => {
  const g = thirteenDayGroup(n);
  return `${g.index} ${MAYA[g.first_sign]}`;
};
const bearers = (n: number) => [0, 1, 2].map((k) => day(yearBearer(n, k))).join(' / ');

describe('the day number', () => {
  it('JDN: the standard anchors', () => {
    expect(jdnOfIso('1970-01-01')).toBe(2_440_588);
    expect(jdnOfIso('2000-01-01')).toBe(2_451_545);
    expect(jdnOfIso('1582-10-15')).toBe(2_299_161); // 1582-10-04 Julian is 2,299,160 (the day before)
    expect(jdnOf({ y: -3113, m: 8, d: 11 })).toBe(584_283); // 11 Aug 3114 BCE, proleptic Gregorian, NMAI
  });

  it('agrees with epoch days + 2,440,588 on every day from 1582-10-15 to 2400-12-31', () => {
    let epoch = Date.UTC(1582, 9, 15) / 86_400_000;
    const last = Date.UTC(2400, 11, 31) / 86_400_000;
    for (; epoch <= last; epoch++) {
      const d = new Date(epoch * 86_400_000);
      const got = jdnOf({ y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() });
      if (got !== epoch + 2_440_588) throw new Error(`JDN differs on epoch day ${epoch}`);
    }
  });
});

describe('PUBLISHED values at the level of the day number (not provider inputs)', () => {
  it("13.0.0.0.0 under 584283 is 2012-12-21, 4 Ajaw 3 K'ank'in (Smithsonian NMAI, The Maya Calendar System)", () => {
    const n = jdnOfIso('2012-12-21') - 584_283;
    expect(jdnOfIso('2012-12-21')).toBe(2_456_283);
    expect(n).toBe(1_872_000);
    expect(lc(n)).toBe('13.0.0.0.0');
    expect(cr(n)).toBe("4 Ajaw 3 K'ank'in");
    expect(lordOfNight(n)).toBe(9); // KH: the rule n mod 9, 0 = G9
  });

  it("0.0.0.0.0 is 4 Ajaw 8 Kumk'u (NMAI, Kennett et al. 2013)", () => {
    expect(lc(0)).toBe('0.0.0.0.0');
    expect(cr(0)).toBe("4 Ajaw 8 Kumk'u");
  });

  it('14.0.0.0.0 is 2407-03-26 and 1.0.0.0.0.0 is 4772-10-13 (JDN 3,464,283), under 584283', () => {
    expect(jdnOf({ y: 2407, m: 3, d: 26 }) - 584_283).toBe(lcToN('14.0.0.0.0'));
    expect(jdnOf({ y: 4772, m: 10, d: 13 })).toBe(3_464_283);
    expect(lc(2_880_000)).toBe('20.0.0.0.0'); // the linear count has no 1.0.0.0.0.0 place; it keeps counting
  });

  it('9.13.3.7.18 is 1,390,838 days (JDN 1,975,121 = 6 Aug 695, Kennett et al.); 9.15.6.14.6 is 1,406,446 (KH)', () => {
    expect(lcToN('9.13.3.7.18')).toBe(1_390_838);
    expect(lc(1_390_838)).toBe('9.13.3.7.18');
    expect(jdnOf({ y: 695, m: 8, d: 6 }) - 584_283).toBe(1_390_838);
    expect(lcToN('9.15.6.14.6')).toBe(1_406_446);
    expect(lc(1_406_446)).toBe('9.15.6.14.6');
    expect(1_406_446 + 584_285).toBe(1_990_731);
  });

  it("Martin and Skidmore 2012: 11.16.13.16.4 is 12 K'an 2 Pop; 9.17.19.13.16 is 5 Kib 14 Ch'en", () => {
    expect(lcToN('11.16.13.16.4')).toBe(1_704_204);
    expect(cr(1_704_204)).toBe("12 K'an 2 Pop");
    // 16 July 1553 Julian is JDN 2,288,488: the difference is 584,284 (the constant sits between 584283 and 584285).
    expect(2_288_488 - 1_704_204).toBe(584_284);
    expect(lcToN('9.17.19.13.16')).toBe(1_425_516);
    expect(cr(1_425_516)).toBe("5 Kib 14 Ch'en");
    expect(2_009_802 - 1_425_516).toBe(584_286); // the Poco Uinic eclipse
  });

  it("Stuart 2004: four New Year records, each on 0 Pop (1 Ik', 3 Kaban, 3 Eb, 6 Eb)", () => {
    for (const [l, want] of [
      ['9.14.14.7.2', "1 Ik' 0 Pop"],
      ['9.18.2.5.17', '3 Kaban 0 Pop'],
      ['9.17.9.2.12', '3 Eb 0 Pop'],
      ['9.15.12.11.12', '6 Eb 0 Pop'],
    ] as const)
      expect(cr(lcToN(l))).toBe(want);
  });

  it("Kettunen and Helmke 2020 appendix: 9.9.0.0.0 is 3 Ajaw 3 Sotz' G9; the next day 4 Imix 4 Sotz' G1; 9.9.0.0.17 is 7 Kaban 0 Sek G8", () => {
    for (const [l, want, g] of [
      ['9.9.0.0.0', "3 Ajaw 3 Sotz'", 9],
      ['9.9.0.0.1', "4 Imix 4 Sotz'", 1],
      ['9.9.0.0.17', '7 Kaban 0 Sek', 8],
    ] as const) {
      expect(cr(lcToN(l))).toBe(want);
      expect(lordOfNight(lcToN(l))).toBe(g);
    }
  });

  it('Caso: 1 Coatl is 13 August 1521 (Julian, JDN 2,276,828), so 8 November 1519 (JDN 2,276,184) is 7 Cipactli, and under 584283 the Maya day is 1 Chikchan', () => {
    const caso = { anchor: { jdn: 2_276_828, number: 1, sign: 4 } } as const;
    const a = aztecDay(2_276_828, 2_276_828 - 584_283, caso);
    expect(`${a.number} ${NAHUATL[a.sign]}`).toBe('1 Coatl');
    const b = aztecDay(2_276_184, 2_276_184 - 584_283, caso);
    expect(`${b.number} ${NAHUATL[b.sign]}`).toBe('7 Cipactli');
    expect(cr(2_276_828 - 584_283)).toMatch(/^1 Chikchan /);
    // `follow: tzolkin` equals the Caso day under 584283 (Caso quoting Thompson) and moves with the constant.
    const f = aztecDay(2_276_828, 2_276_828 - 584_283, { follow: 'tzolkin' });
    expect(`${f.number} ${NAHUATL[f.sign]}`).toBe('1 Coatl');
    const g = aztecDay(2_276_828, 2_276_828 - 584_285, { follow: 'tzolkin' });
    expect(`${g.number} ${NAHUATL[g.sign]}`).not.toBe('1 Coatl');
  });
});

// ---- the second path: epoch days for the JDN, then single day steps from the published anchor ----

interface State {
  num: number;
  sign: number;
  hpos: number;
  lc: [number, number, number, number, number];
  lord: number;
}
/** 13.0.0.0.0 = 4 Ajaw 3 K'ank'in (Haab position 13 * 20 + 3), lord G9; it is the same day count under every constant. */
const ANCHOR: State = { num: 4, sign: 19, hpos: 263, lc: [13, 0, 0, 0, 0], lord: 9 };
const ANCHOR_N = 1_872_000;
function step(s: State, dir: 1 | -1): State {
  const lcn = [...s.lc] as State['lc'];
  const carry = [20, 18, 20, 20]; // kin, winal, tun, katun roll over; the baktun does not
  for (let i = 4; i >= 0; i--) {
    lcn[i] = (lcn[i] ?? 0) + dir;
    const base = carry[4 - i];
    if (base === undefined) break;
    if (lcn[i] === base) lcn[i] = 0;
    else if ((lcn[i] ?? 0) < 0) lcn[i] = base - 1;
    else break;
  }
  return {
    num: dir === 1 ? (s.num % 13) + 1 : s.num === 1 ? 13 : s.num - 1,
    sign: (s.sign + dir + 20) % 20,
    hpos: (s.hpos + dir + 365) % 365,
    lc: lcn,
    lord: dir === 1 ? (s.lord % 9) + 1 : s.lord === 1 ? 9 : s.lord - 1,
  };
}
function walk(iso: string, constant: number) {
  const anchorJdn = constant + ANCHOR_N;
  const [y = 0, m = 0, d = 0] = iso.split('-').map(Number);
  const jdn = Date.UTC(y, m - 1, d) / 86_400_000 + 2_440_588;
  const dir = jdn >= anchorJdn ? 1 : -1;
  let s = ANCHOR;
  for (let i = 0; i < Math.abs(jdn - anchorJdn); i++) s = step(s, dir);
  return { s, jdn };
}
/** The group is found by walking back to the day numbered 1, and its place by the first-sign sequence 13 j mod 20. */
function walkGroup(s: State) {
  let back = 0;
  let x = s;
  while (x.num !== 1) {
    x = step(x, -1);
    back++;
  }
  const j = Array.from({ length: 20 }, (_, i) => i).find((i) => (13 * i) % 20 === x.sign) ?? -1;
  return { index: j + 1, first_sign: x.sign, day: back + 1 };
}
function walkBearer(s: State, offset: number) {
  let x = s;
  while (x.hpos !== offset) x = step(x, -1);
  return x;
}
const walkText = (s: State) =>
  `${s.num} ${MAYA[s.sign]} ${s.hpos < 360 ? s.hpos % 20 : s.hpos - 360} ${HAAB[Math.floor(s.hpos / 20)]}`;

const ROWS_583: [string, string, string, string, number, string][] = [
  // date, Long Count, Calendar Round, group, lord, bearers 0 / +1 / +2
  ['1582-10-15', '11.18.3.9.18', "13 Etz'nab 11 Sek", '6 Kimi', 9, "13 Manik' / 1 Lamat / 2 Muluk"],
  ['1600-02-29', '11.19.1.3.4', "2 K'an 12 Keh", "15 Ak'bal", 1, '4 Eb / 5 Ben / 6 Ix'],
  ['1900-02-28', '12.14.5.9.16', '10 Kib 4 Pax', "3 Manik'", 7, '5 Eb / 6 Ben / 7 Ix'],
  ['1900-03-01', '12.14.5.9.17', '11 Kaban 5 Pax', "3 Manik'", 8, '5 Eb / 6 Ben / 7 Ix'],
  [
    '1970-01-01',
    '12.17.16.7.5',
    "13 Chikchan 3 K'ank'in",
    '5 Ben',
    1,
    "10 Ik' / 11 Ak'bal / 12 K'an",
  ],
  ['2000-01-01', '12.19.6.15.2', "11 Ik' 10 K'ank'in", '8 Eb', 5, '1 Eb / 2 Ben / 3 Ix'],
  ['2000-02-29', '12.19.7.0.1', "5 Imix 9 K'ayab", '13 Kaban', 1, '1 Eb / 2 Ben / 3 Ix'],
  ['2012-12-21', '13.0.0.0.0', "4 Ajaw 3 K'ank'in", '13 Kaban', 9, "1 Kaban / 2 Etz'nab / 3 Kawak"],
  ['2012-12-22', '13.0.0.0.1', "5 Imix 4 K'ank'in", '13 Kaban', 1, "1 Kaban / 2 Etz'nab / 3 Kawak"],
  ['2024-02-29', '13.0.11.6.7', "9 Manik' 15 K'ayab", '7 Kawak', 1, '12 Eb / 13 Ben / 1 Ix'],
  ['2026-11-24', '13.0.14.2.6', '7 Kimi 19 Keh', '4 Ajaw', 1, "2 Manik' / 3 Lamat / 4 Muluk"],
  ['2100-02-28', '13.4.8.8.5', "12 Chikchan 13 Kumk'u", '2 Ix', 3, '10 Eb / 11 Ben / 12 Ix'],
  ['2100-03-01', '13.4.8.8.6', "13 Kimi 14 Kumk'u", '2 Ix', 4, '10 Eb / 11 Ben / 12 Ix'],
  ['2400-12-31', '13.19.13.12.4', "2 K'an 2 Pop", "15 Ak'bal", 1, "13 Ik' / 1 Ak'bal / 2 K'an"],
];

describe('civil dates under 584283: COMPUTED ON TWO INDEPENDENT PATHS, not published (except 2012-12-21)', () => {
  for (const [iso, longc, round, grp, lord, bear] of ROWS_583)
    it(`${iso}`, () => {
      const n = jdnOfIso(iso) - 584_283;
      // path 1: the arithmetic under test, against the literals of the status file's table 4.2
      expect(lc(n)).toBe(longc);
      expect(cr(n)).toBe(round);
      expect(group(n)).toBe(grp);
      expect(`G${lordOfNight(n)}`).toBe(`G${lord}`);
      expect(bearers(n)).toBe(bear);
      // path 2: epoch days and single day steps from the anchor, nothing shared with the module
      const { s } = walk(iso, 584_283);
      expect(s.lc.join('.')).toBe(longc);
      expect(walkText(s)).toBe(round);
      expect(s.lord).toBe(lord);
      const g = walkGroup(s);
      expect(`${g.index} ${MAYA[g.first_sign]}`).toBe(grp);
      expect(g.day).toBe(thirteenDayGroup(n).day);
      expect(
        [0, 1, 2].map((k) => `${walkBearer(s, k).num} ${MAYA[walkBearer(s, k).sign]}`).join(' / '),
      ).toBe(bear);
    });

  it("the year-start boundary: the +1 and +2 bearers stay the previous year's until their own position (2012-04-01 to 04-04)", () => {
    const rows: [string, string, string][] = [
      ['2012-04-01', '13 Kib 4 Wayeb', '13 Eb / 1 Ben / 2 Ix'],
      ['2012-04-02', '1 Kaban 0 Pop', '1 Kaban / 1 Ben / 2 Ix'],
      ['2012-04-03', "2 Etz'nab 1 Pop", "1 Kaban / 2 Etz'nab / 2 Ix"],
      ['2012-04-04', '3 Kawak 2 Pop', "1 Kaban / 2 Etz'nab / 3 Kawak"],
    ];
    for (const [iso, round, bear] of rows) {
      const n = jdnOfIso(iso) - 584_283;
      expect(cr(n)).toBe(round);
      expect(bearers(n)).toBe(bear);
      const { s } = walk(iso, 584_283);
      expect(
        [0, 1, 2].map((k) => `${walkBearer(s, k).num} ${MAYA[walkBearer(s, k).sign]}`).join(' / '),
      ).toBe(bear);
    }
  });
});

describe('civil dates under 584285 (COMPUTED ON TWO INDEPENDENT PATHS, not published)', () => {
  const rows: [string, string, string, number][] = [
    ['1582-10-15', '11.18.3.9.16', '11 Kib 9 Sek', 7],
    ['1600-02-29', '11.19.1.3.2', "13 Ik' 10 Keh", 8],
    ['1900-02-28', '12.14.5.9.14', '8 Ix 2 Pax', 5],
    ['1900-03-01', '12.14.5.9.15', '9 Men 3 Pax', 6],
    ['1970-01-01', '12.17.16.7.3', "11 Ak'bal 1 K'ank'in", 8],
    ['2000-01-01', '12.19.6.15.0', "9 Ajaw 8 K'ank'in", 3],
    ['2000-02-29', '12.19.6.17.19', "3 Kawak 7 K'ayab", 8],
    ['2012-12-21', '12.19.19.17.18', "2 Etz'nab 1 K'ank'in", 7],
    ['2012-12-23', '13.0.0.0.0', "4 Ajaw 3 K'ank'in", 9],
    ['2024-02-29', '13.0.11.6.5', "7 Chikchan 13 K'ayab", 8],
    ['2026-11-24', '13.0.14.2.4', "5 K'an 17 Keh", 8],
    ['2100-02-28', '13.4.8.8.3', "10 Ak'bal 11 Kumk'u", 1],
    ['2100-03-01', '13.4.8.8.4', "11 K'an 12 Kumk'u", 2],
    ['2400-12-31', '13.19.13.12.2', "13 Ik' 0 Pop", 8],
  ];
  for (const [iso, longc, round, lord] of rows)
    it(`${iso}`, () => {
      const n = jdnOfIso(iso) - 584_285;
      expect(lc(n)).toBe(longc);
      expect(cr(n)).toBe(round);
      expect(lordOfNight(n)).toBe(lord);
      const { s } = walk(iso, 584_285);
      expect(s.lc.join('.')).toBe(longc);
      expect(walkText(s)).toBe(round);
      expect(s.lord).toBe(lord);
    });

  it("the constant moves the bearer of a civil date: 1583-07-16 is 1 Eb under 584283 and 13 Manik' under 584285", () => {
    const iso = '1583-07-16';
    expect(day(yearBearer(jdnOfIso(iso) - 584_283, 0))).toBe('1 Eb');
    expect(day(yearBearer(jdnOfIso(iso) - 584_285, 0))).toBe("13 Manik'");
  });

  it('584286 shifts the day count by one more day than 584285 (the walk from the anchor agrees)', () => {
    for (const iso of ['1582-10-15', '2012-12-22', '2400-12-31']) {
      const n = jdnOfIso(iso) - 584_286;
      expect(lc(n)).toBe(walk(iso, 584_286).s.lc.join('.'));
      expect(cr(n)).toBe(walkText(walk(iso, 584_286).s));
    }
    expect(lc(jdnOfIso('2012-12-24') - 584_286)).toBe('13.0.0.0.0'); // 13.0.0.0.0 is JDN 584286 + 1,872,000
  });
});

describe('the Aztec day and group (COMPUTED ON TWO INDEPENDENT PATHS, not published; the anchors are cited above)', () => {
  const caso = { anchor: { jdn: 2_276_828, number: 1, sign: 4 } } as const;
  const caso1519 = { anchor: { jdn: 2_276_184, number: 8, sign: 1 } } as const;
  const az = (iso: string, constant: number, a: Parameters<typeof aztecDay>[2]) => {
    const jdn = jdnOfIso(iso);
    const d = aztecDay(jdn, jdn - constant, a);
    return `${d.number} ${NAHUATL[d.sign]}, group ${d.group.index} ${NAHUATL[d.group.first_sign]}`;
  };
  /** The independent path: single day steps from the anchor day (number, sign), group by walking back to number 1. */
  function azWalk(iso: string, anchor: { jdn: number; number: number; sign: number }) {
    const [y = 0, m = 0, d = 0] = iso.split('-').map(Number);
    const jdn = Date.UTC(y, m - 1, d) / 86_400_000 + 2_440_588;
    const dir = jdn >= anchor.jdn ? 1 : -1;
    let num = anchor.number;
    let sign = anchor.sign;
    for (let i = 0; i < Math.abs(jdn - anchor.jdn); i++) {
      num = dir === 1 ? (num % 13) + 1 : num === 1 ? 13 : num - 1;
      sign = (sign + dir + 20) % 20;
    }
    const text = `${num} ${NAHUATL[sign]}`;
    let n1 = num;
    let s1 = sign;
    while (n1 !== 1) {
      n1 = n1 === 1 ? 13 : n1 - 1;
      s1 = (s1 + 19) % 20;
    }
    const j = Array.from({ length: 20 }, (_, i) => i).find((i) => (13 * i) % 20 === s1) ?? -1;
    return `${text}, group ${j + 1} ${NAHUATL[s1]}`;
  }
  const rows: [string, string, string, string, string][] = [
    // date, caso, caso-1519, follows-tzolkin under 584283, follows-tzolkin under 584285
    [
      '1582-10-15',
      '13 Tecpatl, group 6 Miquiztli',
      '1 Quiyahuitl, group 7 Quiyahuitl',
      '13 Tecpatl, group 6 Miquiztli',
      '11 Cozcacuauhtli, group 6 Miquiztli',
    ],
    [
      '1600-02-29',
      '2 Cuetzpalin, group 15 Calli',
      '3 Coatl, group 15 Calli',
      '2 Cuetzpalin, group 15 Calli',
      '13 Ehecatl, group 14 Itzcuintli',
    ],
    [
      '1900-03-01',
      '11 Ollin, group 3 Mazatl',
      '12 Tecpatl, group 3 Mazatl',
      '11 Ollin, group 3 Mazatl',
      '9 Cuauhtli, group 3 Mazatl',
    ],
    [
      '2000-01-01',
      '11 Ehecatl, group 8 Malinalli',
      '12 Calli, group 8 Malinalli',
      '11 Ehecatl, group 8 Malinalli',
      '9 Xochitl, group 8 Malinalli',
    ],
    [
      '2012-12-21',
      '4 Xochitl, group 13 Ollin',
      '5 Cipactli, group 13 Ollin',
      '4 Xochitl, group 13 Ollin',
      '2 Tecpatl, group 13 Ollin',
    ],
    [
      '2026-11-24',
      '7 Miquiztli, group 4 Xochitl',
      '8 Mazatl, group 4 Xochitl',
      '7 Miquiztli, group 4 Xochitl',
      '5 Cuetzpalin, group 4 Xochitl',
    ],
    [
      '2100-03-01',
      '13 Miquiztli, group 2 Ocelotl',
      '1 Mazatl, group 3 Mazatl',
      '13 Miquiztli, group 2 Ocelotl',
      '11 Cuetzpalin, group 2 Ocelotl',
    ],
    [
      '2400-12-31',
      '2 Cuetzpalin, group 15 Calli',
      '3 Coatl, group 15 Calli',
      '2 Cuetzpalin, group 15 Calli',
      '13 Ehecatl, group 14 Itzcuintli',
    ],
  ];
  for (const [iso, a, b, f83, f85] of rows)
    it(`${iso}`, () => {
      expect(az(iso, 584_283, caso)).toBe(a);
      expect(az(iso, 584_283, caso1519)).toBe(b);
      expect(az(iso, 584_283, { follow: 'tzolkin' })).toBe(f83);
      expect(az(iso, 584_285, { follow: 'tzolkin' })).toBe(f85);
      // the anchored rows do not depend on the Maya constant
      expect(az(iso, 584_285, caso)).toBe(a);
      expect(azWalk(iso, caso.anchor)).toBe(a);
      expect(azWalk(iso, caso1519.anchor)).toBe(b);
    });
});

describe('the supported dates', () => {
  it('accepts 1582-10-15 and 2400-12-31 and refuses the days outside, with DATE_OUT_OF_RANGE', () => {
    expect(() => checkDateRange(date('1582-10-15'))).not.toThrow();
    expect(() => checkDateRange(date('2400-12-31'))).not.toThrow();
    for (const iso of [
      '1582-10-14',
      '1582-10-04',
      '1000-01-01',
      '1-01-01',
      '2401-01-01',
      '3000-06-15',
    ])
      expect(() => checkDateRange(date(iso)), iso).toThrow(
        expect.objectContaining({ code: 'DATE_OUT_OF_RANGE' }),
      );
    expect(() => checkDateRange(date('2401-01-01'))).toThrow(ChartError);
  });

  it('keeps the baktun at 13 or less for every supported date under the three constants, and the count exact beyond', () => {
    for (const c of [584_283, 584_285, 584_286])
      expect(longCount(jdnOfIso('2400-12-31') - c).baktun).toBe(13);
    // a hostile pack may use the widest constants the parser allows: still positive and below 20 baktun
    expect(longCount(jdnOfIso('1582-10-15') - 1_000_000).baktun).toBeGreaterThan(8);
    expect(longCount(jdnOfIso('2400-12-31') - 300_000).baktun).toBeLessThan(20);
    expect(lc(144_000 * 14)).toBe('14.0.0.0.0');
  });
});
