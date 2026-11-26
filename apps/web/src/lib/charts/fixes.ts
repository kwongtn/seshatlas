// Where to fix a chart that cannot be shown: the exact link for each typed reason (the entity's edit form, or the chart settings).
import {
  type ChartReason,
  HEBREW_FIRST_DATE,
  HEBREW_LAST_DATE,
  HEBREW_SKY_FIRST_YEAR,
  HEBREW_SKY_LAST_YEAR,
  MESOAMERICAN_FIRST_DATE,
  MESOAMERICAN_LAST_DATE,
  WESTERN_SPAN_MS,
} from '@seshatlas/core';
import { resolve } from '$app/paths';
import { t } from '../i18n/index.svelte.js';

export type Fix = { href: string; label: string };

/**
 * `id` is the entity; `provider` is the chart that cannot be shown. The Hebrew date reads the birth time and place only when the
 * day begins at sunset, so for it the two ways out are named: give what the sunset rule needs, or choose the calendar day (midnight).
 */
export function chartFixes(reason: ChartReason | null, id: string, provider?: string): Fix[] {
  const edit = resolve('/entities/[id]/edit', { id });
  const settingsLink = { href: `${resolve('/settings')}#charts`, label: t('charts.fix.settings') };
  // The timing view: a missing target and a span without a crossing are fixed in the form, not on another page.
  if (
    provider === 'western-timing' &&
    (reason === 'target_required' || reason === 'return_not_found')
  )
    return [];
  if (provider === 'hebrew') {
    const midnight = { href: settingsLink.href, label: t('charts.fix.hebrew.midnight') };
    if (reason === 'birth_time_unknown')
      return [{ href: `${edit}#birth`, label: t('charts.fix.hebrew.time') }, midnight];
    if (reason === 'longitude_missing')
      return [{ href: `${edit}#birth`, label: t('charts.fix.hebrew.place') }, midnight];
    if (reason === 'sunset_unavailable') return [midnight];
  }
  // Human Design needs the time of day for the design moment and the Moon: the one fix with a sentence of its own.
  if (provider === 'human-design' && reason === 'birth_time_unknown')
    return [{ href: `${edit}#birth`, label: t('charts.fix.hd.time') }];
  // Vedic: the Moon, the Ascendant and the dasha need the time of day. A missing place is not a reason here (the part says so itself).
  if (provider === 'vedic' && reason === 'birth_time_unknown')
    return [{ href: `${edit}#birth`, label: t('charts.fix.vd.time') }];
  // KP: the Moon and the cusps need the time of day. A missing place is not a reason here (the cusps say so themselves, with the link).
  if (provider === 'kp' && reason === 'birth_time_unknown')
    return [{ href: `${edit}#birth`, label: t('charts.fix.kp.time') }];
  // Feng Shui: the 立春 day needs the time of day to say which year it belongs to; a target that is not typed is fixed in Settings (the default).
  if (provider === 'feng-shui' && reason === 'birth_time_unknown')
    return [{ href: `${edit}#birth`, label: t('charts.fix.fs.time') }];
  // Numerology needs a date of birth or a spelling (either one gives some of its parts) and neither a time of day nor a place: both are named.
  if (provider === 'numerology' && reason === 'birth_missing')
    return [
      { href: `${edit}#birth`, label: t('charts.fix.num.birth') },
      { href: `${edit}#ef-spellings`, label: t('charts.fix.num.spelling') },
    ];
  switch (reason) {
    // The spellings section of the entity form (3c.1): gematria has no spelling in Hebrew letters; numerology has one it cannot read.
    case 'spelling_missing':
      return [{ href: `${edit}#ef-spellings`, label: t('charts.fix.gem.spelling') }];
    case 'spelling_unsupported':
      return [{ href: `${edit}#ef-spellings`, label: t('charts.fix.num.check') }];
    // A property with no facing, or with a facing and neither a period nor a date to read it from: the property section of the entity form
    // (the reasons are Feng Shui's alone, so no provider is needed). A period may also come from the date the property began.
    case 'facing_missing':
      return [{ href: `${edit}#ef-property`, label: t('charts.fix.fs.facing') }];
    case 'period_missing':
      return [
        { href: `${edit}#ef-property`, label: t('charts.fix.fs.period') },
        { href: `${edit}#birth`, label: t('charts.fix.fs.began') },
      ];
    case 'birth_missing':
    case 'birth_time_unknown':
    case 'date_out_of_range':
      return [{ href: `${edit}#birth`, label: t('charts.fix.birth') }];
    case 'gender_missing':
      return [{ href: edit, label: t('charts.fix.gender') }];
    case 'longitude_missing':
    case 'latitude_missing':
      return [{ href: `${edit}#birth`, label: t('charts.fix.place') }, settingsLink];
    default:
      return [settingsLink];
  }
}

const HEBREW_REASONS: readonly ChartReason[] = [
  'birth_missing',
  'birth_time_unknown',
  'longitude_missing',
  'date_out_of_range',
  'sunset_unavailable',
  'ephemeris_unavailable',
];

/** The reasons Human Design says in its own words (the others read right as they are: no birth data, a bad option, an unknown school, an invalid pack). */
const HD_REASONS: readonly ChartReason[] = [
  'birth_time_unknown',
  'date_out_of_range',
  'ephemeris_unavailable',
];

/** The reasons the Vedic tab says in its own words (the others read right as they are: no birth data, a bad option, an unknown school, an invalid pack). */
const VEDIC_REASONS: readonly ChartReason[] = [
  'birth_time_unknown',
  'date_out_of_range',
  'ephemeris_unavailable',
];

/** The reasons the KP tab says in its own words (the others read right as they are: no birth data, a bad option, an unknown school, an invalid pack). */
const KP_REASONS: readonly ChartReason[] = [
  'birth_time_unknown',
  'date_out_of_range',
  'ephemeris_unavailable',
];

/** The reasons the Feng Shui tab says in its own words (the others read right as they are: no gender, an unsupported gender, a bad option, an unknown school, an invalid pack). */
const FENG_SHUI_REASONS: readonly ChartReason[] = [
  'birth_missing',
  'birth_time_unknown',
  'date_out_of_range',
  'facing_missing',
  'period_missing',
];

/** The reasons the numerology tab says in its own words (the others read right as they are: a bad option, an unknown school, an invalid pack). */
const NUMEROLOGY_REASONS: readonly ChartReason[] = [
  'birth_missing',
  'spelling_unsupported',
  'date_out_of_range',
];

const iso = (d: { y: number; m: number; d: number }) =>
  `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;

/**
 * The sentence for a tab that cannot be shown. The Mesoamerican calendars read the date of birth only, so the built-in
 * sentences that ask for a time of day or cite the 1582 gap would be wrong for them: their own say what is needed.
 */
export function chartReasonText(
  id: string,
  reason: ChartReason | null,
  technique?: string,
): string {
  // The Western timing view (SPEC §12.11): a sentence of its own for each reason it can give (the Moon needs a date, not a year).
  if (id === 'western-timing')
    return t('charts.timing.reason', {
      reason:
        reason === 'target_required' && technique === 'lunar-return'
          ? 'target_moon'
          : (reason ?? 'other'),
    });
  // The Hebrew date: a sentence of its own where the built-in one would ask for a birth time it may not need, name the Swiss
  // Ephemeris for a Sun position, or cite the 1582 gap; the rest (a bad option, an unknown school, an invalid pack) read right as they are.
  if (id === 'hebrew' && reason !== null && HEBREW_REASONS.includes(reason))
    return t('charts.reason.hebrew', {
      reason,
      from: iso(HEBREW_FIRST_DATE),
      to: iso(HEBREW_LAST_DATE),
      skyFrom: String(HEBREW_SKY_FIRST_YEAR),
      skyTo: String(HEBREW_SKY_LAST_YEAR),
    });
  // Human Design: the time of birth is needed for the design moment; the years are the code's own (the Western sky's span, for the
  // birth and the design moment); the lunar nodes need the Swiss Ephemeris. The sentence cites no 1582 gap and no Western option.
  if (id === 'human-design' && reason !== null && HD_REASONS.includes(reason))
    return t('charts.reason.hd', {
      reason,
      from: String(new Date(WESTERN_SPAN_MS.from).getUTCFullYear()),
      to: String(new Date(WESTERN_SPAN_MS.to - 1).getUTCFullYear()),
    });
  // Vedic: the time of birth is needed; the years are the code's own (the Western sky's span); the sidereal zodiac and the lunar nodes
  // need the Swiss Ephemeris. The sentence cites no 1582 gap and no Western option.
  if (id === 'vedic' && reason !== null && VEDIC_REASONS.includes(reason))
    return t('charts.reason.vedic', {
      reason,
      from: String(new Date(WESTERN_SPAN_MS.from).getUTCFullYear()),
      to: String(new Date(WESTERN_SPAN_MS.to - 1).getUTCFullYear()),
    });
  // KP: the time of birth is needed; the years are the code's own (the Western sky's span); the sidereal zodiac, the lunar nodes and the
  // houses need the Swiss Ephemeris. The sentence cites no 1582 gap and no Western option.
  if (id === 'kp' && reason !== null && KP_REASONS.includes(reason))
    return t('charts.reason.kp', {
      reason,
      from: String(new Date(WESTERN_SPAN_MS.from).getUTCFullYear()),
      to: String(new Date(WESTERN_SPAN_MS.to - 1).getUTCFullYear()),
    });
  // Feng Shui: no time of day is needed except on the day the year changes; the dates are the code's own, not the 1582 gap's.
  // shortcut: the span is written here (core keeps it private); use core's when it exports it.
  if (id === 'feng-shui' && reason !== null && FENG_SHUI_REASONS.includes(reason))
    return t('charts.reason.fs', { reason, from: '1582-10-15', to: '2400-12-31' });
  // Numerology: a date of birth or a spelling is enough, no time of day and no place; the dates are the code's own, not the 1582 gap's.
  // shortcut: the span is written here (core keeps it private); use core's when it exports it.
  if (id === 'numerology' && reason !== null && NUMEROLOGY_REASONS.includes(reason))
    return t('charts.reason.num', { reason, from: '1582-10-15', to: '9999-12-31' });
  // Gematria needs the spelling in Hebrew letters and nothing else (no birth is read).
  if (id === 'gematria' && reason === 'spelling_missing') return t('charts.reason.gem', { reason });
  if (id === 'mesoamerican' && (reason === 'birth_missing' || reason === 'date_out_of_range'))
    return t('charts.reason.mesoamerican', {
      reason,
      from: iso(MESOAMERICAN_FIRST_DATE),
      to: iso(MESOAMERICAN_LAST_DATE),
    });
  return t('charts.reason', { reason: reason ?? 'other' });
}
