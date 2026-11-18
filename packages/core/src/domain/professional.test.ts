import { describe, expect, it } from 'vitest';
import type { z } from 'zod';
import { CreateEntity, PatchEntity, RecordConsent } from './entity.js';
import {
  ClientStored,
  ClientWrite,
  CreateConsentText,
  DEFAULT_PROFESSIONAL,
  ProfessionalSettings,
  ReportRequest,
  SessionFields,
} from './professional.js';
import { SettingsInput } from './settings.js';

function codes(result: z.ZodSafeParseResult<unknown>): string[] {
  if (result.success) return [];
  return result.error.issues.map((i) => {
    const custom = i.code === 'custom' ? i.params?.code : undefined;
    return `${typeof custom === 'string' ? custom : i.code}@${i.path.join('.')}`;
  });
}

describe('client fields', () => {
  it('ClientWrite sends only the keys that change; null clears; unknown keys are refused', () => {
    expect(ClientWrite.parse({ intake_notes: ' Back pain ' })).toEqual({
      intake_notes: 'Back pain',
    });
    expect(ClientWrite.parse({ contact: null, purge_after_months: 24 })).toEqual({
      contact: null,
      purge_after_months: 24,
    });
    expect(codes(ClientWrite.safeParse({ purge_after_months: 0 }))).toEqual([
      'too_small@purge_after_months',
    ]);
    expect(codes(ClientWrite.safeParse({ preferred_language: 'not a tag' }))).toEqual([
      'invalid_format@preferred_language',
    ]);
    expect(codes(ClientWrite.safeParse({ fee: 1 }))).toEqual(['unrecognized_keys@']);
  });

  it('ClientStored never holds a plaintext contact', () => {
    const stored = {
      contact: 'enc:v1:AAAA',
      preferred_language: 'zh-CN',
      intake_notes: null,
      referral_source: null,
      purge_after_months: null,
    };
    expect(ClientStored.safeParse(stored).success).toBe(true);
    expect(codes(ClientStored.safeParse({ ...stored, contact: 'alex@example.com' }))).toEqual([
      'invalid_format@contact',
    ]);
  });

  it('CreateEntity and PatchEntity accept `client`; the default is null', () => {
    const base = { type: 'person', name: 'Alex', is_client: true } as const;
    expect(CreateEntity.parse(base).client).toBeNull();
    expect(CreateEntity.parse({ ...base, client: { intake_notes: 'x' } }).client).toEqual({
      intake_notes: 'x',
    });
    expect(PatchEntity.parse({ client: null })).toEqual({ client: null });
  });
});

describe('sessions', () => {
  it('SessionFields needs a mode and keeps fees to 2 decimals', () => {
    expect(SessionFields.parse({ mode: 'recorded' })).toEqual({
      duration_min: null,
      mode: 'recorded',
      fee: null,
      currency: null,
      booking_ref: null,
      client_visible_summary: null,
    });
    expect(SessionFields.safeParse({ mode: 'online', fee: 19.99, currency: 'MYR' }).success).toBe(
      true,
    );
    expect(codes(SessionFields.safeParse({ mode: 'online', fee: 19.999 }))).toEqual([
      'FEE_PRECISION@fee',
    ]);
    expect(codes(SessionFields.safeParse({ mode: 'online', fee: -1 }))).toEqual(['too_small@fee']);
    expect(codes(SessionFields.safeParse({ mode: 'online', currency: 'myr' }))).toEqual([
      'invalid_format@currency',
    ]);
    expect(codes(SessionFields.safeParse({ mode: 'online', duration_min: 1441 }))).toEqual([
      'too_big@duration_min',
    ]);
    expect(codes(SessionFields.safeParse({ duration_min: 30 }))).toEqual(['invalid_value@mode']);
  });
});

describe('consent and the library', () => {
  it('RecordConsent takes a text version and a channel', () => {
    expect(RecordConsent.parse({ llm_export: true, text_version: 2, channel: 'paper' })).toEqual({
      llm_export: true,
      text_version: 2,
      channel: 'paper',
    });
    expect(codes(RecordConsent.safeParse({ llm_export: true, channel: 'fax' }))).toEqual([
      'invalid_value@channel',
    ]);
    expect(codes(CreateConsentText.safeParse({ title: ' ', body: 'x' }))).toEqual([
      'too_small@title',
    ]);
  });

  it('a settings document without `professional` parses and means the defaults', () => {
    expect(ProfessionalSettings.parse({})).toEqual(DEFAULT_PROFESSIONAL);
    const d = (id: string) => ({ id, title: 'T', body: 'B', in_reports: true });
    expect(
      ProfessionalSettings.safeParse({ enabled: true, disclaimers: [d('a'), d('b')] }).success,
    ).toBe(true);
    expect(codes(ProfessionalSettings.safeParse({ disclaimers: [d('a'), d('a')] }))).toEqual([
      'DISCLAIMER_DUPLICATE@disclaimers.1.id',
    ]);
    expect(codes(ProfessionalSettings.safeParse({ disclaimers: [d('Not A Slug')] }))).toEqual([
      'invalid_format@disclaimers.0.id',
    ]);
    // SettingsInput keeps the key optional: an old document has no `professional` and still parses.
    expect(SettingsInput.shape.professional.safeParse(undefined).success).toBe(true);
  });

  it('ReportRequest defaults to nothing ticked', () => {
    expect(ReportRequest.parse({})).toEqual({
      interpretation_ids: [],
      include_followups: false,
      include_fee: false,
      disclaimer_ids: [],
    });
  });
});
