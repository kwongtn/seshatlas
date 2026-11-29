// The words of the diagram packs on the chart page (CP phase 3): the keys `charts.dp.*` and the two error codes, in en, zh-CN and zh-TW under the
// same keys, names and numbers only (P2: no second person, prediction or value word), no 会 in Chinese, no run of digits a redactor could take for
// a phone number. The pack's own words (its name, labels, credits) are shown as it gives them and are linted at import, not here.
import { AppError, diagramPackUnknown, p2Findings } from '@seshatlas/core';
import { afterEach, describe, expect, it } from 'vitest';
import { errorMessage } from '../errors.js';
import en from '../i18n/en/charts.js';
import enCommon from '../i18n/en/common.js';
import { setUiLocale } from '../i18n/index.svelte.js';
import zhCN from '../i18n/zh-CN/charts.js';
import zhCNCommon from '../i18n/zh-CN/common.js';
import zhTW from '../i18n/zh-TW/charts.js';
import zhTWCommon from '../i18n/zh-TW/common.js';

const mine = (c: Record<string, string>, prefix: string) =>
  Object.entries(c).filter(([k]) => k.startsWith(prefix));

describe('the charts.dp.* strings', () => {
  const keys = mine(en, 'charts.dp.').map(([k]) => k);
  it('exist in en, zh-CN and zh-TW under the same keys', () => {
    expect(keys.length).toBeGreaterThan(20);
    expect(mine(zhCN, 'charts.dp.').map(([k]) => k)).toEqual(keys);
    expect(mine(zhTW, 'charts.dp.').map(([k]) => k)).toEqual(keys);
  });

  it('say names and numbers only, in any language, and have no 会 in Chinese', () => {
    for (const [lang, c] of [
      ['en', en],
      ['zh-CN', zhCN],
      ['zh-TW', zhTW],
    ] as const)
      for (const [k, v] of mine(c as Record<string, string>, 'charts.dp.')) {
        expect(p2Findings(v, lang), `${lang} ${k}`).toEqual([]);
        if (lang !== 'en') expect(v, k).not.toMatch(/会|會/);
        expect(v, k).not.toMatch(/\d[\d\s.,-]{6,}\d/);
        expect(v, k).not.toMatch(/\b(means?|meaning|good|bad|lucky|best|worst)\b/i);
      }
  });

  it('say whose picture it is: the pack’s, imported by an administrator', () => {
    expect(en['charts.dp.drawnBy']).toBe(
      'Drawn by pack {id} {version}, imported by an administrator.',
    );
    expect(en['charts.dp.gone']).toBe('This pack is not available any more.');
  });
});

describe('the error sentences of a diagram pack', () => {
  const REASONS = ['not_installed', 'disabled', 'invalid', 'incompatible'] as const;
  const catalogs = { en: enCommon, 'zh-CN': zhCNCommon, 'zh-TW': zhTWCommon } as Record<
    string,
    Record<string, string>
  >;

  it('are in all three languages: the code, one sentence for each of the four reasons, and the acknowledgement', () => {
    for (const [lang, c] of Object.entries(catalogs)) {
      for (const k of [
        'error.DIAGRAM_PACK_UNKNOWN',
        ...REASONS.map((r) => `error.DIAGRAM_PACK_UNKNOWN.${r}`),
        'error.DIAGRAM_ACK_REQUIRED',
      ]) {
        expect(c[k], `${lang} ${k}`).toBeTruthy();
        if (lang !== 'en') {
          expect(c[k], `${lang} ${k}`).not.toBe(catalogs.en?.[k]);
          expect(c[k], `${lang} ${k}`).not.toMatch(/会|會/);
        }
      }
      // Four reasons, four different sentences.
      expect(new Set(REASONS.map((r) => c[`error.DIAGRAM_PACK_UNKNOWN.${r}`])).size, lang).toBe(4);
    }
  });

  describe('as the person reads them', () => {
    afterEach(() => setUiLocale('en'));

    it.each(REASONS)(
      '%s: the sentence of that reason, in the language of the page',
      async (reason) => {
        expect(errorMessage(diagramPackUnknown(reason))).toBe(
          enCommon[`error.DIAGRAM_PACK_UNKNOWN.${reason}` as keyof typeof enCommon],
        );
        await setUiLocale('zh-CN');
        expect(errorMessage(diagramPackUnknown(reason))).toBe(
          zhCNCommon[`error.DIAGRAM_PACK_UNKNOWN.${reason}` as keyof typeof zhCNCommon],
        );
      },
    );

    it('is the general sentence for a refusal with no reason or one that is not known, and a word of the server never reaches the page', () => {
      expect(errorMessage(new AppError('DIAGRAM_PACK_UNKNOWN'))).toBe(
        enCommon['error.DIAGRAM_PACK_UNKNOWN'],
      );
      expect(
        errorMessage(new AppError('DIAGRAM_PACK_UNKNOWN', { detail: 'a sentence of the server' })),
      ).toBe(enCommon['error.DIAGRAM_PACK_UNKNOWN']);
      expect(errorMessage(new AppError('DIAGRAM_ACK_REQUIRED'))).toBe(
        enCommon['error.DIAGRAM_ACK_REQUIRED'],
      );
    });
  });
});
