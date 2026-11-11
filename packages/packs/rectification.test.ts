import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildQuestionPack,
  HARD_PREDICATE_KINDS,
  PREDICATE_VALUE_KINDS,
  p2Findings,
  rectifyDataIssues,
  SUN_STATE_OPTIONS,
  validatePack,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import _Ajv2020 from 'ajv/dist/2020.js';
import _addFormats from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { methodsDir, packsDir } from './index';

// Same interop as packs.test.ts: Ajv and ajv-formats are CommonJS.
const Ajv2020 = ((_Ajv2020 as { default?: unknown }).default ?? _Ajv2020) as typeof _Ajv2020;
const addFormats = ((_addFormats as { default?: unknown }).default ??
  _addFormats) as typeof _addFormats;

const dir = join(methodsDir, 'rectification-default');
const read = (name: string) =>
  parse(readFileSync(join(dir, name), 'utf8')) as Record<string, unknown>;
const files = { 'questions.yaml': read('questions.yaml'), 'schools.yaml': read('schools.yaml') };

const LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;
// Only what the twelve hard kinds can do: no life-event, family or personality question (contracts section 10, P2).
const ALLOWED_CATEGORIES = [
  'documents',
  'date',
  'time_of_day',
  'place',
  'chart_facts',
  'circumstances',
] as const;

const pack = buildQuestionPack('rectification-default@1.0.0', files);
if (!pack) throw new Error('rectification-default does not build');

describe('rectification-default: the built-in question pack', () => {
  it('validates with zero errors and zero warnings, as a folder', async () => {
    const result = validatePack(await readPackDir(dir));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
  });

  it('is a method pack of the rectification adapter, validated against schemas/method.v1.json', () => {
    const schemasDir = join(packsDir, '..', '..', 'schemas');
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    addFormats(ajv);
    for (const f of readdirSync(schemasDir).filter((x) => x.endsWith('.json')))
      ajv.addSchema(JSON.parse(readFileSync(join(schemasDir, f), 'utf8')));
    const validate = ajv.getSchema('https://seshatlas.local/schemas/method.v1.json');
    if (!validate) throw new Error('method.v1.json not found');
    const manifest = read('method.yaml');
    expect(validate(manifest), JSON.stringify(validate.errors)).toBe(true);
    expect(manifest).toMatchObject({
      id: 'rectification-default',
      adapter: 'rectification',
      input_kind: 'questionnaire',
      publisher: 'builtin',
    });
    expect(manifest.data).toEqual(['./questions.yaml', './schools.yaml']);
  });

  it('has zero data problems and zero warnings, and builds a pack', () => {
    const { problems, warnings } = rectifyDataIssues(files);
    expect(problems).toEqual([]);
    expect(warnings).toEqual([]);
    expect(pack.warnings).toEqual([]);
    expect(pack.questions.length).toBeGreaterThan(0);
    expect(pack.hash).toMatch(/^[0-9a-f]{16}$/);
  });

  it('ships no technique, no soft question and no event, family or personality question', () => {
    expect(pack.techniques).toEqual([]);
    expect(pack.questions.every((q) => q.strength === 'hard')).toBe(true);
    for (const q of pack.questions)
      expect(ALLOWED_CATEGORIES as readonly string[], q.id).toContain(q.category);
  });

  it('covers each of the twelve hard predicate kinds with at least one question', () => {
    const used = new Set(pack.questions.map((q) => q.predicate.kind));
    expect([...HARD_PREDICATE_KINDS].filter((k) => !used.has(k))).toEqual([]);
  });

  it('has unique ids and gives every question a value kind its predicate accepts', () => {
    expect(new Set(pack.questions.map((q) => q.id)).size).toBe(pack.questions.length);
    for (const q of pack.questions) {
      if (q.predicate.kind === 'technique_rule') throw new Error(`${q.id} is soft`);
      expect(PREDICATE_VALUE_KINDS[q.predicate.kind].length, q.id).toBeGreaterThan(0);
      // The one choice predicate lists its options, a subset of the sun states; nothing else lists any.
      if (q.predicate.kind === 'sun_state') {
        expect(q.options?.length, q.id).toBeGreaterThan(0);
        for (const o of q.options ?? [])
          expect(SUN_STATE_OPTIONS as readonly string[], q.id).toContain(o);
      } else expect(q.options, q.id).toBeUndefined();
    }
  });

  it('asks the place-dependent questions only when a place is known', () => {
    const needsPlace = ['sun_state', 'asc_sign', 'mc_sign'];
    for (const q of pack.questions)
      expect(q.applies_when?.place === 'known', q.id).toBe(needsPlace.includes(q.predicate.kind));
  });

  it('has en, zh-CN and zh-TW for every text, why and help, and a source on every question', () => {
    for (const q of pack.questions) {
      for (const field of ['text', 'why', 'help'] as const)
        for (const locale of LOCALES)
          expect(q[field]?.[locale]?.trim(), `${q.id}.${field}.${locale}`).toBeTruthy();
      expect(q.source, q.id).toMatch(/machine converted/);
    }
    for (const s of pack.schools)
      for (const locale of LOCALES) expect(s.name[locale], s.id).toBeTruthy();
  });

  it('keeps the P2 word lists quiet in en and zh-CN (and zh-TW) for every string of the pack', () => {
    const texts: { where: string; locale: string; text: string }[] = [];
    for (const q of pack.questions)
      for (const field of ['text', 'why', 'help'] as const)
        for (const [locale, text] of Object.entries(q[field] ?? {}))
          texts.push({ where: `${q.id}.${field}`, locale, text });
    for (const s of pack.schools)
      for (const [locale, text] of Object.entries(s.name))
        texts.push({ where: `school ${s.id}`, locale, text });
    expect(texts.length).toBeGreaterThan(0);
    const findings = texts.flatMap((t) =>
      p2Findings(t.text, t.locale).map((f) => `${t.where} [${t.locale}] ${f.category}: ${f.word}`),
    );
    expect(findings).toEqual([]);
  });

  it('offers the school presets the contracts name, the default among them', () => {
    expect(pack.schools.map((s) => s.id)).toEqual([
      'common',
      'late_zi_same_day',
      'lunar_new_year',
      'true_solar',
    ]);
    expect(pack.default_school).toBe('common');
    // `common` is the engine's own default school (DEFAULT_SCHOOLS in rectify/types.ts).
    expect(pack.schools[0]?.conventions).toEqual({
      late_zi_next_day: true,
      true_solar_time: false,
      year_divide: 'lichun',
    });
    // Each preset differs from `common` in exactly the convention it is named for.
    const conv = (id: string) => pack.schools.find((s) => s.id === id)?.conventions;
    expect(conv('late_zi_same_day')).toEqual({ ...conv('common'), late_zi_next_day: false });
    expect(conv('lunar_new_year')).toEqual({ ...conv('common'), year_divide: 'lunar_new_year' });
    expect(conv('true_solar')).toEqual({ ...conv('common'), true_solar_time: true });
  });

  it('has a margin for every hard kind, none negative', () => {
    expect(Object.keys(pack.margins).sort()).toEqual([...HARD_PREDICATE_KINDS].sort());
    for (const v of Object.values(pack.margins)) expect(v).toBeGreaterThanOrEqual(0);
  });
});
