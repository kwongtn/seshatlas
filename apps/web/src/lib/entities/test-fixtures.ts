// Test data for the entity screens (tests only): records that pass the real response schemas, and a
// stand-in for `GET /api/context` whose lunar snapshot comes from the core provider (`lunarFacts`).
import {
  type ContextPreview,
  type EntityDetail,
  type EntitySummary,
  type EntityView,
  type LunarToSolar,
  lunarFacts,
  zonedTimestamp,
} from '@seshatlas/core';

export const AT = '2026-10-31T17:48:00+08:00';
export const TZ = 'Asia/Kuala_Lumpur';
/** A valid UUIDv7-shaped id for entities and their children; `kind` is one hex digit. */
export const eid = (n: number, kind = 'e') =>
  `0192f3b2-7c1e-7${kind}00-8000-${String(n).padStart(12, '0')}`;

export function entityView(overrides: Partial<EntityView> = {}): EntityView {
  return {
    id: eid(1),
    type: 'person',
    name: 'Alex Tan',
    aliases: ['Alex', '小亚'],
    relationship: 'colleague',
    summary: 'Works with me on the **platform** migration.',
    pseudonym: 'Person A',
    privacy_class: 'private',
    is_client: false,
    consent: null,
    gender: null,
    birth: {
      datetime: '2025-07-25T09:30:00+08:00',
      tz: TZ,
      time_known: 'exact',
      calendar: 'lunar',
    },
    birth_lunar: { year: 2025, month: 6, day: 1, leap_month: true },
    links: [],
    created_at: AT,
    updated_at: AT,
    deleted_at: null,
    ...overrides,
  };
}

export function entitySummary(overrides: Partial<EntitySummary> = {}): EntitySummary {
  return {
    id: eid(1),
    type: 'person',
    name: 'Alex Tan',
    aliases: ['Alex', '小亚'],
    relationship: 'colleague',
    pseudonym: 'Person A',
    is_client: false,
    consent_status: 'not_required',
    story_count: 2,
    reading_count: 5,
    created_at: AT,
    updated_at: AT,
    deleted_at: null,
    ...overrides,
  };
}

export function entityDetail(
  entity: EntityView = entityView(),
  overrides: Partial<EntityDetail> = {},
): EntityDetail {
  const status = entity.consent
    ? entity.consent.llm_export
      ? 'granted'
      : 'refused'
    : entity.is_client
      ? 'missing'
      : 'not_required';
  return {
    entity,
    consent: {
      status,
      export_allowed: status === 'granted' || status === 'not_required',
      redaction_min: entity.consent?.redaction_min ?? (entity.is_client ? 'pseudonymize' : 'none'),
      history: [],
    },
    stories: [],
    readings: { items: [], next_cursor: null },
    reading_count: 0,
    related: [],
    derived_charts: [],
    chart_states: [],
    left_system: { exports: [], entity_exports: [] },
    ...overrides,
  };
}

/** `GET /api/context` as the server answers it, with only the lunar snapshot (or none: provider off). */
export function contextPreview(datetime: string, tz: string, lunar = true): ContextPreview {
  if (!lunar) return { providers: [], snapshots: [] };
  return {
    providers: ['lunar'],
    snapshots: [
      {
        provider_id: 'lunar',
        provider_version: '1.0',
        input_hash: `sha256:${'b'.repeat(64)}`,
        as_of: datetime,
        location: null,
        payload: lunarFacts({ occurred_at: datetime, tz }),
        rendered_text: { en: 'Lunar facts' },
        created_at: AT,
      },
    ],
  };
}

/**
 * `GET /api/birth/lunar-to-solar` as the server answers it: the civil day (searched over the core
 * lunar provider, which is what the server's converter agrees with) or `found: false`.
 */
export function lunarToSolar(q: {
  year: number;
  month: number;
  day: number;
  leap_month: boolean;
  time?: string | undefined;
  tz: string;
}): LunarToSolar {
  const DAY = 86_400_000;
  for (let t = Date.UTC(q.year, 0, 15); t < Date.UTC(q.year + 1, 2, 1); t += DAY) {
    const date = new Date(t).toISOString().slice(0, 10);
    const l = lunarFacts({ occurred_at: zonedTimestamp(`${date}T12:00`, q.tz), tz: q.tz }).date;
    if (
      l.year === q.year &&
      l.month === q.month &&
      l.day === q.day &&
      l.leap_month === q.leap_month
    )
      return {
        found: true,
        solar_date: date,
        datetime: zonedTimestamp(`${date}T${q.time ?? '00:00'}`, q.tz),
      };
  }
  return { found: false, solar_date: null, datetime: null };
}
