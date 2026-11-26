// Pure helpers for the People and things screens (SPEC §5.9, §9): the form drafts and their wire
// bodies, the 农历 → 公历 search over the server's lunar provider (no calendar library in the
// browser), server findings mapped to fields, and labels for 农历 dates and consent.
import {
  type BirthReliability,
  type ClientWrite,
  type ConsentStatus,
  type ContextPreview,
  type CreateEntity,
  type EntityView,
  isAppError,
  isValidTimeZone,
  Locale,
  Spellings,
  wallClock,
  zonedTimestamp,
} from '@seshatlas/core';
import { z } from 'zod';
import { fieldErrors } from '../errors.js';
import { type MessageKey, t } from '../i18n/index.svelte.js';
import { settings } from '../settings.svelte.js';

export const ENTITY_TYPES = [
  'person',
  'pet',
  'property',
  'project',
  'event',
  'organization',
  'other',
] as const;
export type EntityKind = (typeof ENTITY_TYPES)[number];
export const isEntityKind = (s: string): s is EntityKind =>
  (ENTITY_TYPES as readonly string[]).includes(s);

export const TIME_KNOWN = ['exact', 'approximate', 'date_only', 'unknown'] as const;
export type TimeKnown = (typeof TIME_KNOWN)[number];
/** No time is asked for these. */
export const hidesTime = (k: TimeKnown) => k === 'date_only' || k === 'unknown';
// An unknown time is stored as midday in both calendars, so a date-only entry is the same instant
// whichever calendar it was typed in, and far from midnight and DST edges.
const NOON = '12:00';

// ---- The list's URL (`q`, repeatable `type`, `is_client=true`, `deleted=only`) ----

export interface ListFilter {
  q: string;
  types: EntityKind[];
  clients: boolean;
  trash: boolean;
}

export function readListQuery(p: Pick<URLSearchParams, 'get' | 'getAll'>): ListFilter {
  return {
    q: (p.get('q') ?? '').trim().slice(0, 200),
    types: [...new Set(p.getAll('type').filter(isEntityKind))],
    clients: p.get('is_client') === 'true',
    trash: p.get('deleted') === 'only',
  };
}

export function listSearch(f: ListFilter): string {
  const s = new URLSearchParams();
  if (f.q) s.set('q', f.q);
  for (const type of f.types) s.append('type', type);
  if (f.clients) s.set('is_client', 'true');
  if (f.trash) s.set('deleted', 'only');
  return s.toString();
}

/** `GET /api/entities` query for a filter. */
export const listQuery = (f: ListFilter) => ({
  ...(f.q ? { q: f.q } : {}),
  ...(f.types.length ? { type: f.types } : {}),
  ...(f.clients ? { is_client: true } : {}),
  deleted: f.trash ? ('only' as const) : ('exclude' as const),
});

// ---- 农历 names ----

export interface LunarYmd {
  year: number;
  month: number;
  day: number;
  leap_month: boolean;
}

const MONTHS = [
  '正月',
  '二月',
  '三月',
  '四月',
  '五月',
  '六月',
  '七月',
  '八月',
  '九月',
  '十月',
  '十一月',
  '十二月',
];
const DIGITS = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

/** `正月` … `十二月`, `闰六月` (as the lunar provider writes them). */
export const lunarMonthName = (month: number, leap = false) =>
  `${leap ? '闰' : ''}${MONTHS[month - 1] ?? String(month)}`;

/** `初一` … `初十`, `十一` … `二十`, `廿一` … `三十`. */
export function lunarDayName(day: number): string {
  if (day <= 10) return `初${DIGITS[day] ?? ''}`;
  if (day < 20) return `十${DIGITS[day - 10] ?? ''}`;
  if (day === 20) return '二十';
  if (day < 30) return `廿${DIGITS[day - 20] ?? ''}`;
  return '三十';
}

/** `2025年闰六月初一`. */
export const lunarLabel = (l: LunarYmd) =>
  `${l.year}年${lunarMonthName(l.month, l.leap_month)}${lunarDayName(l.day)}`;

const LunarPayload = z.object({
  date: z.object({
    year: z.number(),
    month: z.number(),
    day: z.number(),
    leap_month: z.boolean(),
  }),
  ganzhi: z.object({ year: z.string() }),
});
export type LunarFacts = z.infer<typeof LunarPayload>;

/** The lunar snapshot of a `GET /api/context` answer; null when the provider is off. */
export function lunarOfPreview(p: ContextPreview): LunarFacts | null {
  const s = p.snapshots.find((x) => x.provider_id === 'lunar');
  const r = s ? LunarPayload.safeParse(s.payload) : null;
  return r?.success ? r.data : null;
}

/** The `datetime` for a civil date and wall time in `tz` (the offset `tz` has then). */
export const instantOf = (date: string, time: string, tz: string) =>
  zonedTimestamp(`${date}T${time}`, tz);

// ---- Birth data (SPEC §9) ----

export interface BirthDraft {
  calendar: 'none' | 'solar' | 'lunar';
  time_known: TimeKnown;
  /** Solar: YYYY-MM-DD. */
  date: string;
  /** HH:mm (both calendars); ignored when `hidesTime`. */
  time: string;
  lunar_year: number | null;
  lunar_month: string;
  lunar_day: string;
  leap_month: boolean;
  tz: string;
  place: string;
  lat: number | null;
  lon: number | null;
  source: string;
  /** Not editable here; kept so a save does not drop the grade an Adopt (MRE) wrote. */
  reliability: BirthReliability | '';
}

type Stored = Pick<EntityView, 'birth' | 'birth_lunar'>;

/** The form state of a stored birth; a 农历 entry comes back as 农历 with its wall-clock time. */
export function birthDraft(e: Stored | null, tz: string): BirthDraft {
  const blank: BirthDraft = {
    calendar: 'none',
    time_known: 'exact',
    date: '',
    time: '',
    lunar_year: null,
    lunar_month: '1',
    lunar_day: '1',
    leap_month: false,
    tz,
    place: '',
    lat: null,
    lon: null,
    source: '',
    reliability: '',
  };
  const b = e?.birth;
  if (!b) return blank;
  const wall = wallClock(b.datetime, b.tz);
  const l = e.birth_lunar;
  return {
    ...blank,
    calendar: b.calendar === 'lunar' && l ? 'lunar' : 'solar',
    time_known: b.time_known,
    date: wall.slice(0, 10),
    time: hidesTime(b.time_known) ? '' : wall.slice(11, 16),
    lunar_year: l?.year ?? null,
    lunar_month: String(l?.month ?? 1),
    lunar_day: String(l?.day ?? 1),
    leap_month: l?.leap_month ?? false,
    tz: b.tz,
    place: b.location?.name ?? '',
    lat: b.location?.lat ?? null,
    lon: b.location?.lon ?? null,
    source: b.source ?? '',
    reliability: b.reliability ?? '',
  };
}

export type BirthBody = NonNullable<CreateEntity['birth']>;
/** Client-side findings, keyed like the server's pointers (`birth/lunar`, `birth/location/lat`). */
export type Findings = Map<string, MessageKey>;

const num = (n: number | null): n is number => typeof n === 'number' && Number.isFinite(n);

/** The BirthInput the server takes, or the findings that stop it. */
export function birthBody(d: BirthDraft): { birth: BirthBody | null; errors: Findings } {
  const errors: Findings = new Map();
  if (d.calendar === 'none') return { birth: null, errors };
  const time = hidesTime(d.time_known) ? NOON : d.time;
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
    errors.set('birth/time', 'entities.birth.timeRequired');
  if (!isValidTimeZone(d.tz)) errors.set('birth/tz', 'entities.birth.tzInvalid');
  const lat = num(d.lat) ? d.lat : null;
  const lon = num(d.lon) ? d.lon : null;
  if (lat !== null && Math.abs(lat) > 90)
    errors.set('birth/location/lat', 'entities.birth.latRange');
  if (lon !== null && Math.abs(lon) > 180)
    errors.set('birth/location/lon', 'entities.birth.lonRange');
  if ((lat === null) !== (lon === null))
    errors.set(lat === null ? 'birth/location/lat' : 'birth/location/lon', 'entities.birth.pair');
  const place = d.place.trim();
  if (place.length > 200) errors.set('birth/location/name', 'entities.birth.placeTooLong');
  const source = d.source.trim();
  if (source.length > 500) errors.set('birth/source', 'entities.birth.sourceTooLong');
  const coords = lat !== null && lon !== null ? { lat, lon } : {};
  const location = place || lat !== null ? { ...(place ? { name: place } : {}), ...coords } : null;
  const common = {
    tz: d.tz,
    time_known: d.time_known,
    ...(location ? { location } : {}),
    ...(source ? { source } : {}),
    ...(d.reliability ? { reliability: d.reliability } : {}),
  };
  if (d.calendar === 'solar') {
    const validDate = /^\d{4}-\d{2}-\d{2}$/.test(d.date);
    let datetime: string | null = null;
    if (validDate && !errors.has('birth/time') && !errors.has('birth/tz')) {
      try {
        datetime = instantOf(d.date, time, d.tz);
      } catch {
        errors.set('birth/datetime', 'entities.birth.dateRequired');
      }
    }
    if (!validDate) errors.set('birth/datetime', 'entities.birth.dateRequired');
    if (errors.size || !datetime) return { birth: null, errors };
    return { birth: { calendar: 'solar', datetime, ...common }, errors };
  }
  const year = d.lunar_year;
  if (!num(year) || !Number.isInteger(year) || year < 1901 || year > 2099)
    errors.set('birth/lunar', 'entities.birth.yearRange');
  if (errors.size || !num(year)) return { birth: null, errors };
  const lunar = {
    year,
    month: Number(d.lunar_month),
    day: Number(d.lunar_day),
    leap_month: d.leap_month,
  };
  return { birth: { calendar: 'lunar', lunar, time, ...common }, errors };
}

/** The lunar date a draft asks for, once its year is in range. */
export function lunarTarget(d: BirthDraft): LunarYmd | null {
  const y = d.lunar_year;
  if (d.calendar !== 'lunar' || !num(y) || !Number.isInteger(y) || y < 1901 || y > 2099)
    return null;
  return {
    year: y,
    month: Number(d.lunar_month),
    day: Number(d.lunar_day),
    leap_month: d.leap_month,
  };
}

// ---- The entity form ----

export type Gender = 'female' | 'male' | 'other';
export type PrivacyClass = 'private' | 'client' | 'public_figure';

export interface EntityDraft {
  type: EntityKind;
  name: string;
  aliases: string[];
  relationship: string;
  summary: string;
  gender: '' | Gender;
  privacy_class: PrivacyClass;
  is_client: boolean;
  pseudonym: string;
  birth: BirthDraft;
  /** MM.7.1, a property's facing in degrees as typed: no default, no suggestion. */
  facing: number | null;
  /** '' (not set) or '1' to '9'. */
  period: string;
  /** MM.3c.1, how the name is written for the letter-counting views, as typed: never taken from the name. */
  spelling_latin: string;
  spelling_hebrew: string;
}

export function entityDraft(e: EntityView | null, tz: string): EntityDraft {
  return {
    type: e?.type ?? 'person',
    name: e?.name ?? '',
    aliases: [...(e?.aliases ?? [])],
    relationship: e?.relationship ?? '',
    summary: e?.summary ?? '',
    gender: e?.gender ?? '',
    privacy_class: e?.privacy_class ?? 'private',
    is_client: e?.is_client ?? false,
    pseudonym: e?.pseudonym ?? '',
    birth: birthDraft(e, tz),
    facing: e?.property?.facing_degrees ?? null,
    period: e?.property?.period === undefined ? '' : String(e.property.period),
    spelling_latin: e?.spellings?.latin ?? '',
    spelling_hebrew: e?.spellings?.hebrew ?? '',
  };
}

/**
 * The `spellings` write: the fields that hold something, cleaned by core's own `Spellings` rules (NFC, trim, 1 to 200
 * characters, no control character; Hebrew without points, accents and direction marks), so a pointed paste saves as
 * the server would keep it. null for none (clears a stored one).
 */
function spellingsBody(d: EntityDraft): { spellings: EntityBody['spellings']; errors: Findings } {
  const errors: Findings = new Map();
  const typed = {
    ...(d.spelling_latin.trim() ? { latin: d.spelling_latin } : {}),
    ...(d.spelling_hebrew.trim() ? { hebrew: d.spelling_hebrew } : {}),
  };
  if (!Object.keys(typed).length) return { spellings: null, errors };
  const r = Spellings.safeParse(typed);
  if (r.success) return { spellings: r.data, errors };
  for (const { path } of r.error.issues)
    errors.set(
      `spellings/${String(path[0])}`,
      path[0] === 'hebrew'
        ? 'entities.form.spellingHebrewInvalid'
        : 'entities.form.spellingLatinInvalid',
    );
  return { spellings: null, errors };
}

/**
 * The `property` write: the two numbers as typed, or null for none. Only a property entity has them; another type sends
 * `property: null` only to clear facts that were typed (a type changed from property), else nothing at all.
 */
function propertyBody(d: EntityDraft): { property?: EntityBody['property']; errors: Findings } {
  const errors: Findings = new Map();
  const facing = num(d.facing) ? d.facing : null;
  if (d.facing !== null && (facing === null || facing < 0 || facing >= 360))
    errors.set('property/facing_degrees', 'entities.form.facingInvalid');
  const held = facing !== null || d.period !== '';
  if (d.type !== 'property') return { ...(held ? { property: null } : {}), errors };
  return {
    property: held
      ? {
          ...(facing === null ? {} : { facing_degrees: facing }),
          ...(d.period === '' ? {} : { period: Number(d.period) }),
        }
      : null,
    errors,
  };
}

export type EntityBody = Omit<CreateEntity, 'birth'> & { birth: BirthBody | null };

/** The create body (the pseudonym left out when empty, so the server assigns one). */
export function entityBody(
  d: EntityDraft,
  editing: boolean,
): { body: EntityBody; errors: Findings } {
  const { birth, errors } = birthBody(d.birth);
  const { property, errors: propertyErrors } = propertyBody(d);
  for (const [k, v] of propertyErrors) errors.set(k, v);
  const { spellings, errors: spellingErrors } = spellingsBody(d);
  for (const [k, v] of spellingErrors) errors.set(k, v);
  const name = d.name.trim();
  if (!name) errors.set('name', 'entities.form.nameRequired');
  else if (name.length > 200) errors.set('name', 'entities.form.nameTooLong');
  const relationship = d.relationship.trim();
  if (relationship.length > 100) errors.set('relationship', 'entities.form.relationshipTooLong');
  const pseudonym = d.pseudonym.trim();
  if (pseudonym && [...pseudonym].length < 2)
    errors.set('pseudonym', 'entities.form.pseudonymShort');
  else if (pseudonym.length > 60) errors.set('pseudonym', 'entities.form.pseudonymTooLong');
  else if (!pseudonym && editing) errors.set('pseudonym', 'entities.form.pseudonymRequired');
  const body: EntityBody = {
    type: d.type,
    name,
    aliases: d.aliases,
    relationship: relationship || null,
    summary: d.summary,
    privacy_class: d.privacy_class,
    is_client: d.is_client,
    gender: d.gender || null,
    // On create, none is the server's default; on edit, null is kept so that clearing a stored one is a change.
    ...(spellings === null && !editing ? {} : { spellings }),
    birth,
    ...(property === undefined ? {} : { property }),
    ...(pseudonym ? { pseudonym } : {}),
  };
  return { body, errors };
}

/** The fields of `body` that differ from `before` (a PATCH sends only what the person changed). */
export function changedFields(body: EntityBody, before: EntityBody): Partial<EntityBody> {
  return Object.fromEntries(
    Object.entries(body).filter(
      ([k, v]) => JSON.stringify(v) !== JSON.stringify(before[k as keyof EntityBody]),
    ),
  ) as Partial<EntityBody>;
}

/** A name or alias as written: NFC, trimmed, inner spaces collapsed. */
export const cleanName = (s: string) => s.normalize('NFC').trim().replace(/\s+/g, ' ');

/**
 * Aliases worth offering for a person's name: the first name, then the capital initials. Only words
 * that start with a Latin letter count (a 王小明 part is ignored), and two such words are needed.
 * Anything already an alias, or the name itself, is left out (case-insensitively). Never applied
 * silently: the form shows them as chips. shortcut: splits on whitespace only, so "Mary-Jane
 * Watson" gives "Mary-Jane" and "MW"; upgrade when real names show it matters.
 */
export function suggestAliases(name: string, existing: readonly string[]): string[] {
  const words = cleanName(name)
    .split(' ')
    .filter((w) => /^(?=\p{L})\p{Script=Latin}/u.test(w));
  if (words.length < 2) return [];
  // NFD first: the capital of "Émile" is E, as it is typed on a keyboard without accents.
  const initials = words.map((w) => w.normalize('NFD')[0]?.toUpperCase()).join('');
  const taken = new Set([cleanName(name), ...existing].map((s) => s.toLowerCase()));
  // A one-letter first name is no use: redaction ignores terms under two characters.
  return [...new Set([words[0] as string, initials])]
    .filter((s) => [...s].length >= 2 && !taken.has(s.toLowerCase()))
    .slice(0, 2);
}

// ---- Server findings ----

const CODE_KEYS: Record<string, MessageKey> = {
  LUNAR_DATE_INVALID: 'entities.birth.lunarInvalidServer',
  PSEUDONYM_IS_NAME: 'entities.form.pseudonymIsName',
  PSEUDONYM_TOO_SHORT: 'entities.form.pseudonymShort',
  LAT_LON_PAIR: 'entities.birth.pair',
  LOCATION_EMPTY: 'entities.birth.locationEmpty',
  OFFSET_TZ_MISMATCH: 'entities.birth.tzInvalid',
  TZ_UNKNOWN: 'entities.birth.tzInvalid',
  FACING_INVALID: 'entities.form.facingInvalid',
  PERIOD_INVALID: 'entities.form.periodInvalid',
  // One code for both fields: the Hebrew pointer gets its own message below.
  SPELLING_INVALID: 'entities.form.spellingLatinInvalid',
};

/** Field messages by pointer (`pseudonym`, `birth/lunar`), in the UI's words where the code is known. */
export function serverFindings(e: unknown): Map<string, string> {
  const out = fieldErrors(e);
  if (!isAppError(e)) return out;
  if (e.code === 'PSEUDONYM_TAKEN') out.set('pseudonym', t('entities.form.pseudonymTaken'));
  // M9: the client fields (a write that the server refused whole).
  if (e.code === 'FIELD_KEY_REQUIRED')
    out.set('client/contact', t('professional.client.keyRequired'));
  if (e.code === 'CLIENT_REQUIRED') out.set('is_client', t('professional.client.errRequired'));
  if (e.code === 'CLIENT_DATA_PRESENT') out.set('is_client', t('professional.client.errPresent'));
  // MM.7.1: the facts belong to the type Property; the form sends none for another type, so this is a stale form.
  if (e.code === 'PROPERTY_NOT_ALLOWED') out.set('type', t('entities.form.propertyNotAllowed'));
  for (const d of e.errors) {
    const key =
      d.code === 'SPELLING_INVALID' && d.pointer?.endsWith('/hebrew')
        ? 'entities.form.spellingHebrewInvalid'
        : CODE_KEYS[d.code];
    if (d.pointer && key) out.set(d.pointer.replace(/^\/(body|query|params)\//, ''), t(key));
  }
  return out;
}

/** The message at `key` or, with `nested`, at any pointer under it (`aliases/2`). */
export function findingAt(m: Map<string, string>, key: string, nested = false): string | undefined {
  const own = m.get(key);
  if (own || !nested) return own;
  for (const [k, v] of m) if (k.startsWith(`${key}/`)) return v;
  return undefined;
}

// ---- Labels ----

export const consentTone = (s: ConsentStatus) =>
  s === 'missing' || s === 'refused' ? 'danger' : s === 'granted' ? 'success' : 'neutral';

export function formatBytes(bytes: number, locale: string): string {
  const [n, unit] =
    bytes >= 1_000_000
      ? [bytes / 1_000_000, 'megabyte']
      : bytes >= 1000
        ? [bytes / 1000, 'kilobyte']
        : [bytes, 'byte'];
  return new Intl.NumberFormat(locale, { style: 'unit', unit, maximumFractionDigits: 1 }).format(n);
}

// ---- Client fields (M9 Professional, docs/handoffs/m9-contracts.md section 2; B1 for the wire rules) ----

/** True while `settings.professional.enabled` is on (off by default: a one-person diary never sees the client fields). */
export const professionalOn = () => settings.current?.professional?.enabled === true;

/** `EntityView.client` as the server sends it (every key present; typed partial in core). */
export type StoredClient = EntityView['client'];

export interface ClientDraft {
  contact: string;
  preferred_language: string;
  intake_notes: string;
  referral_source: string;
  /** Empty means never. A number input gives `null` when empty. */
  purge_after_months: number | null;
}

export const CLIENT_KEYS = [
  'contact',
  'preferred_language',
  'intake_notes',
  'referral_source',
  'purge_after_months',
] as const;
type ClientKey = (typeof CLIENT_KEYS)[number];

/** A stored contact the server cannot open (no usable `SESHATLAS_FIELD_KEY`): it is never sent back and never edited. */
export const clientLocked = (c: StoredClient) => c?.contact_locked === true;

export function clientDraft(c: StoredClient): ClientDraft {
  return {
    contact: c?.contact ?? '',
    preferred_language: c?.preferred_language ?? '',
    intake_notes: c?.intake_notes ?? '',
    referral_source: c?.referral_source ?? '',
    purge_after_months: c?.purge_after_months ?? null,
  };
}

/** The client keys that hold something, in the form's order (a locked contact holds something). */
export function clientHeld(c: StoredClient): ClientKey[] {
  if (!c) return [];
  return CLIENT_KEYS.filter((k) =>
    k === 'contact' ? !!c.contact || c.contact_locked === true : c[k] != null,
  );
}

const LIMITS = { contact: 500, intake_notes: 5000, referral_source: 200 } as const;
const LIMIT_KEYS = {
  contact: 'professional.client.contactTooLong',
  intake_notes: 'professional.client.intakeTooLong',
  referral_source: 'professional.client.referralTooLong',
} as const satisfies Record<keyof typeof LIMITS, MessageKey>;

/**
 * The `client` of a write: only the keys that differ from what is stored (an absent key keeps its value, so nothing
 * unchanged is re-sent), an emptied box as `null` (clears it), and never `contact` while it is locked. `write` is
 * `undefined` when nothing changed. The keys of `errors` are pointers (`client/contact`).
 */
export function clientWrite(
  d: ClientDraft,
  stored: StoredClient,
): { write: ClientWrite | undefined; errors: Findings } {
  const errors: Findings = new Map();
  const text = (s: string) => s.trim() || null;
  const next: Record<ClientKey, string | number | null> = {
    contact: text(d.contact),
    preferred_language: text(d.preferred_language),
    intake_notes: text(d.intake_notes),
    referral_source: text(d.referral_source),
    purge_after_months: d.purge_after_months,
  };
  const locked = clientLocked(stored);
  for (const k of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    const v = next[k] as string | null;
    if (v !== null && v.length > LIMITS[k] && !(k === 'contact' && locked))
      errors.set(`client/${k}`, LIMIT_KEYS[k]);
  }
  const lang = next.preferred_language as string | null;
  if (lang !== null && (lang.length > 35 || !Locale.safeParse(lang).success))
    errors.set('client/preferred_language', 'professional.client.languageInvalid');
  const months = d.purge_after_months;
  if (months !== null && !(Number.isInteger(months) && months >= 1 && months <= 240))
    errors.set('client/purge_after_months', 'professional.client.retentionRange');
  const changed = CLIENT_KEYS.filter(
    (k) => !(k === 'contact' && locked) && next[k] !== (stored?.[k] ?? null),
  );
  const write = Object.fromEntries(changed.map((k) => [k, next[k]])) as ClientWrite;
  return { write: changed.length ? write : undefined, errors };
}
