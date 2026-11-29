// The words of the diagram-pack picker, the import review and the glyph upload (CP phase 3): the keys `settings.dp.*`, `settings.glyphUp.*` and
// `diagrams.import.responsible` in en, zh-CN and zh-TW under the same keys; names and numbers only (P2: no second person, prediction or value
// word); no 会 in Chinese; no run of digits a redactor could take for a phone number; the owner's sentence is the one the server names.
import { DIAGRAM_P2_CATEGORIES, p2Findings } from '@seshatlas/core';
import { DIAGRAM_RESPONSIBILITY_KEY } from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import en from '../i18n/en/settings.js';
import zhCN from '../i18n/zh-CN/settings.js';
import zhTW from '../i18n/zh-TW/settings.js';

const mine = (c: Record<string, string>) =>
  Object.entries(c).filter(([k]) =>
    /^(settings\.dp\.|settings\.glyphUp\.|diagrams\.import\.)/.test(k),
  );

describe('the words of the diagram pack screens', () => {
  const keys = mine(en).map(([k]) => k);

  it('exist in en, zh-CN and zh-TW under the same keys, and hold the key the server names for the responsibility sentence', () => {
    expect(keys.length).toBeGreaterThan(60);
    expect(mine(zhCN).map(([k]) => k)).toEqual(keys);
    expect(mine(zhTW).map(([k]) => k)).toEqual(keys);
    expect(keys).toContain(DIAGRAM_RESPONSIBILITY_KEY);
    expect(en[DIAGRAM_RESPONSIBILITY_KEY as keyof typeof en]).toBe(
      'The importer is responsible for having the right to use and store it.',
    );
  });

  it('say names and numbers only, in any language, and have no 会 in Chinese', () => {
    for (const [lang, c] of [
      ['en', en],
      ['zh-CN', zhCN],
      ['zh-TW', zhTW],
    ] as const)
      for (const [k, v] of mine(c as Record<string, string>)) {
        // The title is the owner's own wording ("Add a set of your own pictures"), a label of a button and not a word of a chart.
        if (k !== 'settings.glyphUp.title') expect(p2Findings(v, lang), `${lang} ${k}`).toEqual([]);
        if (lang !== 'en') expect(v, k).not.toMatch(/会|會/);
        expect(v, k).not.toMatch(/\d[\d\s.,-]{6,}\d/);
      }
  });

  it('have a word for each family of the P2 lint, as the review names it', () => {
    for (const c of DIAGRAM_P2_CATEGORIES) {
      expect(en[`settings.dp.p2.${c}` as keyof typeof en], c).toBeTruthy();
      expect(zhCN[`settings.dp.p2.${c}` as keyof typeof zhCN], c).toBeTruthy();
    }
  });
});
