import { describe, expect, it } from 'vitest';
import { composePrompt } from './compose.js';
import { defaultTemplateFor } from './default.js';
import { TemplateDraft } from './draft.js';
import { PersonalBlockInput, PersonalTemplateInput } from './personal.js';
import { renderTemplate } from './template.js';

describe('the variables a prompt used', () => {
  it('lists each expression once, in order, missing ones included', () => {
    const r = renderTemplate('{{a}} {{ b.c }} {{a}} {{nope}} {{entity "X".y}}', {
      values: { a: '1', b: { c: '2' } },
    });
    expect(r.used).toEqual(['a', 'b.c', 'nope', 'entity "X".y']);
    expect(r.missing).toEqual(['nope', 'entity "X".y']);
  });

  it('never looks up the prototype chain, so these are unknown', () => {
    const r = renderTemplate('{{constructor}} {{__proto__.x}} {{reading.constructor}}', {
      values: { reading: { question: 'q' } },
    });
    expect(r.text).toBe(
      '⟨missing: constructor⟩ ⟨missing: __proto__.x⟩ ⟨missing: reading.constructor⟩',
    );
  });

  it('composePrompt reports only the blocks that rendered (a block switched off reports nothing)', () => {
    const blocks = [
      { id: 'persona.a', category: 'persona', title: 'A', body: 'Hi {{name}} {{ghost}}' },
      { id: 'context.b', category: 'context', title: 'B', body: 'Is {{hidden}}', toggle: 'astro' },
    ] as const;
    const out = composePrompt({
      template: { id: 'tpl.t', version: 1, name: 'T', blocks: ['persona.a', 'context.b'] },
      blocks,
      toggles: { astro: false },
      localeChain: ['en'],
      context: { values: { name: 'Ada' } },
    });
    expect(out.variables).toEqual(['name', 'ghost']);
    expect(out.missing_variables).toEqual(['ghost']);
  });
});

describe('the personal prompt pack schemas', () => {
  const text = { en: 'x' };
  it('accepts a block and a template and defaults the draft', () => {
    expect(
      PersonalBlockInput.safeParse({ category: 'persona', title: text, body: text }).success,
    ).toBe(true);
    const t = PersonalTemplateInput.parse({ name: text, blocks: ['persona.a'] });
    expect(t).toMatchObject({ order_mode: 'category', variables: {} });
  });

  it.each([
    ['empty text', { category: 'persona', title: { en: '' }, body: { en: 'x' } }],
    ['no locale', { category: 'persona', title: {}, body: { en: 'x' } }],
    ['bad locale key', { category: 'persona', title: { 'not a locale': 'x' }, body: { en: 'x' } }],
    ['unknown category', { category: 'mood', title: { en: 'x' }, body: { en: 'x' } }],
    ['extra key', { category: 'persona', title: { en: 'x' }, body: { en: 'x' }, id: 'persona.x' }],
    [
      'text too long',
      { category: 'persona', title: { en: 'x' }, body: { en: 'x'.repeat(20_001) } },
    ],
  ])('refuses a block with %s', (_n, block) => {
    expect(PersonalBlockInput.safeParse(block).success).toBe(false);
  });

  it('refuses drafts with no blocks, bad ids or variable names that are paths', () => {
    expect(TemplateDraft.safeParse({ blocks: [] }).success).toBe(false);
    expect(TemplateDraft.safeParse({ blocks: ['nope'] }).success).toBe(false);
    expect(
      TemplateDraft.safeParse({ blocks: ['persona.a'], variables: { 'a.b': 'x' } }).success,
    ).toBe(false);
    expect(
      TemplateDraft.safeParse({ blocks: ['persona.a'], variables: { tone: 'warm' } }).success,
    ).toBe(true);
  });
});

describe('the template a reading starts from', () => {
  it.each([
    ['tarot', 'tpl.standard-tarot'],
    ['lenormand', 'tpl.standard-lenormand'],
    ['runes', 'tpl.standard-runes'],
    ['playing-cards', 'tpl.standard-playing-cards'],
    ['oracle', 'tpl.standard-oracle'],
    ['iching', 'tpl.standard-iching'],
    ['ziwei', 'tpl.standard-tarot'],
    ['constructor', 'tpl.standard-tarot'],
    [undefined, 'tpl.standard-tarot'],
  ])('%s -> %s', (method, id) => {
    expect(defaultTemplateFor(method)).toBe(id);
  });
});
