import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { PromptsManifest } from '../packs/types.js';
import { composePrompt } from './compose.js';
import { MAX_TEMPLATE_CHARS, renderTemplate, type TemplateContext } from './template.js';

const ctx: TemplateContext = {
  values: {
    reading: {
      question: 'Should I push the beta?',
      tags: ['work', 'timing'],
      revision: 2,
      done: false,
    },
    querent: { name: 'Person A' },
    user: { locale: 'zh-CN' },
    now: '2026-10-31T18:00:00+08:00',
    ziwei: { yearly: '流年 (illustrative)' },
    nested: { list: [{ a: 1 }] },
    empty: '',
  },
  entities: [
    {
      names: ['Alex Tan', 'Alex'],
      fields: { summary: 'Works on the migration.', name: 'Person A' },
    },
    { names: ['陈小明', '小明'], fields: { summary: '同事' } },
  ],
};
const render = (t: string) => renderTemplate(t, ctx);

describe('renderTemplate', () => {
  it.each([
    ['{{reading.question}}', 'Should I push the beta?'],
    ['Q: {{ reading.question }}!', 'Q: Should I push the beta?!'],
    [
      '{{querent.name}} / {{user.locale}} / {{now}}',
      'Person A / zh-CN / 2026-10-31T18:00:00+08:00',
    ],
    ['{{ziwei.yearly}}', '流年 (illustrative)'],
    ['{{reading.tags}}', 'work, timing'],
    ['{{reading.revision}} {{reading.done}}', '2 false'],
    ['{{empty}}|', '|'],
    ['{{entity "Alex Tan".summary}}', 'Works on the migration.'],
    ['{{entity "alex  tan".summary}}', 'Works on the migration.'],
    ['{{entity "Alex".name}}', 'Person A'],
    ['{{ entity "小明".summary }}', '同事'],
    ['\\{{reading.question}}', '{{reading.question}}'],
    ['{{ unclosed', '{{ unclosed'],
    ['a }} b {{', 'a }} b {{'],
    ['{{ {{reading.question}} }}', '{{ Should I push the beta? }}'],
    ['{reading.question}', '{reading.question}'],
    ['no tags at all', 'no tags at all'],
  ])('%j -> %j', (t, out) => {
    expect(render(t)).toMatchObject({ text: out, missing: [] });
  });

  it.each([
    ['{{tone}}', 'tone'],
    ['{{reading.nope}}', 'reading.nope'],
    ['{{reading}}', 'reading'], // an object is not a value
    ['{{nested.list}}', 'nested.list'], // arrays of objects are not values
    ['{{reading.question.length}}', 'reading.question.length'], // no walking into strings
    ['{{reading.tags.0}}', 'reading.tags.0'],
    ['{{entity "Bob".summary}}', 'entity "Bob".summary'],
    ['{{entity "Alex Tan".missing}}', 'entity "Alex Tan".missing'],
    ['{{entity Alex.summary}}', 'entity Alex.summary'],
    ['{{#if reading.question}}', '#if reading.question'],
    ['{{/if}}', '/if'],
    ['{{> partial}}', '> partial'],
    ['{{! comment }}', '! comment'],
    ['{{{reading.question}}}', '{reading.question'],
    ['{{lookup reading "question"}}', 'lookup reading "question"'],
    ['{{reading.question "x"}}', 'reading.question "x"'],
    ['{{}}', ''],
  ])('%j renders as missing (%s)', (t, name) => {
    const r = render(t);
    expect(r.missing).toEqual([name]);
    expect(r.text).toContain(`⟨missing: ${name}⟩`);
  });

  it('lists each missing name once, in order', () => {
    expect(render('{{b}} {{a}} {{b}}').missing).toEqual(['b', 'a']);
  });

  it.each([
    '__proto__',
    'constructor',
    'prototype',
    'reading.__proto__',
    'reading.constructor',
    'reading.constructor.name',
    'reading.question.constructor',
    '__proto__.polluted',
    'toString',
    'reading.hasOwnProperty',
    'reading.valueOf',
    'querent.name.__proto__',
  ])('never reaches prototype paths: %s', (path) => {
    const r = render(`{{${path}}}`);
    expect(r.missing).toEqual([path]);
    expect(r.text).toBe(`⟨missing: ${path}⟩`);
    expect(render(`{{entity "Alex".${path}}}`).missing).toHaveLength(1);
  });

  it('reads own data properties only, never getters or inherited values', () => {
    let calls = 0;
    const values: Record<string, unknown> = { ok: 'yes' };
    Object.defineProperty(values, 'getter', { get: () => ++calls, enumerable: true });
    const r = renderTemplate('{{getter}} {{ok}} {{toString}}', { values: values as never });
    expect(r).toMatchObject({
      text: '⟨missing: getter⟩ yes ⟨missing: toString⟩',
      missing: ['getter', 'toString'],
    });
    expect(calls).toBe(0);
    // Objects with another prototype (class instances, Object.create) are not walked at all.
    const inherited = Object.create({ secret: 'no' }) as never;
    expect(renderTemplate('{{a.secret}}', { values: { a: inherited } }).missing).toEqual([
      'a.secret',
    ]);
    expect(
      renderTemplate('{{x.toISOString}}', { values: { x: new Date(0) as never } }).missing,
    ).toHaveLength(1);
    expect(renderTemplate('{{secret}}', { values: inherited }).missing).toEqual(['secret']);
  });

  it('does not let values inject tags (output is never re-scanned)', () => {
    const r = renderTemplate('{{a}}', { values: { a: '{{b}} \\{{c}}', b: 'secret' } });
    expect(r).toMatchObject({ text: '{{b}} \\{{c}}', missing: [] });
  });

  it('leaves HTML and Markdown alone (no escaping surprises)', () => {
    const r = renderTemplate('{{a}}', { values: { a: '<b>&amp; "x" \'y\' `z`</b>' } });
    expect(r.text).toBe('<b>&amp; "x" \'y\' `z`</b>');
  });

  it('bounds input, expressions and output', () => {
    expect(renderTemplate('x'.repeat(MAX_TEMPLATE_CHARS + 1), ctx).missing).toEqual([
      'template too large',
    ]);
    const long = `{{${'a.'.repeat(200)}b}}`;
    expect(render(long)).toMatchObject({ text: long, missing: [] }); // over-long expression is literal text
    const big = renderTemplate('{{a}}'.repeat(10_000), { values: { a: 'x'.repeat(1000) } });
    expect(big.text.length).toBeLessThan(1_100_000);
    expect(big.missing).toContain('output too large');
  });

  it('survives hostile templates quickly', () => {
    const hostile = [
      '{{'.repeat(40_000),
      '}}'.repeat(40_000),
      '{{a'.repeat(30_000),
      `{{entity "${'\\"'.repeat(100)}".x}}`.repeat(500),
      '\\{{'.repeat(30_000),
      '{{reading.question}}'.repeat(4_000),
    ];
    for (const t of hostile) {
      const t0 = performance.now();
      const r = render(t);
      expect(typeof r.text).toBe('string');
      expect(performance.now() - t0).toBeLessThan(500);
    }
  });
});

const block = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  category: id.slice(0, id.indexOf('.')) as 'persona',
  title: { en: id },
  body: `body of ${id}`,
  ...extra,
});

describe('composePrompt', () => {
  const blocks = [
    block('guardrail.g'),
    block('output.o'),
    block('question.q'),
    block('context.c', { body: undefined, toggle: 'querent' }),
    block('context.with-body', { body: 'history is on: {{n}}', toggle: 'history' }),
    block('method.m', { methods: ['tarot'] }),
    block('method.lenormand', { methods: ['lenormand'] }),
    block('persona.p', { body: { en: 'Hello {{name}}', 'zh-CN': '你好 {{name}}' } }),
  ];
  const template = {
    id: 'tpl.t',
    version: 1,
    name: { en: 'T' },
    blocks: [
      'guardrail.g',
      'output.o',
      'question.q',
      'context.c',
      'context.with-body',
      'method.m',
      'method.lenormand',
      'persona.p',
      'persona.p',
      'guardrail.unknown',
    ],
    variables: { name: 'default', n: 'n-default' },
  };
  const base = {
    template,
    blocks,
    toggles: { history: 2 },
    localeChain: ['en'],
    method: 'tarot',
    context: { values: { n: 'two' } },
  };

  it('orders by category, keeps template order within one, routes output blocks', () => {
    expect(composePrompt(base)).toMatchObject({
      instructions: [
        'Hello default',
        'body of method.m',
        'history is on: two',
        'body of question.q',
        'body of guardrail.g',
        '⟨missing block: guardrail.unknown⟩',
      ],
      output: ['body of output.o'],
      block_ids: [
        'persona.p',
        'method.m',
        'context.c',
        'context.with-body',
        'question.q',
        'output.o',
        'guardrail.g',
      ],
      missing_blocks: ['guardrail.unknown'],
      missing_variables: [],
    });
  });

  it('keeps the template order with order_mode manual', () => {
    const r = composePrompt({ ...base, template: { ...template, order_mode: 'manual' } });
    expect(r.instructions[0]).toBe('body of guardrail.g');
    expect(r.block_ids[0]).toBe('guardrail.g');
  });

  it('binds context blocks to toggles', () => {
    const off = composePrompt({ ...base, toggles: { history: 0 } });
    expect(off.instructions).not.toContain('history is on: two');
    expect(off.block_ids).toContain('context.with-body');
  });

  it('resolves bodies along the locale chain', () => {
    expect(composePrompt({ ...base, localeChain: ['zh-CN', 'en'] }).instructions[0]).toBe(
      '你好 default',
    );
  });

  it('skips blocks for other methods', () => {
    expect(composePrompt({ ...base, method: 'lenormand' }).block_ids).toContain('method.lenormand');
    expect(composePrompt(base).block_ids).not.toContain('method.lenormand');
    expect(composePrompt({ ...base, method: undefined }).block_ids).not.toContain('method.m');
  });

  it('lets system variables win over template defaults and reports missing ones', () => {
    const r = composePrompt({ ...base, context: { values: { name: 'Kwong' } } });
    expect(r.instructions[0]).toBe('Hello Kwong');
    const m = composePrompt({
      ...base,
      template: { ...template, variables: {} },
      context: { values: {} },
    });
    expect(m.missing_variables).toEqual(['name', 'n']);
  });

  it('takes the first block when two share an id', () => {
    const r = composePrompt({
      ...base,
      blocks: [block('persona.p', { body: 'first' }), ...blocks],
    });
    expect(r.instructions[0]).toBe('first');
  });
});

describe('the built-in default prompt pack', () => {
  const pack = parse(
    readFileSync(
      join(import.meta.dirname, '../../../packs/prompts/default-prompts/prompts.yaml'),
      'utf8',
    ),
  ) as PromptsManifest;

  it.each(pack.templates?.map((t) => t.id) ?? [])(
    '%s composes for its method with nothing missing',
    (id) => {
      const template = pack.templates?.find((t) => t.id === id);
      if (!template) throw new Error(id);
      const all = {
        deck_meanings: true,
        spread_meanings: true,
        orientation_hints: true,
        querent: true,
        entities: true,
        history: 3,
        astro: true,
        charts: true,
      };
      const r = composePrompt({
        template,
        blocks: pack.blocks,
        toggles: all,
        localeChain: ['zh-CN', 'zh-TW', 'en'],
        method: id.replace(/^tpl\.(standard|concise)-/, ''), // tpl.standard-iching -> iching
        context: { values: {} },
      });
      expect(r.missing_blocks).toEqual([]);
      expect(r.missing_variables).toEqual([]);
      expect(r.output.length).toBeGreaterThan(0);
      expect(r.block_ids).toEqual(
        template.blocks
          .filter((b) => pack.blocks.some((x) => x.id === b))
          .sort(
            (a, b) =>
              order(a) - order(b) || template.blocks.indexOf(a) - template.blocks.indexOf(b),
          ),
      );
    },
  );

  it('renders the 紫微斗数 stub variables when given, and flags them when not', () => {
    const ziwei = pack.blocks.find((b) => b.id === 'method.ziwei-core');
    if (!ziwei) return;
    const template = { id: 'tpl.ziwei', version: 1, name: 'Z', blocks: [ziwei.id] };
    const without = composePrompt({
      template,
      blocks: pack.blocks,
      toggles: {},
      localeChain: ['en'],
      method: 'ziwei',
      context: { values: {} },
    });
    expect(without.missing_variables).toEqual([
      'ziwei.natal',
      'ziwei.decadal',
      'ziwei.yearly',
      'ziwei.monthly',
      'ziwei.daily',
    ]);
    const values = { ziwei: { natal: 'N', decadal: 'D', yearly: 'Y', monthly: 'M', daily: 'd' } };
    const ok = composePrompt({
      template,
      blocks: pack.blocks,
      toggles: {},
      localeChain: ['en'],
      method: 'ziwei',
      context: { values },
    });
    expect(ok.missing_variables).toEqual([]);
  });
});

const CATEGORY = ['persona', 'method', 'context', 'question', 'output', 'guardrail'];
function order(id: string): number {
  return CATEGORY.indexOf(id.slice(0, id.indexOf('.')));
}
