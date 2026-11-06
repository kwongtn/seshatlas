// Small formatters for the backups and sessions sections.
import type { SessionView } from '@seshatlas/core';
import { i18n, t } from '../i18n/index.svelte.js';

const UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

/** "1.4 MB" in the interface language (powers of 1024, like the file manager shows them). */
export function formatBytes(n: number): string {
  let i = 0;
  let v = n;
  while (v >= 1024 && i < UNITS.length - 1) {
    v /= 1024;
    i++;
  }
  return new Intl.NumberFormat(i18n.locale, {
    style: 'unit',
    unit: UNITS[i] ?? 'byte',
    unitDisplay: 'narrow',
    maximumFractionDigits: i === 0 ? 0 : 1,
  }).format(v);
}

/** "Chrome on macOS", "Firefox", "macOS", or "Unknown device". */
export function deviceLabel(s: Pick<SessionView, 'browser' | 'os'>): string {
  if (s.browser && s.os) return t('ops.sessions.device', { browser: s.browser, os: s.os });
  return s.browser ?? s.os ?? t('ops.sessions.unknown');
}
