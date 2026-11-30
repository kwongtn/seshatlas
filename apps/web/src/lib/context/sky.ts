// Calendar and sky facts from context snapshots (SPEC §12.2–12.3), as the server computed them. The
// payload is plain JSON on the wire, so each provider's shape is checked before it is read; anything
// else falls back to the snapshot's own rendered text. Type-only imports keep the calendar and
// ephemeris libraries out of the browser bundle.
import type { ContextSnapshot, LunarPayload, MoonPayload } from '@seshatlas/core';
import { zhText } from '../i18n/index.svelte.js';

export type Snapshot = Omit<ContextSnapshot, 'id'>;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

export function lunarPayload(s: Snapshot | undefined): LunarPayload | null {
  const p = s?.provider_id === 'lunar' ? s.payload : null;
  if (!isObj(p) || !isObj(p.date) || !isObj(p.ganzhi) || !isObj(p.solar_term)) return null;
  return typeof p.date.month_name === 'string' && typeof p.date.day_name === 'string'
    ? (p as unknown as LunarPayload)
    : null;
}

export function moonPayload(s: Snapshot | undefined): MoonPayload | null {
  const p = s?.provider_id === 'moon' ? s.payload : null;
  if (!isObj(p)) return null;
  return typeof p.phase === 'string' &&
    typeof p.illumination === 'number' &&
    typeof p.phase_angle === 'number'
    ? (p as unknown as MoonPayload)
    : null;
}

export const byProvider = (snaps: readonly Snapshot[], id: string) =>
  snaps.find((s) => s.provider_id === id);

/** `九月十一`, with `闰` when it is a leap month. */
export const lunarDay = (p: LunarPayload) => `${p.date.month_name}${p.date.day_name}`;

/** The stored text in the UI locale, else English, else whatever there is. */
export function renderedText(s: Snapshot, locale: string): string {
  const t = s.rendered_text;
  // Snapshots store zh-CN and en; zh-TW shows the zh-CN text converted (ADR-0044).
  const simplified =
    locale === 'zh-TW' && t['zh-CN'] !== undefined ? zhText(t['zh-CN'], locale) : undefined;
  return (
    t[locale] ?? simplified ?? t[locale.split('-')[0] ?? ''] ?? t.en ?? Object.values(t)[0] ?? ''
  );
}

/** Whole percent of the lit disc. */
export const litPercent = (p: MoonPayload) => Math.round(p.illumination * 100);

/**
 * The lit part of a moon disc of radius `r` centred on 0,0 (y down), from the phase angle
 * (0 new, 180 full; waxing is lit on the right, as seen from the northern hemisphere).
 */
export function moonLitPath(phaseAngle: number, illumination: number, r: number): string {
  const k = Math.min(1, Math.max(0, illumination));
  if (k < 0.005) return '';
  const rx = Math.abs(1 - 2 * k) * r;
  const waxing = ((phaseAngle % 360) + 360) % 360 < 180;
  const gibbous = k > 0.5;
  // Outer edge: the lit half; back along the terminator, bulging out for gibbous, in for crescent.
  const outer = waxing ? 1 : 0;
  const inner = waxing === gibbous ? 1 : 0;
  const f = (n: number) => Number(n.toFixed(3));
  return `M0 ${-r} A${r} ${r} 0 0 ${outer} 0 ${r} A${f(rx)} ${r} 0 0 ${inner} 0 ${-r}Z`;
}

/**
 * A point `angle` degrees clockwise from the top at distance `r` from 0,0 (y down), to two decimals: the two ring pictures place
 * everything with it. `+ 0` turns a negative zero into 0, so no path reads `-0`.
 */
export function ringPoint(angle: number, r: number): { x: number; y: number } {
  const a = (angle * Math.PI) / 180;
  const f = (n: number) => Number(n.toFixed(2)) + 0;
  return { x: f(r * Math.sin(a)), y: f(-r * Math.cos(a)) };
}
