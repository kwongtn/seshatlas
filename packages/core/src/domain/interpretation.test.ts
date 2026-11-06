import { describe, expect, it } from 'vitest';
import { InterpretationChannel } from './enums.js';
import { BundleOptions } from './export.js';
import {
  CreateInterpretation,
  initialInterpretationStatus,
  PatchInterpretation,
} from './interpretation.js';
import {
  CreateFollowUp,
  CreatePrediction,
  HorizonInput,
  PatchPrediction,
  predictionStatusForOutcome,
} from './prediction.js';

describe('P10: initial interpretation status', () => {
  it('accepts what a person typed or pasted and holds what an agent sent', () => {
    expect(initialInterpretationStatus('manual')).toBe('accepted');
    expect(initialInterpretationStatus('paste')).toBe('accepted');
    expect(initialInterpretationStatus('mcp')).toBe('pending');
  });

  it('covers every channel and never starts anything as rejected', () => {
    for (const channel of InterpretationChannel.options)
      expect(['accepted', 'pending']).toContain(initialInterpretationStatus(channel));
  });
});

describe('CreateInterpretation', () => {
  const paste = {
    channel: 'paste',
    body_markdown: 'A staged beta.\n\n```json\n{ "seshatlas_trailer": 1 }\n```',
    author: { provider: 'anthropic', model: 'claude-fable-5-1' },
  } as const;

  it('takes manual and pasted text', () => {
    expect(
      CreateInterpretation.parse({ channel: 'manual', body_markdown: 'My own reading.' }).channel,
    ).toBe('manual');
    expect(CreateInterpretation.parse({ ...paste, export_record_id: null }).channel).toBe('paste');
  });

  it('rejects the mcp channel, empty text, a missing author and status overrides', () => {
    expect(CreateInterpretation.safeParse({ ...paste, channel: 'mcp' }).success).toBe(false);
    expect(CreateInterpretation.safeParse({ ...paste, body_markdown: ' \n ' }).success).toBe(false);
    expect(CreateInterpretation.safeParse({ channel: 'paste', body_markdown: 'x' }).success).toBe(
      false,
    );
    expect(CreateInterpretation.safeParse({ ...paste, status: 'accepted' }).success).toBe(false);
    expect(
      CreateInterpretation.safeParse({
        channel: 'manual',
        body_markdown: 'x',
        author: paste.author,
      }).success,
    ).toBe(false);
    expect(
      CreateInterpretation.safeParse({ ...paste, author: { provider: 'Anthropic', model: 'x' } })
        .success,
    ).toBe(false);
  });

  it('patches rating and language but never status', () => {
    expect(PatchInterpretation.parse({ rating: 4 })).toEqual({ rating: 4 });
    expect(PatchInterpretation.safeParse({ rating: 6 }).success).toBe(false);
    expect(PatchInterpretation.safeParse({ status: 'accepted' }).success).toBe(false);
    expect(PatchInterpretation.safeParse({}).success).toBe(false);
  });
});

describe('horizons and predictions', () => {
  it('enforces the horizon kinds', () => {
    expect(HorizonInput.parse({ kind: 'relative', relative: '4-6 weeks' })).toEqual({
      kind: 'relative',
      from: null,
      to: null,
      relative: '4-6 weeks',
    });
    expect(HorizonInput.safeParse({ kind: 'relative' }).success).toBe(false);
    expect(HorizonInput.safeParse({ kind: 'absolute' }).success).toBe(false);
    expect(HorizonInput.safeParse({ kind: 'absolute', to: '2026-12-31' }).success).toBe(true);
    expect(
      HorizonInput.safeParse({ kind: 'absolute', from: '2027-01-02', to: '2027-01-01' }).success,
    ).toBe(false);
    expect(HorizonInput.safeParse({ kind: 'open', to: '2026-12-31' }).success).toBe(false);
    expect(HorizonInput.safeParse({ kind: 'open', relative: 'some day' }).success).toBe(true);
  });

  it('defaults a hand-written prediction to an open horizon and a server-chosen check-in', () => {
    const p = CreatePrediction.parse({ text: 'Pressure eases once something ships.' });
    expect(p).toEqual({
      text: 'Pressure eases once something ships.',
      horizon: { kind: 'open', from: null, to: null, relative: null },
      confidence: null,
    });
    expect('check_in_at' in p).toBe(false);
    expect(CreatePrediction.parse({ text: 'x', check_in_at: null }).check_in_at).toBeNull();
    expect(CreatePrediction.safeParse({ text: 'x', confidence: 1.2 }).success).toBe(false);
    expect(PatchPrediction.parse({ status: 'withdrawn' })).toEqual({ status: 'withdrawn' });
  });

  it('maps follow-up outcomes to prediction statuses', () => {
    expect(predictionStatusForOutcome('happened')).toBe('confirmed');
    expect(predictionStatusForOutcome('partly')).toBe('partly');
    expect(predictionStatusForOutcome('did_not')).toBe('missed');
    expect(predictionStatusForOutcome('unclear')).toBe('unclear');
    expect(CreateFollowUp.parse({ outcome: 'partly' })).toEqual({
      prediction_id: null,
      outcome: 'partly',
      text: '',
      rating: null,
    });
  });
});

describe('BundleOptions', () => {
  it('needs a question for the continue variant', () => {
    expect(BundleOptions.parse({})).toEqual({ variant: 'full', toggles: {} });
    expect(BundleOptions.safeParse({ variant: 'continue' }).success).toBe(false);
    expect(
      BundleOptions.safeParse({ variant: 'continue', question: 'And in March?' }).success,
    ).toBe(true);
    expect(BundleOptions.safeParse({ toggles: { history: 21 } }).success).toBe(false);
    expect(BundleOptions.safeParse({ toggles: { invented: true } }).success).toBe(false);
  });
});
