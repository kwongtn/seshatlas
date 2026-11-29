// Payloads for the Feng Shui picture tests (tests only): real output of the Feng Shui provider on the built-in `feng-shui-default` pack,
// for the vectors the repo already holds (`providers/feng-shui.test.ts`, `FengShuiChart.svelte.test.ts`, mm-7-status.md 7.2 to 7.7).
// Every value is computed here, not a published value, except the Kua numbers that mm-7-status.md 7.1 lists as published worked values.
import { type FengShuiPayload, fengShuiFacts } from '../providers/feng-shui.js';
import {
  birthAt,
  loadFengShuiPack,
  optionsOf,
  personInput,
  propertyInput,
  tablesOf,
} from '../providers/feng-shui-test-util.js';
import { buildFengShuiMansionsScene, fengShuiMansionsOf } from './feng-shui-mansions.js';
import {
  buildFengShuiPlateScene,
  type FengShuiPlateChoice,
  fengShuiPlateOf,
} from './feng-shui-plate.js';
import { fengShuiWords } from './feng-shui-strings.js';
import { outlineMissing } from './outlines/index.js';
import { type Scene, walkNodes } from './scene.js';

export type FengShuiTestPayloads = {
  /** A man born 2023-07-01: Kua 4, trigram xun, the east group; no property, no target (the plate and the annual part are typed states). */
  kua4: FengShuiPayload;
  /** A woman born 1990-07-01: raw 5 turned into Kua 8 (gen, west), a property facing 165 degrees in period 9, a typed date: all three blocks and a month. */
  kua8: FengShuiPayload;
  /** A property facing 180 degrees in period 9 (the fixture FS-2: the sitting mountain is 子), no person: no Kua block, no target. */
  fs2: FengShuiPayload;
  /** The same property with the year 2026 typed: the annual plate, no month. */
  fs2Year: FengShuiPayload;
  /** The same property with a typed date: the annual plate and the monthly one. */
  fs2Date: FengShuiPayload;
  /** A man born 2023-07-01 who also has the property: the Kua block and the plate with the annual part left out. */
  kua4Plate: FengShuiPayload;
};

let cached: Promise<FengShuiTestPayloads> | undefined;
export function fengShuiTestPayloads(): Promise<FengShuiTestPayloads> {
  cached ??= (async () => {
    const pack = await loadFengShuiPack();
    const make = (input: Parameters<typeof fengShuiFacts>[0], extra = {}): FengShuiPayload =>
      structuredClone(fengShuiFacts(input, optionsOf(pack, extra)));
    const fs2 = propertyInput({ facing_degrees: 180, period: 9 });
    const man = personInput(birthAt('2023-07-01T12:00:00+08:00'), 'male');
    return {
      kua4: make(man),
      kua8: make(
        {
          ...personInput(birthAt('1990-07-01T12:00:00+08:00'), 'female'),
          property: { facing_degrees: 165, period: 9 },
        },
        { target: '2026-03-05' },
      ),
      fs2: make(fs2),
      fs2Year: make(fs2, { target: '2026' }),
      fs2Date: make(fs2, { target: '2026-03-05' }),
      kua4Plate: make({ ...man, property: { facing_degrees: 180, period: 9 } }),
    };
  })();
  return cached;
}

// ---- the checks both picture tests share -------------------------------------------------------------------------------------

/**
 * The refused words of `apps/web/src/lib/charts/feng-shui-words.test.ts` (copied: a core test cannot import a web test; keep the two in step).
 * A judgement, a score, a forecast, a remedy, a meaning, and a gloss of any name. The two characters of the Chinese lint are written as escapes.
 */
export const EN_REFUSED =
  /\b(good|bad|auspicious|inauspicious|lucky|unlucky|favou?rable|unfavou?rable|fortunate|fortune|harm\w*|danger\w*|safe|safety|strong|weak|best|worst|score|verdict|remed(y|ies)|forecast|predict\w*|means|meaning|indicat\w+|signif\w+|promis\w+|give[sn]?|bring[s]?|wealth|health|career|luck\w*|compatib\w+|suits?|avoid|place your|move your)\b/i;
export const ZH_REFUSED =
  /\u4f1a|\u6703|吉|凶|有利|不利|吉祥|旺|衰|强|強|弱|财运|財運|运势|運勢|预测|預測|化解|相合|相克|相冲|相沖|宜|忌/;
export const GLOSS =
  /\b(life|generating breath|heavenly doctor|extended years|stability|mishap|five ghosts|six killings|total loss|prosper|misfortune|calamity|robbery|disaster|annual killing)\b/i;
/** The words of a grouping or a grade: nothing in a picture names a class of the eight mansions or of the nine stars. */
export const GRADE = /\b(class|rank|tier|grade|score|verdict)\b/i;

/** Every string a scene carries: the title, the description, and each node's text, label and title. */
export function sceneStrings(scene: Scene): string[] {
  const out = [scene.title, scene.desc];
  for (const n of walkNodes(scene.layers)) {
    if (n.type === 'text') out.push(n.text);
    if (n.label !== undefined) out.push(n.label);
    if (n.title !== undefined) out.push(n.title);
  }
  return out;
}
/** The numbers in a string, a decimal as one (`165.0`). */
export const numbersIn = (s: string): string[] => s.match(/\d+(?:\.\d+)?/g) ?? [];

/**
 * The characters the outlined set (`outlines/sc.generated.ts`, `tc.generated.ts`) lacks for the two Feng Shui pictures until phase 2
 * regenerates it (`scripts/build-chart-outlines.mjs`: add `feng-shui-default` to `PACK_DIRS`, then `chart:outlines --fonts ...` and
 * `--check`): the Simplified set serves English and zh-CN files, the Traditional one zh-TW. Computed, not a published value. Phase 2
 * sets both to `''`; the two tests only require that every missing character is on the list, so another slice that adds the same characters first
 * does not turn them red.
 */
export const PENDING_OUTLINE = {
  sc: '东乾兌几医卦原向坐坤基始害巽延此每祸艮该误離震风鬼',
  tc: '乾兌卦原向坐坤基始害巽幾延東此每禍艮該誤醫離震風鬼',
};

/**
 * What the two pictures need that the outlined set lacks, computed: every text node of every scene of both kinds (the sample payloads, three
 * languages, three densities, both orientations, the three plates), the header lines of a file, and the names of the pack that a payload of
 * another year, gender or facing would bring (the eight trigrams, eight mansions, two groups, 24 mountains, 12 branches, 3 killings).
 */
export async function pendingOutline(): Promise<{ sc: string; tc: string }> {
  const [p, pack] = await Promise.all([fengShuiTestPayloads(), loadFengShuiPack()]);
  const languages = ['en', 'zh-CN', 'zh-TW'] as const;
  const drawn: Record<(typeof languages)[number], string[]> = { en: [], 'zh-CN': [], 'zh-TW': [] };
  const flat = (v: unknown): string[] =>
    typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(flat) : [];
  const plates: [FengShuiPayload, FengShuiPlateChoice][] = [
    [p.fs2, 'natal'],
    [p.fs2, 'annual'],
    [p.fs2Year, 'annual'],
    [p.fs2Year, 'monthly'],
    [p.fs2Date, 'monthly'],
    [p.kua8, 'natal'],
    [p.kua8, 'annual'],
  ];
  for (const language of languages) {
    const strings = fengShuiWords(language);
    drawn[language].push(...flat(strings.header));
    for (const density of ['glyphs', 'labelled', 'full'] as const)
      for (const orientation of ['south_up', 'north_up'] as const) {
        const scenes: (Scene | null)[] = [p.kua4, p.kua8].map((payload) => {
          const i = fengShuiMansionsOf(payload, language);
          return (
            i && buildFengShuiMansionsScene(i, { strings: strings.scene, density, orientation })
          );
        });
        for (const [payload, plate] of plates) {
          const i = fengShuiPlateOf(payload, language);
          scenes.push(
            i &&
              buildFengShuiPlateScene(i, { strings: strings.scene, density, orientation, plate }),
          );
        }
        for (const s of scenes)
          for (const n of s ? walkNodes(s.layers) : [])
            if (n.type === 'text') drawn[language].push(n.text);
      }
  }
  const t = tablesOf(pack);
  const names = [
    ...t.mansions.names,
    ...t.mansions.trigrams,
    ...t.mansions.groups,
    ...t.mountains.mountains,
    ...t.killings.branches,
    ...t.killings.killings,
  ].map((r) => r.name as unknown);
  const zh = (n: unknown, tw: boolean) => {
    if (typeof n === 'string' || !n) return [];
    const o = n as Record<string, string>;
    return [tw ? (o['zh-TW'] ?? o.zh) : (o['zh-CN'] ?? o.zh)].filter((x): x is string => !!x);
  };
  const sc = [...drawn.en, ...drawn['zh-CN'], ...names.flatMap((n) => zh(n, false))].join('');
  const tc = [...drawn['zh-TW'], ...names.flatMap((n) => zh(n, true))].join('');
  const sorted = (xs: string[]) =>
    [...xs].sort((a, b) => (a.codePointAt(0) ?? 0) - (b.codePointAt(0) ?? 0)).join('');
  return { sc: sorted(outlineMissing(sc, 'sc')), tc: sorted(outlineMissing(tc, 'tc')) };
}
