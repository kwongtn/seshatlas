// M6 helpers: people with birth data recorded through the API, and the screenshot folder of the M6 walk.
// The expected values in the specs are the verified core fixtures: `fixtures/providers/golden/*` and
// `packages/core/src/providers/{ziwei,bazi,western}.test.ts` (the iztro sample chart, derived by hand there).
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Diary } from '../fixtures.js';

/** 2000-08-16 04:00 (寅时), female: 命宫 午 (壬午), 身宫 戌, 木三局, 破军 / 文昌; 庚辰 甲申 丙午 庚寅; Sun in Leo. */
export const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.687 },
} as const;

/** What a chart of `BORN` (female) must show; the strings are the chart's own (zh-CN names). */
export const CHART = {
  soul: '破军',
  body: '文昌',
  five: '木三局',
  ganzhi: '庚辰 甲申 丙午 庚寅',
  lunar: '二〇〇〇年七月十七',
  pillars: ['庚辰', '甲申', '丙午', '庚寅'],
  dayMaster: '丙 火, 阳',
} as const;

export interface PersonRow {
  id: string;
  name: string;
  pseudonym: string;
}

export function person(diary: Diary, name: string, over: Record<string, unknown> = {}) {
  return diary.send<PersonRow>('POST', '/api/entities', {
    type: 'person',
    name,
    gender: 'female',
    birth: BORN,
    ...over,
  });
}

/** `M6_SHOTS=<dir>`: where the screenshot walk writes (nothing is committed); null when not asked for. */
export function shotsDir(...parts: string[]): string | null {
  const root = process.env.M6_SHOTS;
  if (!root) return null;
  const dir = join(root, ...parts);
  mkdirSync(dir, { recursive: true });
  return dir;
}
