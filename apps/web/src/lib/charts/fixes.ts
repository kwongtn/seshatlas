// Where to fix a chart that cannot be shown: the exact link for each typed reason (the entity's edit form, or the chart settings).
import type { ChartReason } from '@seshatlas/core';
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
