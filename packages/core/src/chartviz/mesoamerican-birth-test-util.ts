// Test helper (not exported by the package): real payloads of the Mesoamerican provider with the built-in pack, and the Dreamspell
// inputs the birth picture is tested with. The Dreamspell cells are computed here by the formula of docs/handoffs/mm-diagrams-status.md
// 5.2 and 5.3 (anchor 26 July 1987 = kin 34; the Occult by the sum 261, the default school); they are `computed, not a published value`,
// except that kin 207 on 2012-12-21 is the status's own worked example. The seal and tone names below are test words, not the pack's.
import { BUILTIN, loadChartPack } from '../providers/chart-data-test-util.js';
import { type MesoamericanPayload, mesoamericanFacts } from '../providers/mesoamerican.js';
import type { ProviderInput, ProviderOptions } from '../providers/types.js';
import { zonedTimestamp } from '../time.js';
import type { DreamspellCell, DreamspellInput } from './mesoamerican-birth.js';

export async function loadMesoamericanOptions(): Promise<ProviderOptions> {
  const p = await loadChartPack(BUILTIN('mesoamerican-default'));
  return { chart_data: p.data, chart_pack: p.ref };
}

/** The payload of a civil date (the wall time is irrelevant: only the date is read). */
export function mesoamericanPayloadOf(
  opts: ProviderOptions,
  date: string,
  extra: ProviderOptions = {},
): MesoamericanPayload {
  const tz = 'Asia/Kuala_Lumpur';
  const input: ProviderInput = {
    occurred_at: '2026-11-25T12:00:00+08:00',
    tz,
    birth: { datetime: zonedTimestamp(`${date}T12:00`, tz), tz, time_known: 'exact' },
  };
  return structuredClone(mesoamericanFacts(input, { ...opts, ...extra }));
}

const SEALS = [
  'Red Dragon',
  'White Wind',
  'Blue Night',
  'Yellow Seed',
  'Red Serpent',
  'White World-Bridger',
  'Blue Hand',
  'Yellow Star',
  'Red Moon',
  'White Dog',
  'Blue Monkey',
  'Yellow Human',
  'Red Skywalker',
  'White Wizard',
  'Blue Eagle',
  'Yellow Warrior',
  'Red Earth',
  'White Mirror',
  'Blue Storm',
  'Yellow Sun',
];
const TONES = [
  'Magnetic',
  'Lunar',
  'Electric',
  'Self-Existing',
  'Overtone',
  'Rhythmic',
  'Resonant',
  'Galactic',
  'Solar',
  'Planetary',
  'Spectral',
  'Crystal',
  'Cosmic',
];
const slug = (s: string) => s.toLowerCase().replaceAll(' ', '-');
export const DREAM_NAMES = {
  seal: Object.fromEntries(SEALS.map((s) => [slug(s), s])),
  tone: Object.fromEntries(TONES.map((t, i) => [String(i + 1), t])),
} as const;

const cellOf = (kin: number): DreamspellCell => ({
  kin,
  seal: slug(SEALS[(kin - 1) % 20] as string),
  tone: ((kin - 1) % 13) + 1,
});

/**
 * The Dreamspell input of kin `kin` with the cells of status 5.3 (rule set O for the Guide and the Analog, the kin sum 261 for the Occult):
 * the Guide's seal moves by the tone's row of the table, the Analog is seal 19 - s, the Antipode seal + 10, all on the kin's own tone.
 */
export function dreamspellOf(kin: number): DreamspellInput {
  const me = cellOf(kin);
  const s = ((kin - 1) % 20) + 1;
  const t = me.tone;
  const shift = [0, 0, -8, 4, -4, 8, 0, -8, 4, -4, 8, 0, -8, 4][t] ?? 0;
  const kinOf = (seal: number, tone: number): number => {
    const sealAt = ((((seal - 1) % 20) + 20) % 20) + 1;
    for (let k = sealAt; k <= 260; k += 20) if (((k - 1) % 13) + 1 === tone) return k;
    throw new Error('no kin');
  };
  return {
    kin,
    seal: me.seal,
    tone: me.tone,
    positions: {
      guide: cellOf(kinOf(s + shift, t)),
      analog: cellOf(kinOf(19 - s, t)),
      antipode: cellOf(kinOf(s + 10, t)),
      occult: cellOf(261 - kin),
    },
    names: DREAM_NAMES,
  };
}

export const LEAP_DAY: DreamspellInput = { kin: null, reason: 'leap_day' };
