// The session half of the reading draft (M9): what the form's text boxes become on the wire, a stored session as a draft,
// and a draft saved on this device before sessions existed.
import { CreateReading, PatchReading } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { readingDetail } from '../../test/fixtures.js';
import {
  draftFromReading,
  emptyDraft,
  emptySession,
  restoreDraft,
  sameQuerent,
  sessionBody,
  sessionToDraft,
  toCreateBody,
  toPatchBody,
} from './draft.js';

const NOW = Date.parse('2026-10-31T09:48:00Z');
const CLIENT = '0192f3a0-5c1e-7d2a-9b1f-3c4d5e6f7a8b';
const draft = (over: Record<string, unknown> = {}) => ({
  ...emptyDraft({ tz: 'Asia/Kuala_Lumpur', deck_ref: 'rws-1909@1.0.0', now: NOW }),
  question: 'What does she want to ask?',
  querent: { type: 'entity' as const, id: CLIENT },
  ...over,
});

describe('session draft', () => {
  it('sends the session fields exactly: empty boxes are null, numbers are numbers, the currency is upper case', () => {
    const d = draft({
      kind: 'session',
      session: {
        duration_min: ' 45 ',
        mode: 'online',
        fee: '80,50',
        currency: ' eur ',
        booking_ref: ' https://cal.example/b/1 ',
        client_visible_summary: '  Be patient.  ',
      },
    });
    const body = toCreateBody(d, { now: NOW, positions: [] });
    expect(body.kind).toBe('session');
    expect(body.session).toEqual({
      duration_min: 45,
      mode: 'online',
      fee: 80.5,
      currency: 'EUR',
      booking_ref: 'https://cal.example/b/1',
      client_visible_summary: 'Be patient.',
    });
    expect(CreateReading.safeParse(body).success).toBe(true);
    expect(sessionBody(emptySession())).toEqual({
      duration_min: null,
      mode: 'in_person',
      fee: null,
      currency: null,
      booking_ref: null,
      client_visible_summary: null,
    });
  });

  it('keeps a fee of 0 as 0, and text that is not an amount as NaN so the schema refuses it', () => {
    expect(sessionBody({ ...emptySession(), fee: '0' }).fee).toBe(0);
    for (const bad of ['abc', '1e3', '-5', '1.2.3', '12 EUR'])
      expect(sessionBody({ ...emptySession(), fee: bad }).fee).toBeNaN();
    expect(sessionBody({ ...emptySession(), duration_min: '1.5' }).duration_min).toBeNaN();
    const refused = CreateReading.safeParse(
      toCreateBody(draft({ kind: 'session', session: { ...emptySession(), fee: '12.345' } }), {
        now: NOW,
        positions: [],
      }),
    );
    expect(refused.error?.issues.map((i) => i.path.join('/'))).toContain('session/fee');
  });

  it('a reading or daily card sends no session on create; a patch clears it', () => {
    const d = draft({ session: { ...emptySession(), fee: '10' } });
    expect(toCreateBody(d, { now: NOW, positions: [] })).not.toHaveProperty('session');
    const patch = toPatchBody(d, { now: NOW, positions: [], expected_revision: 3 });
    expect(patch.session).toBeNull();
    expect(PatchReading.safeParse(patch).success).toBe(true);
    const asSession = toPatchBody(draft({ kind: 'session' }), {
      now: NOW,
      positions: [],
      expected_revision: 3,
    });
    expect(asSession.session).toMatchObject({ mode: 'in_person', fee: null });
    expect(PatchReading.safeParse(asSession).success).toBe(true);
  });

  it('turns a stored session into a draft and back without losing a zero fee', () => {
    const stored = {
      duration_min: 60,
      mode: 'recorded' as const,
      fee: 0,
      currency: 'MYR',
      booking_ref: 'ref-9',
      client_visible_summary: 'Line one.\nLine two.',
    };
    expect(sessionToDraft(stored)).toEqual({
      duration_min: '60',
      mode: 'recorded',
      fee: '0',
      currency: 'MYR',
      booking_ref: 'ref-9',
      client_visible_summary: 'Line one.\nLine two.',
    });
    expect(sessionBody(sessionToDraft(stored))).toEqual(stored);
    const { reading } = readingDetail([], { kind: 'session', session: stored });
    const d = draftFromReading(reading, NOW);
    expect(d.kind).toBe('session');
    expect(d.session.fee).toBe('0');
    expect(draftFromReading(readingDetail().reading, NOW).session).toEqual(emptySession());
  });

  it('restores a draft saved before sessions existed', () => {
    const { session: _s, ...old } = draft();
    const restored = restoreDraft(old);
    expect(restored.session).toEqual(emptySession());
    expect(restored.kind).toBe('reading');
    expect(
      restoreDraft({ ...old, kind: 'session', session: { ...emptySession(), fee: '5' } }),
    ).toMatchObject({ kind: 'session', session: { fee: '5', mode: 'in_person' } });
  });

  it('compares querents', () => {
    expect(sameQuerent({ type: 'self' }, { type: 'self' })).toBe(true);
    expect(sameQuerent({ type: 'entity', id: 'a' }, { type: 'entity', id: 'a' })).toBe(true);
    expect(sameQuerent({ type: 'entity', id: 'a' }, { type: 'entity', id: 'b' })).toBe(false);
    expect(sameQuerent({ type: 'anonymous', label: 'x' }, { type: 'anonymous', label: 'y' })).toBe(
      false,
    );
    expect(sameQuerent({ type: 'self' }, { type: 'anonymous', label: 'x' })).toBe(false);
  });
});
