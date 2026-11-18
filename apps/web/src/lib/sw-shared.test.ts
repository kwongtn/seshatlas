import { describe, expect, it } from 'vitest';
import { isCachedApi } from './sw-shared.js';

describe('which API answers the service worker keeps', () => {
  it('keeps the ordinary GET /api JSON', () => {
    for (const p of ['/api/readings', '/api/entities/abc', '/api/settings', '/api/learn/charts'])
      expect(isCachedApi(p), p).toBe(true);
  });

  it('never keeps the feeds or a full-size attachment', () => {
    expect(isCachedApi('/api/feeds/daily.ics')).toBe(false);
    expect(isCachedApi('/api/attachments/abc')).toBe(false);
  });

  it('never keeps anything of Reverse engineer (MRE D-OFFLINE): cases hold life events and birth data', () => {
    for (const p of [
      '/api/rectify/cases',
      '/api/rectify/cases/abc',
      '/api/rectify/cases/abc/revisions/3',
      '/api/rectify/capabilities',
      '/api/rectify/pack',
      '/api/rectify/tz-segments',
    ])
      expect(isCachedApi(p), p).toBe(false);
  });

  it('never keeps what is made for a client (M9, security review G4): reports, retention, audit, subject zip, consent texts', () => {
    for (const p of [
      '/api/reports/abc',
      '/api/readings/abc/reports',
      '/api/clients/retention',
      '/api/entities/abc/audit',
      '/api/entities/abc/subject-export',
      '/api/consent-texts',
    ])
      expect(isCachedApi(p), p).toBe(false);
  });

  it('keeps the neighbours of those paths: the person and the reading pages follow the diary rule', () => {
    for (const p of [
      '/api/entities/abc',
      '/api/entities/abc/export',
      '/api/entities/abc/consent',
      '/api/readings/abc',
      '/api/readings/abc/exports',
      '/api/readings/abc/interpretations',
    ])
      expect(isCachedApi(p), p).toBe(true);
  });

  it('does not touch a path outside /api/', () => {
    expect(isCachedApi('/rectify')).toBe(false);
  });
});
