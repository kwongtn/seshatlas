// Builds the outlined-text data of chart pictures (ADR-0074, M7.6): the CLOSED set of characters a chart picture can print, cut
// out of an OFL font as path data, into packages/core/src/chartviz/outlines/*.generated.ts.
//   corepack pnpm chart:outlines --fonts <dir>   regenerate (needs the two font files below in <dir>)
//   corepack pnpm chart:outlines --check         recompute the vocabulary and compare it with the committed data (no fonts needed)
// The fonts are NOT in the repository. Fetch them once, from the official upstream at a pinned commit:
//   B=https://raw.githubusercontent.com/notofonts/noto-cjk/f8d157532fbfaeda587e826d4cd5b21a49186f7c
//   curl -fLO $B/Sans/SubsetOTF/SC/NotoSansSC-Regular.otf   sha256 faa6c9df652116dde789d351359f3d7e5d2285a2b2a1f04a2d7244df706d5ea9
//   curl -fLO $B/Sans/SubsetOTF/TC/NotoSansTC-Regular.otf   sha256 5bab0cb3c1cf89dde07c4a95a4054b195afbcfe784d69d75c340780712237537
//   curl -fLO $B/Sans/LICENSE                                sha256 6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2
// Noto Sans SC and TC Regular 2.004, (c) 2014-2021 Adobe, SIL Open Font License 1.1. The generated data is a derivative of the
// fonts and stays under the OFL (OFL.txt sits next to it). opentype.js (MIT) is a dev dependency of this script only.
// Deterministic: no clock, no randomness, sorted output. The vocabulary is the union of every text source of the pictures:
//   - the literal strings of the chart builders, the export words (en, zh-CN, zh-TW) and the provider tables,
//   - the built-in method packs (紫微, 八字, Western names), iztro's zh-CN and zh-TW tables, lunar-typescript's name tables,
//   - the Traditional form of each of those (the display converter, with 丑 kept), and all printable ASCII.
// A character the font lacks is listed in the generated file (so `--check` knows it was considered), never drawn as a box.
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LunarUtil } from 'lunar-typescript';
import { parse } from 'yaml';
import { toTraditional } from '../packages/core/src/i18n/hant.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'packages/core/src/chartviz/outlines');
const require = createRequire(import.meta.url);

export const FONTS = {
  sc: {
    file: 'NotoSansSC-Regular.otf',
    sha256: 'faa6c9df652116dde789d351359f3d7e5d2285a2b2a1f04a2d7244df706d5ea9',
  },
  tc: {
    file: 'NotoSansTC-Regular.otf',
    sha256: '5bab0cb3c1cf89dde07c4a95a4054b195afbcfe784d69d75c340780712237537',
  },
  licence: {
    file: 'LICENSE',
    sha256: '6a73f9541c2de74158c0e7cf6b0a58ef774f5a780bf191f2d7ec9cc53efe2bf2',
  },
};
const COMMIT = 'f8d157532fbfaeda587e826d4cd5b21a49186f7c';

// ---------------------------------------------------------------------------------------------------------- vocabulary

const CJK = /[⺀-鿿豈-﫿　-〿＀-￯]/;
/** Printable ASCII: every Latin letter, digit and sign, so a pseudonym such as "Person 5D6E7A" always fits. */
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(0x20 + i));
/** Signs the pictures print besides ASCII and Han (degree, minute, middle dot, dashes, quotes, ellipsis). */
const EXTRA = [...'°′″·•–—‘’“”…×→←↑↓±½♀♂'];

const chars = (strings) => new Set(strings.flatMap((s) => [...s]));

/** Strings in a TypeScript source: the quoted literals that carry a non-ASCII character (comments are skipped). */
export function literalStrings(source) {
  const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
  const out = [];
  for (const m of code.matchAll(
    /'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g,
  )) {
    const s = m[1] ?? m[2] ?? m[3] ?? '';
    if (/\P{ASCII}/u.test(s))
      out.push(s.replace(/\\u([0-9a-f]{4})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))));
  }
  return out;
}

const SOURCE_FILES = [
  ...readdirSync(join(ROOT, 'packages/core/src/chartviz'))
    .filter((f) => f.endsWith('.ts') && !/\.test\.|test-|glyph-data|\.generated\./.test(f))
    .map((f) => `packages/core/src/chartviz/${f}`),
  'packages/core/src/providers/chart-data-ziwei.ts',
  'packages/core/src/providers/chart-data-bazi.ts',
  'packages/core/src/providers/western-defaults.ts',
  'packages/core/src/providers/bazi-render.ts',
  'packages/core/src/providers/bazi.ts',
  'packages/core/src/providers/ziwei.ts',
  'packages/core/src/providers/chart.ts',
  'apps/server/src/context/charts-export-scene.ts',
];
const PACK_DIRS = [
  'ziwei-default',
  'bazi-default',
  'western-astrology',
  'mesoamerican-default',
  'feng-shui-default',
];

function yamlStrings(v, out = [], native = []) {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v)) for (const x of v) yamlStrings(x, out, native);
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
      out.push(k);
      if (k === 'zh-TW' && typeof x === 'string') native.push(x);
      else yamlStrings(x, out, native);
    }
  return { out, native };
}
function leaves(v, out = []) {
  if (typeof v === 'string') out.push(v);
  else if (v && typeof v === 'object') for (const x of Object.values(v)) leaves(x, out);
  return out;
}

/** `cn`: strings in Simplified (or neutral) Chinese; `tw`: strings already in Traditional Chinese. */
export function sources() {
  const cn = [];
  const tw = [];
  for (const f of SOURCE_FILES) cn.push(...literalStrings(readFileSync(join(ROOT, f), 'utf8')));
  for (const dir of PACK_DIRS) {
    const base = join(ROOT, 'packages/packs/methods', dir);
    for (const f of readdirSync(base).filter((n) => n.endsWith('.yaml'))) {
      const { out, native } = yamlStrings(parse(readFileSync(join(base, f), 'utf8')));
      cn.push(...out);
      tw.push(...native);
    }
  }
  cn.push(...leaves(require('iztro/lib/i18n/locales/zh-CN/index.js').default));
  tw.push(...leaves(require('iztro/lib/i18n/locales/zh-TW/index.js').default));
  for (const k of [
    'GAN',
    'ZHI',
    'JIA_ZI',
    'CHANG_SHENG',
    'JIE_QI',
    'MONTH',
    'DAY',
    'NUMBER',
    'NAYIN',
    'SHI_SHEN',
    'WU_XING_GAN',
    'WU_XING_ZHI',
    'ZHI_HIDE_GAN',
    'SHENGXIAO',
    'SEASON',
    'XUN',
    'XUN_KONG',
  ])
    cn.push(
      ...leaves(LunarUtil[k]),
      ...(typeof LunarUtil[k] === 'object' ? Object.keys(LunarUtil[k]) : []),
    );
  return { cn, tw };
}

/** The Traditional form the 八字 and Western builders print: the converter, with 醜 put back to 丑. */
const trad = (s) => toTraditional(s).replaceAll('醜', '丑');

/** The characters each font variant is asked for, before the font says which it has. Sorted by code point. */
export function candidates() {
  const { cn, tw } = sources();
  const sc = chars(cn);
  const tc = chars([...cn.map(trad), ...tw]);
  // zh-TW payloads can still carry a Simplified form (lunar-lite prints 腊月 in every language): those chars are asked of the TC
  // font too, and kept where it has them. The pictures' own words are converted, so only a few of these are ever drawn.
  for (const c of sc) if (CJK.test(c)) tc.add(c);
  // Every single character of the Simplified set in its Traditional form too (a phrase may convert differently).
  for (const c of [...sc]) for (const t of [...trad(c)]) tc.add(t);
  for (const set of [sc, tc]) {
    for (const c of ASCII) set.add(c);
    for (const c of EXTRA) set.add(c);
    set.add('　');
    for (const c of [...set])
      if (
        c.codePointAt(0) < 0x20 ||
        (!CJK.test(c) && c.codePointAt(0) < 0x7f && !ASCII.includes(c))
      )
        set.delete(c);
  }
  const sorted = (set) => [...set].sort((a, b) => a.codePointAt(0) - b.codePointAt(0));
  return { sc: sorted(sc), tc: sorted(tc) };
}

// ------------------------------------------------------------------------------------------------------- outline data

const r1 = (v) => Math.round(v * 10) / 10 + 0;
const fmt = (v) => String(v).replace(/^(-?)0\./, '$1.');

/** opentype.js path commands (y down, 1000 units to the em) as compact RELATIVE path data with 1 decimal. */
export function encode(commands) {
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let out = '';
  let last = '';
  const put = (letter, nums) => {
    if (letter !== last || letter === 'm') out += letter;
    last = letter;
    for (const n of nums) {
      const s = fmt(r1(n));
      out += out.length && !/[mlhvcqz]$/.test(out) && !s.startsWith('-') ? ` ${s}` : s;
    }
  };
  for (const c of commands) {
    const x = r1(c.x ?? 0);
    const y = r1(c.y ?? 0);
    if (c.type === 'M') {
      put('m', [x - cx, y - cy]);
      sx = x;
      sy = y;
    } else if (c.type === 'L') {
      if (y === cy) put('h', [x - cx]);
      else if (x === cx) put('v', [y - cy]);
      else put('l', [x - cx, y - cy]);
    } else if (c.type === 'C') {
      put('c', [r1(c.x1) - cx, r1(c.y1) - cy, r1(c.x2) - cx, r1(c.y2) - cy, x - cx, y - cy]);
    } else if (c.type === 'Q') {
      put('q', [r1(c.x1) - cx, r1(c.y1) - cy, x - cx, y - cy]);
    } else if (c.type === 'Z') {
      put('z', []);
      cx = sx;
      cy = sy;
      continue;
    } else throw new Error(`unexpected path command ${c.type}`);
    cx = x;
    cy = y;
  }
  return out;
}

async function loadFont(dir, spec) {
  const buf = readFileSync(join(dir, spec.file));
  const sha = createHash('sha256').update(buf).digest('hex');
  if (sha !== spec.sha256)
    throw new Error(`${spec.file}: sha256 ${sha} is not the pinned ${spec.sha256}`);
  const { default: opentype } = await import('opentype.js');
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
}

function glyphOf(font, ch) {
  const g = font.charToGlyph(ch);
  if (!g || g.index === 0) return null;
  const adv = Math.round(g.advanceWidth * (1000 / font.unitsPerEm));
  return [adv, encode(g.getPath(0, 0, 1000).commands)];
}

const lit = (s) => JSON.stringify(s);
const record = (map) =>
  `{\n${[...map.entries()].map(([c, [a, d]]) => `  ${lit(c)}: [${a}, ${lit(d)}],`).join('\n')}\n}`;

const HEADER = (
  what,
) => `// GENERATED by scripts/build-chart-outlines.mjs (corepack pnpm chart:outlines). Do not edit, and do not run a formatter over it.
// ${what}
// Source: notofonts/noto-cjk @ ${COMMIT}, Sans/SubsetOTF/{SC,TC}/NotoSans{SC,TC}-Regular.otf, version 2.004.
// Copyright (c) 2014-2021 Adobe (http://www.adobe.com/). Licence: SIL Open Font License 1.1, see OFL.txt in this folder.
// This data is a derivative of the fonts (outlines of a closed set of characters) and stays under the OFL.
// Units: 1/1000 em, y down, origin on the baseline; path data is relative (m l h v c q z), coordinates rounded to 1 decimal.
`;

export async function build(fontDir) {
  const { sc: wantSc, tc: wantTc } = candidates();
  const sc = await loadFont(fontDir, FONTS.sc);
  const tc = await loadFont(fontDir, FONTS.tc);
  const scMap = new Map();
  const scMissing = [];
  for (const c of wantSc) {
    const g = glyphOf(sc, c);
    if (g) scMap.set(c, g);
    else scMissing.push(c);
  }
  const tcMap = new Map();
  const tcSame = [];
  const tcMissing = [];
  for (const c of wantTc) {
    const g = glyphOf(tc, c);
    const s = scMap.get(c);
    if (!g) tcMissing.push(c);
    else if (s && s[0] === g[0] && s[1] === g[1]) tcSame.push(c);
    else tcMap.set(c, g);
  }
  const files = {
    'sc.generated.ts': `${HEADER('Simplified set: Noto Sans SC Regular. Used for zh-CN and en pictures.')}
export const SC_GLYPHS: Readonly<Record<string, readonly [advance: number, path: string]>> = ${record(scMap)};

/** Asked for but not in the font; kept so the vocabulary check knows they were considered. */
export const SC_NOT_IN_FONT = ${lit(scMissing.join(''))};
`,
    'tc.generated.ts': `${HEADER('Traditional set: Noto Sans TC Regular. Used for zh-TW pictures.')}
/** Characters whose outline differs from the SC one, or that the SC set does not have. */
export const TC_GLYPHS: Readonly<Record<string, readonly [advance: number, path: string]>> = ${record(tcMap)};

/** Characters of the Traditional set whose outline and advance are the same as in SC_GLYPHS. */
export const TC_SAME_AS_SC = ${lit(tcSame.join(''))};

/** Asked for but not in the font; kept so the vocabulary check knows they were considered. */
export const TC_NOT_IN_FONT = ${lit(tcMissing.join(''))};
`,
  };
  for (const [name, text] of Object.entries(files)) writeFileSync(join(OUT, name), text);
  const licence = readFileSync(join(fontDir, FONTS.licence.file));
  if (createHash('sha256').update(licence).digest('hex') !== FONTS.licence.sha256)
    throw new Error('LICENSE is not the pinned file');
  writeFileSync(
    join(OUT, 'OFL.txt'),
    `Noto Sans SC and Noto Sans TC, Regular, version 2.004
Copyright (c) 2014-2021 Adobe (http://www.adobe.com/). Noto is a trademark of Google Inc.
https://github.com/notofonts/noto-cjk (commit ${COMMIT}, Sans/LICENSE)

The files in this folder (sc.generated.ts, tc.generated.ts) are outlines cut from these fonts and are
licensed under the SIL Open Font License 1.1 below. The rest of Seshatlas is AGPL-3.0-or-later; text
drawn with these outlines in a picture is a document, not a derivative of the font (OFL FAQ).

${licence.toString('utf8')}`,
  );
  return {
    sc: scMap.size,
    tc: tcMap.size + tcSame.length,
    scMissing,
    tcMissing,
    tcOwn: tcMap.size,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.includes('--check')) {
    const { sc, tc } = candidates();
    const { SC_GLYPHS, SC_NOT_IN_FONT } = await import(
      '../packages/core/src/chartviz/outlines/sc.generated.ts'
    );
    const { TC_GLYPHS, TC_SAME_AS_SC, TC_NOT_IN_FONT } = await import(
      '../packages/core/src/chartviz/outlines/tc.generated.ts'
    );
    const hasSc = (c) => c in SC_GLYPHS || SC_NOT_IN_FONT.includes(c);
    const hasTc = (c) => c in TC_GLYPHS || TC_SAME_AS_SC.includes(c) || TC_NOT_IN_FONT.includes(c);
    const stale = [
      ...sc.filter((c) => !hasSc(c)).map((c) => `sc:${c}`),
      ...tc.filter((c) => !hasTc(c)).map((c) => `tc:${c}`),
    ];
    if (stale.length) {
      console.error(
        `The outline data lacks ${stale.length} characters: ${stale.join(' ')}\nRun: corepack pnpm chart:outlines --fonts <dir> (see the header of scripts/build-chart-outlines.mjs).`,
      );
      process.exit(1);
    }
    console.log(
      `outlines up to date: ${sc.length} Simplified, ${tc.length} Traditional characters asked for`,
    );
  } else {
    const i = args.indexOf('--fonts');
    const dir = i >= 0 ? args[i + 1] : undefined;
    if (!dir || !existsSync(dir)) {
      console.error(
        'Usage: chart:outlines --fonts <dir> | --check  (the fonts and their sha256 are in the header of this file)',
      );
      process.exit(2);
    }
    const r = await build(dir);
    console.log(
      `vocabulary: ${r.sc} Simplified characters, ${r.tc} Traditional (${r.tcOwn} with their own outline)`,
    );
    console.log(`not in the SC font (${r.scMissing.length}): ${r.scMissing.join(' ')}`);
    console.log(`not in the TC font (${r.tcMissing.length}): ${r.tcMissing.join(' ')}`);
  }
}
