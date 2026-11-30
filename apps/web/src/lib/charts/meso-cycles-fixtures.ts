// Test fixtures of the Mesoamerican cycles picture (MM.D, wave 3). The payloads are core's real ones (`mesoamericanPayloadOf` of
// `cycles-fixtures.ts`: the built-in pack, computed here, not published values; the provider writes `labels.day_signs` and
// `labels.haab_months` since round R-3a5). 2012-12-21 is the published one: Long Count 13.0.0.0.0, Calendar Round 4 Ajaw 3 K'ank'in
// (SPEC 12.9); its position 160 of 260 is computed. 2026-03-29 is the last day of the five-day period (Wayeb, day 4, position 365).
import type { MesoamericanPayload } from '@seshatlas/core';
import { guide, guideList, scopeView, term } from '../../test/fixtures-guides.js';

/** The payload as a chart stored before round R-3a5 holds it: neither list of names (the typed state `not_stored`). */
export function storedBefore(p: MesoamericanPayload): MesoamericanPayload {
  const old = structuredClone(p);
  delete (old.labels as Partial<MesoamericanPayload['labels']>).day_signs;
  delete (old.labels as Partial<MesoamericanPayload['labels']>).haab_months;
  return old;
}

const from = {
  guide: 'mesoamerican-glossary',
  version: '1.0.0',
  name: 'Mesoamerican calendars glossary',
  builtin: true,
  locale: 'en',
};
/** The terms the picture's `meso:*` ids name: the names and short texts of the shipped `mesoamerican-glossary` (en.yaml), word for word. */
export const CYCLES_TERMS = scopeView('mesoamerican', {
  'meso:tzolkin': term(
    "Tzolk'in",
    'The 260-day count: a number from 1 to 13 and one of twenty day signs advance together, so each pairing comes round once in 260 days. The picture writes the birth day as position n of 260.',
    { from },
  ),
  'meso:haab': term(
    'Haab',
    'The 365-day year: eighteen periods of 20 days and a last period of 5 days, the Wayeb. The picture writes a Haab day as a day number, counted from 0, and the name of its period.',
    { from },
  ),
  'meso:calendar-round': term(
    'Calendar Round',
    "The pairing of a Tzolk'in day and a Haab day. The same pair returns after 18,980 days, which is 52 Haab years or 73 cycles of the 260-day count. The picture shows both halves of the birth day's pair.",
    { from },
  ),
  'meso:thirteen-day-group': term(
    'Thirteen-day group',
    "One of twenty blocks of 13 days in the 260-day count. Group 1 begins at 1 Imix. The picture shows the group number, 1 to 20, and the birth day's number within it, 1 to 13.",
    { from },
  ),
  'meso:correlation': term(
    'Correlation',
    'A constant that ties the Long Count to the civil calendar: the Julian day number of its start. The pack holds three (584283, 584285, 584286); the picture prints the one used.',
    { from },
  ),
});
export const CYCLES_GUIDES = guideList([
  guide({
    id: 'mesoamerican-glossary',
    ref: 'mesoamerican-glossary@1.0.0',
    name: 'Mesoamerican calendars glossary',
    scope: 'mesoamerican',
    namespaces: ['meso'],
  }),
]);
