// The gematria values of an entity (SPEC §12.16, MM.3c): the numerical value of the spelling in Hebrew letters that the person typed on
// the entity (`ProviderInput.spelling.hebrew`, never its `name`), in the ciphers of the pack: standard, with final letters, ordinal,
// small and Atbash. Numbers only (P2): no word with a matching value, nothing says what a letter or a number means, and no value of a
// single letter or word. The arithmetic is `gematria-kernel.ts`; the letters and the ciphers are the chart-data pack's (P4). No birth,
// gender or place is read. The payload holds no spelling and no count of letters; the cache key holds a hash of the spelling's letters,
// never its text (P3).
import { ChartError, type ChartErrorCode } from './chart.js';
import { contentHash, type I18nName, pickSchool } from './chart-data.js';
import {
  type GematriaChartData,
  type GemSchool,
  hasGematriaData,
  parseGematriaData,
} from './chart-data-gematria.js';
import { cipherValue, readHebrew } from './gematria-kernel.js';
import type { ProviderInput, ProviderOptions } from './types.js';

export const GEMATRIA = { id: 'gematria', version: '1' } as const;

/** A name in the languages of the payload (a pack key's name, never a meaning). */
export type GematriaName = { en: string; 'zh-CN'?: string; 'zh-TW'?: string };

/** Keys in the order of SPEC §12.16; `labels` is last. */
export type GematriaPayload = {
  /** The value of the spelling in each cipher of the school, by cipher id, in the order of the pack. */
  values: Record<string, number>;
  library: Record<string, string>;
  options: { school: string };
  /** `pack` is `id@version` of the pack the data came from (null when the caller gave none). */
  pack: { pack: string | null; hash: string; school: string };
  /** The names of the school and of its ciphers by cipher id, so that a stored payload renders without the pack. */
  labels: { school: GematriaName; ciphers: Record<string, GematriaName> };
};

/**
 * MM.3c phase 1: `SPELLING_REQUIRED` joins `ChartErrorCode` in phase 2, which then points this helper at the code and drops the cast.
 */
const spellingError = (code: 'SPELLING_REQUIRED', message: string) =>
  new ChartError(code as unknown as ChartErrorCode, message);

const parsed = new WeakMap<object, GematriaChartData | null>();

/** The pack's data of a call: undefined without a pack of this adapter, null when it is invalid (parsed once per object). */
function load(files: ProviderOptions['chart_data']): GematriaChartData | null | undefined {
  if (!files || !hasGematriaData(files)) return undefined; // another adapter's data in a shared bag is not ours
  if (!parsed.has(files)) parsed.set(files, parseGematriaData(files).data);
  return parsed.get(files);
}

/** The pack of a call, or a typed refusal: with no library behind it, no pack means no tables. */
export function gematriaData(files: ProviderOptions['chart_data']): GematriaChartData {
  const d = load(files);
  if (d === undefined)
    throw new ChartError(
      'CHART_DATA_INVALID',
      'The gematria chart-data pack is not installed or not enabled.',
    );
  if (d === null)
    throw new ChartError('CHART_DATA_INVALID', 'The gematria chart-data pack is not valid.');
  return d;
}

/** The school a call uses: `school` is the only option. A value that is not text is `OPTION_INVALID`; a school the pack lacks is `SCHOOL_UNKNOWN`. */
export function resolveGematriaOptions(data: GematriaChartData, opts: ProviderOptions): GemSchool {
  if (opts.school !== undefined && typeof opts.school !== 'string')
    throw new ChartError('OPTION_INVALID', 'school is not one of the values this chart accepts.');
  const school = pickSchool(data, opts.school);
  if (school === undefined)
    throw new ChartError('SCHOOL_UNKNOWN', 'The chart-data pack has no school with that id.');
  if (school === null)
    throw new ChartError('CHART_DATA_INVALID', 'The gematria chart-data pack has no school.');
  return school;
}

/** A pack name as the payload carries it: English, and Chinese in the two scripts when the pack gives it (`zh` serves both). */
function nameOf(n: I18nName): GematriaName {
  if (typeof n === 'string') return { en: n };
  const cn = n['zh-CN'] ?? n.zh;
  const tw = n['zh-TW'] ?? n.zh;
  return { en: n.en ?? cn ?? tw ?? '', ...(cn && { 'zh-CN': cn }), ...(tw && { 'zh-TW': tw }) };
}

/** The provider's payload. Throws ChartError without a Hebrew spelling or when an option or the pack is not valid (never a guess). */
export function gematriaFacts(input: ProviderInput, opts: ProviderOptions = {}): GematriaPayload {
  const data = gematriaData(opts.chart_data);
  const school = resolveGematriaOptions(data, opts);
  const alphabet = Object.hasOwn(data.letters, school.letters)
    ? data.letters[school.letters]
    : undefined;
  if (!alphabet)
    throw new ChartError('CHART_DATA_INVALID', 'The school names a table the pack lacks.');
  const text = input.spelling?.hebrew;
  const read = typeof text === 'string' ? readHebrew(text, alphabet.letters) : [];
  if (read.length === 0)
    throw spellingError(
      'SPELLING_REQUIRED',
      'This chart needs a spelling in Hebrew letters typed on the entry.',
    );
  const values: Record<string, number> = {};
  const ciphers: Record<string, GematriaName> = {};
  for (const id of school.ciphers) {
    const c = Object.hasOwn(data.ciphers, id) ? data.ciphers[id] : undefined;
    if (!c) throw new ChartError('CHART_DATA_INVALID', 'The school names a cipher the pack lacks.');
    try {
      values[id] = cipherValue(c, read, data.ciphers);
    } catch {
      throw new ChartError('CHART_DATA_INVALID', 'The gematria chart-data pack is not valid.');
    }
    ciphers[id] = nameOf(c.name ?? id);
  }
  return {
    values,
    library: {},
    options: { school: school.id },
    pack: { pack: opts.chart_pack ?? null, hash: data.hash, school: school.id },
    labels: { school: nameOf(school.name), ciphers },
  };
}

/** The Hebrew letters of a spelling and nothing else: what the values are a function of, so a pointed and an unpointed spelling share a key. */
const lettersOf = (text: string) => text.normalize('NFC').replace(/[^\u05D0-\u05EA]/gu, '');

/**
 * What the cache key needs: the resolved school (the raw one when the pack is unusable), a HASH of the Hebrew letters of the spelling
 * (never its text: the key stays in the owner's database, and a text in it would leak the name) and the pack. Never throws (a key is
 * built before a chart is tried). No birth or place is read, so the key holds none.
 */
export function gematriaKeyParts(input: ProviderInput, opts: ProviderOptions): unknown[] {
  const d = load(opts.chart_data);
  let school: string | null = null;
  if (d) {
    try {
      school = resolveGematriaOptions(d, opts).id;
    } catch {
      school = null; // compute() reports the typed error
    }
  }
  const text = input.spelling?.hebrew;
  const letters = typeof text === 'string' ? lettersOf(text) : '';
  return [
    { school: school ?? opts.school ?? null },
    letters === '' ? null : contentHash({ hebrew: letters }),
    d ? { pack: opts.chart_pack ?? null, hash: d.hash } : null,
  ];
}
