// Where to fix a chart that cannot be shown: the exact link for each typed reason (the entity's edit form, or the chart settings).
import { type ChartReason, MESOAMERICAN_FIRST_DATE, MESOAMERICAN_LAST_DATE } from '@seshatlas/core';
import { resolve } from '$app/paths';
import { t } from '../i18n/index.svelte.js';

export type Fix = { href: string; label: string };

export function chartFixes(reason: ChartReason | null, id: string): Fix[] {
  const edit = resolve('/entities/[id]/edit', { id });
  const settingsLink = { href: `${resolve('/settings')}#charts`, label: t('charts.fix.settings') };
  switch (reason) {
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

const iso = (d: { y: number; m: number; d: number }) =>
  `${d.y}-${String(d.m).padStart(2, '0')}-${String(d.d).padStart(2, '0')}`;

/**
 * The sentence for a tab that cannot be shown. The Mesoamerican calendars read the date of birth only, so the built-in
 * sentences that ask for a time of day or cite the 1582 gap would be wrong for them: their own say what is needed.
 */
export function chartReasonText(id: string, reason: ChartReason | null): string {
  if (id === 'mesoamerican' && (reason === 'birth_missing' || reason === 'date_out_of_range'))
    return t('charts.reason.mesoamerican', {
      reason,
      from: iso(MESOAMERICAN_FIRST_DATE),
      to: iso(MESOAMERICAN_LAST_DATE),
    });
  return t('charts.reason', { reason: reason ?? 'other' });
}
