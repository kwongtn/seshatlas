// MRE.3 T2: shared pieces of the adopt, privacy and accessibility specs. A person with birth data, and a case about that person that is
// narrow enough for the browser to search at once (a one-day range, a written clock span): the candidates screen then has windows to adopt.
// Everything goes through the real API; the screens are driven by the specs. mre.ts (T0) holds the generic case helpers.

import type { Page } from '@playwright/test';
import type { CaseView } from '../../packages/core/src/rectify/api.js';
import { type Diary, expect, openApp } from '../fixtures.js';
import { KL } from './mre.js';
import { pressRunIfAsked } from './mre-flow.js';

/** A birth the owner marked exact: a documented value, so adopting over it needs the typed code. */
export const DOCUMENTED = {
  calendar: 'solar',
  datetime: '1990-03-01T06:10:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.687 },
} as const;

/** A birth from memory: not documented, so adopting over it needs no code. */
export const REMEMBERED = {
  calendar: 'solar',
  datetime: '1990-03-01T06:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'approximate',
  location: { name: 'Kuala Lumpur', lat: 3.139, lon: 101.687 },
} as const;

/** One day and one written clock span: a handful of windows, found in well under a second. */
export const NARROW_ANSWERS = {
  doc_birth_date: {
    state: 'answered',
    value: { kind: 'date_range', from: '1990-03-01', to: '1990-03-01' },
    confidence: 'certain',
  },
  doc_birth_clock: {
    state: 'answered',
    value: { kind: 'clock', from: '06:00', to: '06:30' },
    precision: '5min',
    confidence: 'certain',
  },
} as const;

export interface PersonView {
  id: string;
  name: string;
  birth: {
    datetime: string;
    tz: string;
    time_known: string;
    reliability?: string;
    source?: string;
    location?: { name?: string } | null;
  } | null;
}

export function makePerson(diary: Diary, name: string, birth: Record<string, unknown>) {
  return diary.send<PersonView>('POST', '/api/entities', {
    type: 'person',
    name,
    gender: 'female',
    birth,
  });
}

export const readPerson = (diary: Diary, id: string) =>
  diary.get<{ entity: PersonView }>(`/api/entities/${id}`).then((r) => r.entity);

/** A case about `entityId` with the narrow answers and Kuala Lumpur as its place. `over` replaces the title, notes and answers. */
export function narrowCase(
  diary: Diary,
  entityId: string | null,
  over: { title?: string; answers?: Record<string, unknown> } = {},
) {
  return diary.send<CaseView>('POST', '/api/rectify/cases', {
    title: over.title ?? 'Narrow case',
    ...(entityId ? { entity_id: entityId } : {}),
    settings: { places: [KL], gender: 'female' },
    answers: over.answers ?? NARROW_ANSWERS,
  });
}

/**
 * Opens the candidates screen and waits until its search has run (a window with its Adopt button) and the run store's one write of the
 * case (it records the civil-time source with a debounced PATCH, about 600 ms after the search starts) has landed. That write replaces
 * the case on the screen, so a dialog opened before it would be re-read mid-use.
 */
export async function openCandidates(page: Page, caseId: string, adopt = 'Adopt this window') {
  const recorded = page
    .waitForResponse(
      (r) => r.request().method() === 'PATCH' && r.url().endsWith(`/api/rectify/cases/${caseId}`),
      { timeout: 8000 },
    )
    .catch(() => null);
  await openApp(page, `/rectify/${caseId}/candidates`);
  // A search that waits for a press (the estimate follows how busy the machine is) is started the way a person would.
  await expect
    .poll(
      async () => {
        await pressRunIfAsked(page);
        return page.getByRole('button', { name: adopt }).first().isVisible();
      },
      { timeout: 30_000, message: 'a window with its Adopt button' },
    )
    .toBe(true);
  await recorded;
  await expect(page.getByRole('button', { name: adopt }).first()).toBeVisible();
}
