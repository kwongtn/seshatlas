// The steps of a case, and the last one the person was on (a per-viewer convenience: it lives in this browser only, and the helpers of
// `lib/storage.ts` guard every access, so a private window or blocked storage just means the default step). The key sits under `recent:`,
// which sign-out already clears.
import { readJson, writeJson } from '#lib/storage.js';

export const SCREENS = ['setup', 'questions', 'events', 'candidates', 'review'] as const;
export type Screen = (typeof SCREENS)[number];

const key = (id: string) => `recent:rectify-screen:${id}`;

export const screenOf = (pathname: string): Screen | null =>
  SCREENS.find((s) => pathname.replace(/\/$/, '').endsWith(`/${s}`)) ?? null;

export function rememberScreen(id: string, screen: Screen): void {
  writeJson(key(id), screen);
}

export function recallScreen(id: string): Screen | null {
  const v = readJson<string>(key(id));
  return SCREENS.find((s) => s === v) ?? null;
}

/** Questions when the case already has an answer, else Set-up. */
export const defaultScreen = (answerCount: number): Screen =>
  answerCount > 0 ? 'questions' : 'setup';
