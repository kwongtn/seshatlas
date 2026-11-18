import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { SessionFields } from './professional.js';
import {
  CreateReading,
  type CreateReading as CreateReadingInput,
  coreChanged,
  mergeReadingPatch,
  PatchReading,
  Reading,
  readingToDraft,
} from './reading.js';

/** Issue codes with paths, as the API reports them (`params.code` for domain rules). */
function issues(result: z.ZodSafeParseResult<unknown>): string[] {
  if (result.success) return [];
  return result.error.issues.map((i) => {
    const custom = i.code === 'custom' ? i.params?.code : undefined;
    return `${typeof custom === 'string' ? custom : i.code}@${i.path.join('.')}`;
  });
}

const base = {
  kind: 'reading',
  method: 'tarot',
  occurred_at: '2026-10-31T17:48:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  question: 'Should I push Project Lighthouse to a public beta?',
  deck_ref: 'rws-1909@1.0.0',
  spread_ref: 'horseshoe-7@1.0.0',
  placements: [
    { role: 'position', position_key: 'past', card_ref: 'rws-1909/pentacles-08', sequence: 1 },
    {
      role: 'position',
      position_key: 'present',
      card_ref: 'rws-1909/swords-02',
      rotation_deg: 180,
      sequence: 2,
    },
    { role: 'jumper', card_ref: 'rws-1909/major-17', sequence: 3 },
  ],
} satisfies CreateReadingInput;

const withPlacement = (p: Record<string, unknown>) => ({
  ...base,
  placements: [...base.placements, p],
});

describe('CreateReading', () => {
  it('accepts a horseshoe draft and fills defaults', () => {
    const r = CreateReading.parse(base);
    expect(r.status).toBe('complete');
    expect(r.querent).toEqual({ type: 'self' });
    expect(r.reader).toEqual({ type: 'self' });
    expect(r.privacy).toBe('private');
    expect(r.tags).toEqual([]);
    expect(r.placements[2]).toEqual({
      role: 'jumper',
      position_key: null,
      clarifies: null,
      card_ref: 'rws-1909/major-17',
      deck_override: null,
      rotation_deg: 0,
      sequence: 3,
      face_down: false,
      note: null,
    });
  });

  it('requires position_key for a position card', () => {
    const r = CreateReading.safeParse(
      withPlacement({ role: 'position', card_ref: 'rws-1909/cups-03', sequence: 4 }),
    );
    expect(issues(r)).toEqual(['POSITION_KEY_REQUIRED@placements.3.position_key']);
  });

  it('requires clarifies for a clarifier', () => {
    const missing = withPlacement({ role: 'clarifier', card_ref: 'rws-1909/cups-03', sequence: 4 });
    expect(issues(CreateReading.safeParse(missing))).toEqual([
      'CLARIFIES_REQUIRED@placements.3.clarifies',
    ]);
    const ok = withPlacement({
      role: 'clarifier',
      clarifies: 'present',
      card_ref: 'rws-1909/cups-03',
      sequence: 4,
    });
    expect(CreateReading.safeParse(ok).success).toBe(true);
  });

  it('checks that a clarifier naming a placement id names another placement', () => {
    const id = '0192f3b2-0001-7000-8000-000000000001';
    const linked = {
      ...base,
      placements: [
        { id, role: 'jumper', card_ref: 'rws-1909/major-17', sequence: 1 },
        {
          role: 'clarifier',
          clarifies: id.toUpperCase(),
          card_ref: 'rws-1909/cups-03',
          sequence: 2,
        },
      ],
    };
    expect(CreateReading.safeParse(linked).success).toBe(true);
    const dangling = withPlacement({
      role: 'clarifier',
      clarifies: '0192f3b2-0001-7000-8000-00000000ffff',
      card_ref: 'rws-1909/cups-03',
      sequence: 4,
    });
    expect(issues(CreateReading.safeParse(dangling))).toEqual([
      'CLARIFIES_UNKNOWN@placements.3.clarifies',
    ]);
  });

  it('keeps rotation in [0, 360)', () => {
    const at = (rotation_deg: number) =>
      CreateReading.safeParse(
        withPlacement({ role: 'extra', card_ref: 'rws-1909/cups-03', rotation_deg, sequence: 4 }),
      );
    expect(at(0).success).toBe(true);
    expect(at(359.9).success).toBe(true);
    expect(issues(at(360))).toEqual(['too_big@placements.3.rotation_deg']);
    expect(issues(at(-1))).toEqual(['too_small@placements.3.rotation_deg']);
  });

  it('allows an empty question only for a daily draw', () => {
    expect(issues(CreateReading.safeParse({ ...base, question: '   ' }))).toEqual([
      'QUESTION_REQUIRED@question',
    ]);
    expect(issues(CreateReading.safeParse({ ...base, question: undefined }))).toEqual([
      'QUESTION_REQUIRED@question',
    ]);
    const daily = {
      ...base,
      kind: 'daily_draw',
      spread_ref: 'single-card@1.0.0',
      question: '',
      placements: [base.placements[2]],
    };
    expect(CreateReading.parse(daily).question).toBe('');
  });

  it('takes each card from deck_override, else the reading deck', () => {
    const foreign = withPlacement({
      role: 'clarifier',
      clarifies: 'past',
      card_ref: 'marseille/major-01',
      sequence: 4,
    });
    expect(issues(CreateReading.safeParse(foreign))).toEqual([
      'CARD_NOT_IN_DECK@placements.3.card_ref',
    ]);
    const overridden = withPlacement({
      role: 'clarifier',
      clarifies: 'past',
      card_ref: 'marseille/major-01',
      deck_override: 'marseille@2.1.0',
      sequence: 4,
    });
    expect(CreateReading.safeParse(overridden).success).toBe(true);
    const mismatch = withPlacement({
      role: 'extra',
      card_ref: 'rws-1909/cups-03',
      deck_override: 'marseille@2.1.0',
      sequence: 4,
    });
    expect(issues(CreateReading.safeParse(mismatch))).toEqual([
      'CARD_NOT_IN_DECK@placements.3.card_ref',
    ]);
    expect(issues(CreateReading.safeParse({ ...base, deck_ref: null }))).toEqual([
      'DECK_REQUIRED@placements.0.card_ref',
      'DECK_REQUIRED@placements.1.card_ref',
      'DECK_REQUIRED@placements.2.card_ref',
    ]);
    const namespaced = {
      ...base,
      deck_ref: 'kwongtn/rws-scans@0.1.0',
      placements: [{ role: 'extra', card_ref: 'kwongtn/rws-scans/cups-03', sequence: 1 }],
    };
    expect(CreateReading.safeParse(namespaced).success).toBe(true);
  });

  it("requires the written offset to be the zone's", () => {
    expect(
      issues(CreateReading.safeParse({ ...base, occurred_at: '2026-10-31T09:48:00Z' })),
    ).toEqual(['OFFSET_TZ_MISMATCH@occurred_at']);
    expect(issues(CreateReading.safeParse({ ...base, tz: 'Mars/Olympus_Mons' }))).toEqual([
      'TZ_UNKNOWN@tz',
    ]);
    expect(
      issues(CreateReading.safeParse({ ...base, occurred_at: '2026-10-31T17:48:00' })),
    ).toEqual(['invalid_format@occurred_at']);
  });

  it('rejects duplicate sequences, unknown keys and derived fields', () => {
    expect(
      issues(
        CreateReading.safeParse(
          withPlacement({ role: 'extra', card_ref: 'rws-1909/cups-03', sequence: 1 }),
        ),
      ),
    ).toEqual(['SEQUENCE_DUPLICATE@placements.3.sequence']);
    const derived = withPlacement({
      role: 'extra',
      card_ref: 'rws-1909/cups-03',
      sequence: 4,
      orientation_key: 'upright',
    });
    expect(issues(CreateReading.safeParse(derived))).toEqual(['unrecognized_keys@placements.3']);
    expect(issues(CreateReading.safeParse({ ...base, revision: 2 }))).toEqual([
      'unrecognized_keys@',
    ]);
  });

  it('ties `session` to the session kind (M9)', () => {
    const session = { mode: 'in_person', duration_min: 50, fee: 80, currency: 'MYR' };
    expect(issues(CreateReading.safeParse({ ...base, kind: 'session' }))).toEqual([
      'SESSION_FIELDS_REQUIRED@session',
    ]);
    expect(issues(CreateReading.safeParse({ ...base, kind: 'session', session: null }))).toEqual([
      'SESSION_FIELDS_REQUIRED@session',
    ]);
    expect(issues(CreateReading.safeParse({ ...base, session }))).toEqual(['SESSION_ONLY@session']);
    const ok = CreateReading.parse({ ...base, kind: 'session', session });
    expect(ok.session).toEqual({
      duration_min: 50,
      mode: 'in_person',
      fee: 80,
      currency: 'MYR',
      booking_ref: null,
      client_visible_summary: null,
    });
    expect(CreateReading.parse(base).session).toBeNull();
    // The session fields are validated where they are written.
    expect(
      issues(CreateReading.safeParse({ ...base, kind: 'session', session: { mode: 'phone' } })),
    ).toEqual(['invalid_value@session.mode']);
    expect(
      issues(
        CreateReading.safeParse({
          ...base,
          kind: 'session',
          session: { mode: 'online', fee: 1.234 },
        }),
      ),
    ).toEqual(['FEE_PRECISION@session.fee']);
  });

  it('normalises tags and validates querent and location', () => {
    expect(
      CreateReading.parse({ ...base, tags: [' Work ', 'work', 'TIMING', '工作'] }).tags,
    ).toEqual(['work', 'timing', '工作']);
    expect(CreateReading.safeParse({ ...base, tags: ['a,b'] }).success).toBe(false);
    expect(
      CreateReading.safeParse({ ...base, querent: { type: 'anonymous', label: 'Walk-in' } })
        .success,
    ).toBe(true);
    expect(
      issues(CreateReading.safeParse({ ...base, querent: { type: 'anonymous', label: ' ' } })),
    ).toEqual(['too_small@querent.label']);
    expect(
      issues(CreateReading.safeParse({ ...base, querent: { type: 'self', label: 'x' } })),
    ).toEqual(['unrecognized_keys@querent']);
    expect(issues(CreateReading.safeParse({ ...base, location: { lat: 3.1 } }))).toEqual([
      'LAT_LON_PAIR@location',
    ]);
    expect(issues(CreateReading.safeParse({ ...base, location: {} }))).toEqual([
      'LOCATION_EMPTY@location',
    ]);
    expect(CreateReading.safeParse({ ...base, location: { name: 'Kuala Lumpur' } }).success).toBe(
      true,
    );
  });
});

const stored = Reading.parse({
  ...CreateReading.parse(base),
  id: '0192f3b2-7c4e-7a10-8f3d-1e2a3b4c5d6e',
  tz: 'Asia/Kuala_Lumpur',
  placements: CreateReading.parse(base).placements.map((p, i) => ({
    ...p,
    id: `0192f3b2-0001-7000-8000-00000000000${i + 1}`,
    orientation_key: p.rotation_deg === 180 ? 'reversed' : 'upright',
  })),
  attachments: [],
  context_snapshots: [],
  session: null,
  revision: 1,
  created_at: '2026-10-31T17:52:10+08:00',
  updated_at: '2026-10-31T17:52:10+08:00',
  deleted_at: null,
});

describe('PatchReading and revisions', () => {
  it('needs expected_revision and at least one change', () => {
    expect(PatchReading.safeParse({ tags: ['x'] }).success).toBe(false);
    expect(issues(PatchReading.safeParse({ expected_revision: 1, reason: 'typo' }))).toEqual([
      'PATCH_EMPTY@',
    ]);
    expect(PatchReading.parse({ expected_revision: 1, tags: ['X'] }).tags).toEqual(['x']);
    expect(PatchReading.safeParse({ expected_revision: 1, revision: 2 }).success).toBe(false);
  });

  it('re-runs every write rule on the merged reading', () => {
    const patch = (p: z.input<typeof PatchReading>) =>
      mergeReadingPatch(stored, PatchReading.parse(p));
    expect(issues(patch({ expected_revision: 1, question: '' }))).toEqual([
      'QUESTION_REQUIRED@question',
    ]);
    expect(patch({ expected_revision: 1, kind: 'daily_draw', question: '' }).success).toBe(true);
    expect(issues(patch({ expected_revision: 1, tz: 'America/New_York' }))).toEqual([
      'OFFSET_TZ_MISMATCH@occurred_at',
    ]);
    const kept = patch({ expected_revision: 1, tags: ['timing'] });
    expect(kept.success && kept.data.placements.map((p) => p.id)).toEqual(
      stored.placements.map((p) => p.id),
    );
  });

  it('keeps `session` through a patch and re-checks it (M9)', () => {
    const session = SessionFields.parse({ mode: 'online' });
    const sessionReading = Reading.parse({ ...stored, kind: 'session', session });
    const patch = (p: z.input<typeof PatchReading>) =>
      mergeReadingPatch(sessionReading, PatchReading.parse(p));
    const kept = patch({ expected_revision: 1, tags: ['timing'] });
    expect(kept.success && kept.data.session).toEqual(session);
    expect(issues(patch({ expected_revision: 1, session: null }))).toEqual([
      'SESSION_FIELDS_REQUIRED@session',
    ]);
    expect(issues(patch({ expected_revision: 1, kind: 'reading' }))).toEqual([
      'SESSION_ONLY@session',
    ]);
    expect(patch({ expected_revision: 1, kind: 'reading', session: null }).success).toBe(true);
  });

  it('detects core changes only', () => {
    const draft = CreateReading.parse(readingToDraft(stored));
    expect(coreChanged(stored, draft)).toBe(false);
    const nonCore = { ...draft, tags: ['new'], context_notes: 'more notes', privacy: 'client' };
    expect(coreChanged(stored, nonCore)).toBe(false);
    expect(coreChanged(stored, { ...draft, question: 'Another question?' })).toBe(true);
    expect(coreChanged(stored, { ...draft, occurred_at: '2026-10-31T09:48:00Z' })).toBe(true);
    const flipped = draft.placements.map((p, i) => (i === 0 ? { ...p, rotation_deg: 180 } : p));
    expect(coreChanged(stored, { ...draft, placements: flipped })).toBe(true);
    const rederived = stored.placements.map((p) => ({ ...p, orientation_key: 'right_tilt' }));
    expect(coreChanged(stored, { ...stored, placements: rederived })).toBe(false);
  });
});
