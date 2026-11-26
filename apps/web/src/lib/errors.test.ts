import { AppError, ERRORS } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { errorMessage } from './errors.js';
import { catalogs } from './i18n/catalogs.js';

/**
 * Codes with no `error.*` text on purpose. A new server code must be in the `KNOWN` set of errors.ts (with its text in en and
 * zh-CN) or be added here with the reason, so it cannot fall to "That did not work" unnoticed.
 */
const EXEMPT: Record<string, string> = {
  AUTH_FAILED:
    'Login and the passphrase section show their own sentence (a wrong passphrase, never which part)',
  FIELD_KEY_REQUIRED: 'the person form maps it to the contact field (entities/entity.ts)',
  CLIENT_DATA_PRESENT: 'the person form maps it to the client switch (entities/entity.ts)',
  CLIENT_REQUIRED: 'the report builder and the reading wizard map it to their own sentence',
  PROPERTY_NOT_ALLOWED: 'the entity form maps it to the type field (entities/entity.ts)',
  SESSION_CLIENT_REQUIRED: 'the report builder and the reading wizard map it to their own sentence',
  REPORT_NOT_SESSION: 'the report builder maps it (professional/report/report-errors.ts)',
  REPORT_NOTHING_SELECTED: 'the report builder maps it (professional/report/report-errors.ts)',
  INTERPRETATION_NOT_ACCEPTED: 'the report builder maps it (professional/report/report-errors.ts)',
  CONSENT_TEXT_UNCHANGED: 'the consent texts section shows its own sentence',
  CONSENT_TEXT_REQUIRED: 'arrives with a field pointer and is shown at the consent form field',
};

describe('every server error code has a sentence for the person', () => {
  const sentence = (code: string) => errorMessage(new AppError(code as keyof typeof ERRORS));

  it('has text for each code or says why not (EXEMPT)', () => {
    const generic = catalogs.en['error.generic'];
    const bare = Object.keys(ERRORS).filter((c) => sentence(c) === generic);
    expect(bare.filter((c) => !(c in EXEMPT))).toEqual([]);
    // an exemption that is no longer needed (the code got a text, or left the server) is removed
    expect(Object.keys(EXEMPT).filter((c) => !bare.includes(c))).toEqual([]);
  });

  it('answers in zh-CN as well as in English, and never with the English text', () => {
    for (const code of Object.keys(ERRORS).filter((c) => !(c in EXEMPT))) {
      const key = `error.${code}` as keyof typeof catalogs.en;
      expect(catalogs['zh-CN'][key], code).toBeTruthy();
      expect(catalogs['zh-CN'][key], code).not.toBe(catalogs.en[key]);
    }
  });

  it('has the texts of the codes the People screen, the invitation page and the app consent page will throw, before they exist', () => {
    for (const code of [
      'INVITE_INVALID',
      'MAX_USERS_REACHED',
      'STEP_UP_REQUIRED',
      'APP_FOREIGN_USER',
      'QUOTA_EXCEEDED',
      'DISK_LOW',
    ] as const) {
      expect(catalogs.en[`error.${code}`], code).toBeTruthy();
      expect(catalogs['zh-CN'][`error.${code}`], code).toBeTruthy();
    }
    // One sentence for every way an invitation can fail: it never says which.
    expect(catalogs.en['error.INVITE_INVALID']).toBe(
      'This invitation link is not valid. It may have been used, may have expired, or may have been withdrawn. Ask for a new one.',
    );
  });
});
