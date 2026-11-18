// The reading being entered, as the person builds it, and its conversion to the API write bodies.
// Pure: no I/O and no clock (callers pass `now`), so the wizard's rules are unit-tested here.
import {
  type CreateReading,
  type Location,
  type PatchReading,
  type PlacementRole,
  type PositionView,
  type Querent,
  type Reader,
  type Reading,
  readingToDraft,
  type SessionFields,
  type SessionMode,
  toOffsetTimestamp,
  wallClock,
  zonedTimestamp,
} from '@seshatlas/core';
import { type CastDraft, castFromStored, emptyCast, toCastBody } from '../methods/iching.js';

export interface PlacementDraft {
  /** Stored placement id when editing (kept so clarifier links survive), absent for new cards. */
  id?: string | undefined;
  /** Local key for rendering lists; never sent. */
  uid: number;
  role: PlacementRole;
  position_key: string | null;
  clarifies: string | null;
  card_ref: string;
  deck_override: string | null;
  rotation_deg: number;
  face_down: boolean;
  note: string;
}

/**
 * The session fields as the person types them (M9, kind `session`). Numbers are kept as text so a half-typed
 * amount is never turned into another one; `sessionBody` reads them once, when the request is built.
 */
export interface SessionDraft {
  duration_min: string;
  mode: SessionMode;
  fee: string;
  currency: string;
  booking_ref: string;
  client_visible_summary: string;
}

export const emptySession = (): SessionDraft => ({
  duration_min: '',
  mode: 'in_person',
  fee: '',
  currency: '',
  booking_ref: '',
  client_visible_summary: '',
});

/** A stored session as an editable draft; a reading that is not a session starts empty. */
export function sessionToDraft(s: SessionFields | null | undefined): SessionDraft {
  if (!s) return emptySession();
  return {
    duration_min: s.duration_min === null ? '' : String(s.duration_min),
    mode: s.mode,
    fee: s.fee === null ? '' : String(s.fee),
    currency: s.currency ?? '',
    booking_ref: s.booking_ref ?? '',
    client_visible_summary: s.client_visible_summary ?? '',
  };
}

/** A number box's text as a number: empty is null, text that is not a plain amount is NaN (the write schema then refuses it). */
const amount = (text: string, whole: boolean): number | null => {
  const v = text.trim().replace(',', '.');
  if (!v) return null;
  return (whole ? /^\d+$/ : /^(\d+\.?\d*|\.\d+)$/).test(v) ? Number(v) : Number.NaN;
};

/** `POST`/`PATCH` body for `session`: empty boxes are null, the currency is upper case (ISO 4217). */
export function sessionBody(s: SessionDraft): SessionFields {
  return {
    duration_min: amount(s.duration_min, true),
    mode: s.mode,
    fee: amount(s.fee, false),
    currency: s.currency.trim().toUpperCase() || null,
    booking_ref: s.booking_ref.trim() || null,
    client_visible_summary: s.client_visible_summary.trim() || null,
  };
}

export interface ReadingDraft {
  version: 1;
  kind: 'reading' | 'daily_draw' | 'session';
  method: string;
  deck_ref: string | null;
  spread_ref: string | null;
  /** For min/max-card spreads (a line of N). */
  line_cards: number | null;
  querent: Querent;
  /** Who read the cards: you, or a person in the diary. */
  reader: Reader;
  question: string;
  question_category: string;
  tags: string[];
  context_notes: string;
  /** `datetime-local` wall time in `tz`; null means "now" when saved. */
  when: string | null;
  tz: string;
  /** In the order the cards were laid; `sequence` is the index + 1. */
  placements: PlacementDraft[];
  /** Entity ids mentioned (chips and `@` choices); the server adds any `@Name` it finds in the text. */
  mentions: string[];
  /** Where the reading was done; null unless the person added one (SPEC §8.1 step 6). */
  location: Location | null;
  /** I Ching: the technique and the six lines the person entered; null for card methods. */
  cast: CastDraft | null;
  /** The session fields; sent only while `kind` is `session`, kept when the person switches back and forth. */
  session: SessionDraft;
  /** Editing: the stored timestamp, re-sent unchanged unless `when` changed (P3 keeps offsets). */
  original_occurred_at?: string | undefined;
  updated: number;
}

type Installed = { id: string; ref: string; latest: boolean };

export const idOf = (ref: string | null | undefined): string | null =>
  ref ? ref.slice(0, ref.lastIndexOf('@')) : null;

/** The newest installed version of the pack with this id, else any version, else null. */
export function latestRef(
  list: readonly Installed[],
  id: string | null | undefined,
): string | null {
  if (!id) return null;
  return (list.find((x) => x.id === id && x.latest) ?? list.find((x) => x.id === id))?.ref ?? null;
}

/**
 * The deck and spread a new reading starts with (SPEC §8.1, owner decision 5): those of the previous
 * reading of the same method, else the settings' defaults, else the newest deck and no spread. A pack
 * the previous reading used that is no longer installed counts as absent. The person can change both;
 * no card is ever filled in.
 */
export function startingChoice(
  previous: { deck?: { ref: string } | null; spread?: { ref: string } | null } | undefined,
  defaults: { default_deck_id: string | null; default_spread_id: string | null },
  installed: { decks: readonly Installed[]; spreads: readonly Installed[] },
): { deck_ref: string | null; spread_ref: string | null } {
  return {
    deck_ref:
      latestRef(installed.decks, idOf(previous?.deck?.ref)) ??
      latestRef(installed.decks, defaults.default_deck_id) ??
      installed.decks.find((d) => d.latest)?.ref ??
      null,
    spread_ref:
      latestRef(installed.spreads, idOf(previous?.spread?.ref)) ??
      latestRef(installed.spreads, defaults.default_spread_id),
  };
}

let uidSeq = 0;
/** Local list keys (a counter, not randomness). */
export function nextUid(): number {
  uidSeq += 1;
  return uidSeq;
}

export function emptyDraft(options: {
  kind?: ReadingDraft['kind'];
  /** The method (default tarot). I Ching starts with six empty lines: nothing is filled in. */
  method?: string;
  /** I Ching: the technique the person used last time (their own earlier choice). */
  technique?: string | null | undefined;
  tz: string;
  deck_ref?: string | null;
  spread_ref?: string | null;
  querent?: Querent;
  now: number;
}): ReadingDraft {
  return {
    version: 1,
    kind: options.kind ?? 'reading',
    method: options.method ?? 'tarot',
    deck_ref: options.deck_ref ?? null,
    spread_ref: options.spread_ref ?? null,
    line_cards: null,
    querent: options.querent ?? { type: 'self' },
    reader: { type: 'self' },
    question: '',
    question_category: '',
    tags: [],
    context_notes: '',
    when: null,
    tz: options.tz,
    placements: [],
    mentions: [],
    location: null,
    cast: options.method === 'iching' ? emptyCast(options.technique ?? null) : null,
    session: emptySession(),
    updated: options.now,
  };
}

/** The stored reading as an editable draft. */
export function draftFromReading(reading: Reading, now: number): ReadingDraft {
  const d = readingToDraft(reading);
  return {
    version: 1,
    kind: reading.kind,
    method: reading.method,
    deck_ref: reading.deck_ref,
    spread_ref: reading.spread_ref,
    line_cards: null,
    querent: reading.querent,
    reader: reading.reader,
    question: reading.question,
    question_category: reading.question_category ?? '',
    tags: [...reading.tags],
    context_notes: reading.context_notes,
    when: wallClock(reading.occurred_at, reading.tz).slice(0, 16),
    tz: reading.tz,
    placements: (d.placements ?? []).map((p) => ({
      id: p.id,
      uid: nextUid(),
      role: p.role,
      position_key: p.position_key ?? null,
      clarifies: p.clarifies ?? null,
      card_ref: p.card_ref,
      deck_override: p.deck_override ?? null,
      rotation_deg: p.rotation_deg ?? 0,
      face_down: p.face_down ?? false,
      note: p.note ?? '',
    })),
    mentions: [...reading.mentions],
    location: reading.location ? { ...reading.location } : null,
    cast: reading.method === 'iching' ? (castFromStored(reading.cast) ?? emptyCast()) : null,
    session: sessionToDraft(reading.session),
    original_occurred_at: reading.occurred_at,
    updated: now,
  };
}

/** A draft saved on this device before mentions, readers, locations and sessions existed gets their defaults. */
export function restoreDraft(
  saved: Omit<ReadingDraft, 'reader' | 'mentions' | 'location' | 'cast' | 'session'> &
    Partial<Pick<ReadingDraft, 'reader' | 'mentions' | 'location' | 'cast' | 'session'>>,
): ReadingDraft {
  return {
    ...saved,
    reader: saved.reader ?? { type: 'self' },
    mentions: saved.mentions ?? [],
    location: saved.location ?? null,
    cast: saved.cast ?? null,
    session: { ...emptySession(), ...saved.session },
  };
}

/** The same querent (a stored one against the one on the form). */
export const sameQuerent = (a: Querent, b: Querent): boolean =>
  a.type === b.type &&
  (a.type === 'entity' ? a.id === (b as typeof a).id : true) &&
  (a.type === 'anonymous' ? a.label === (b as typeof a).label : true);

/** Position cards by position key. */
export function byPosition(draft: ReadingDraft): Map<string, PlacementDraft> {
  const m = new Map<string, PlacementDraft>();
  for (const p of draft.placements)
    if (p.role === 'position' && p.position_key) m.set(p.position_key, p);
  return m;
}

/** The next empty position in `order`, starting after `after` and wrapping; null when all are filled. */
export function nextEmpty(
  positions: readonly Pick<PositionView, 'key' | 'order'>[],
  draft: ReadingDraft,
  after?: string | null,
): string | null {
  const filled = byPosition(draft);
  const ordered = [...positions].sort((a, b) => a.order - b.order);
  const start = after ? ordered.findIndex((p) => p.key === after) + 1 : 0;
  for (let i = 0; i < ordered.length; i++) {
    const p = ordered[(start + i) % ordered.length] as Pick<PositionView, 'key'>;
    if (!filled.has(p.key)) return p.key;
  }
  return null;
}

/** Puts a card in a position (replacing what was there, keeping its laying order). */
export function placeInPosition(
  draft: ReadingDraft,
  positionKey: string,
  card_ref: string,
  rotation_deg: number,
): ReadingDraft {
  const existing = draft.placements.findIndex(
    (p) => p.role === 'position' && p.position_key === positionKey,
  );
  if (existing >= 0) {
    const placements = [...draft.placements];
    const prev = placements[existing] as PlacementDraft;
    placements[existing] = { ...prev, card_ref, rotation_deg, deck_override: null };
    return { ...draft, placements };
  }
  return {
    ...draft,
    placements: [
      ...draft.placements,
      {
        uid: nextUid(),
        role: 'position',
        position_key: positionKey,
        clarifies: null,
        card_ref,
        deck_override: null,
        rotation_deg,
        face_down: false,
        note: '',
      },
    ],
  };
}

export function addExtra(
  draft: ReadingDraft,
  extra: {
    role: Exclude<PlacementRole, 'position'>;
    card_ref: string;
    rotation_deg: number;
    clarifies: string | null;
    deck_override: string | null;
  },
): ReadingDraft {
  return {
    ...draft,
    placements: [
      ...draft.placements,
      { uid: nextUid(), position_key: null, face_down: false, note: '', ...extra },
    ],
  };
}

/** The Lenormand significator is a single card the person names; naming another replaces it. */
export function setSignificator(draft: ReadingDraft, card_ref: string): ReadingDraft {
  return addExtra(
    { ...draft, placements: draft.placements.filter((p) => p.role !== 'significator') },
    { role: 'significator', card_ref, rotation_deg: 0, clarifies: null, deck_override: null },
  );
}

export function updatePlacement(
  draft: ReadingDraft,
  uid: number,
  patch: Partial<PlacementDraft>,
): ReadingDraft {
  return {
    ...draft,
    placements: draft.placements.map((p) => (p.uid === uid ? { ...p, ...patch } : p)),
  };
}

export function removePlacement(draft: ReadingDraft, uid: number): ReadingDraft {
  const gone = draft.placements.find((p) => p.uid === uid);
  return {
    ...draft,
    // A clarifier that pointed at the removed card by id would dangle; it falls back to its position.
    placements: draft.placements
      .filter((p) => p.uid !== uid)
      .map((p) =>
        gone?.id && p.clarifies === gone.id ? { ...p, clarifies: gone.position_key } : p,
      ),
  };
}

/** card_refs laid more than once in the same deck (SPEC §8.2: allowed, with a warning). */
export function duplicates(draft: ReadingDraft): Set<string> {
  const seen = new Set<string>();
  const dup = new Set<string>();
  for (const p of draft.placements) {
    const key = `${p.deck_override ?? ''}|${p.card_ref}`;
    if (seen.has(key)) dup.add(p.card_ref);
    seen.add(key);
  }
  return dup;
}

export function missingPositions(
  positions: readonly Pick<PositionView, 'key' | 'optional'>[],
  draft: ReadingDraft,
): string[] {
  const filled = byPosition(draft);
  return positions.filter((p) => !p.optional && !filled.has(p.key)).map((p) => p.key);
}

function occurredAt(draft: ReadingDraft, now: number): string {
  if (draft.when) {
    if (
      draft.original_occurred_at &&
      wallClock(draft.original_occurred_at, draft.tz).slice(0, 16) === draft.when
    ) {
      return draft.original_occurred_at;
    }
    return zonedTimestamp(draft.when, draft.tz);
  }
  return toOffsetTimestamp(now, draft.tz);
}

/** `POST /api/readings`. `incomplete` when required positions are empty (SPEC §5.4). */
export function toCreateBody(
  draft: ReadingDraft,
  options: {
    now: number;
    positions: readonly Pick<PositionView, 'key' | 'optional'>[];
    /** The method pack (`id@version`) whose names a cast showed; omitted when none loaded (the server records the active one). */
    method_pack?: string | null | undefined;
  },
): CreateReading {
  // An I Ching reading has a cast and no deck, spread or cards.
  const cast = draft.method === 'iching';
  return {
    kind: draft.kind,
    status: missingPositions(options.positions, draft).length ? 'incomplete' : 'complete',
    method: draft.method,
    occurred_at: occurredAt(draft, options.now),
    tz: draft.tz,
    querent: draft.querent,
    reader: draft.reader,
    question: draft.question.trim(),
    question_category: draft.question_category.trim() || null,
    context_notes: draft.context_notes,
    location: draft.location,
    deck_ref: cast ? null : draft.deck_ref,
    spread_ref: cast ? null : draft.spread_ref,
    cast: cast && draft.cast ? toCastBody(draft.cast) : null,
    ...(cast && options.method_pack ? { method_pack: options.method_pack } : {}),
    placements: (cast ? [] : draft.placements).map((p, i) => ({
      ...(p.id ? { id: p.id } : {}),
      role: p.role,
      position_key: p.role === 'position' ? p.position_key : null,
      clarifies: p.role === 'clarifier' ? p.clarifies : null,
      card_ref: p.card_ref,
      deck_override: p.deck_override,
      rotation_deg: p.rotation_deg,
      sequence: i + 1,
      face_down: p.face_down,
      note: p.note.trim() || null,
    })),
    mentions: draft.mentions,
    tags: draft.tags,
    // Only a session carries the fields (a create of any other kind has none; the server refuses `session` on them).
    ...(draft.kind === 'session' ? { session: sessionBody(draft.session) } : {}),
  };
}

/** `PATCH /api/readings/:id`: every editable field (the server decides whether a revision is due). */
export function toPatchBody(
  draft: ReadingDraft,
  options: {
    now: number;
    positions: readonly Pick<PositionView, 'key' | 'optional'>[];
    expected_revision: number;
    reason?: string | undefined;
  },
): PatchReading {
  const body = toCreateBody(draft, options);
  const reason = options.reason?.trim();
  // A patch merges: a session turned back into a reading must clear the stored fields, or the server refuses (SESSION_ONLY).
  return {
    session: null,
    ...body,
    expected_revision: options.expected_revision,
    ...(reason ? { reason } : {}),
  };
}
