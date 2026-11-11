import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildQuestionPack,
  EVENT_CATEGORIES,
  HARD_PREDICATE_KINDS,
  p2Findings,
  type QuestionPack,
  rectifyDataIssues,
  rectifyPackHash,
  SOFT_TECHNIQUE_KINDS,
  techniqueIssues,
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

const load = (id: string) => {
  const dir = join(methodsDir, id);
  const read = (name: string) =>
    parse(readFileSync(join(dir, name), 'utf8')) as Record<string, unknown>;
  return { dir, read };
};
const soft = load('rectification-soft');
const base = load('rectification-default');
const files = {
  'questions.yaml': soft.read('questions.yaml'),
  'techniques.yaml': soft.read('techniques.yaml'),
  'schools.yaml': soft.read('schools.yaml'),
};
const LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;

const pack = buildQuestionPack('rectification-soft@1.0.0', files);
if (!pack) throw new Error('rectification-soft does not build');
const defaultPack = buildQuestionPack('rectification-default@1.0.0', {
  'questions.yaml': base.read('questions.yaml'),
  'schools.yaml': base.read('schools.yaml'),
});
if (!defaultPack) throw new Error('rectification-default does not build');

const isEvent = (q: QuestionPack['questions'][number]) => q.category === 'events';

describe('rectification-soft: the built-in soft pack', () => {
  it('validates with zero errors and zero warnings, as a folder', async () => {
    const result = validatePack(await readPackDir(soft.dir));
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
    const manifest = soft.read('method.yaml');
    expect(validate(manifest), JSON.stringify(validate.errors)).toBe(true);
    expect(manifest).toMatchObject({
      id: 'rectification-soft',
      adapter: 'rectification',
      input_kind: 'questionnaire',
      publisher: 'builtin',
    });
    expect(manifest.data).toEqual(['./questions.yaml', './techniques.yaml', './schools.yaml']);
  });

  it('has zero data problems and zero warnings, and builds a pack of its own hash', () => {
    const { problems, warnings } = rectifyDataIssues(files);
    expect(problems).toEqual([]);
    expect(warnings).toEqual([]);
    expect(pack.warnings).toEqual([]);
    expect(pack.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(pack.hash).not.toBe(defaultPack.hash);
    expect(rectifyPackHash(files)).toBe(pack.hash);
  });

  // The engine takes ONE pack, so this one carries a copy of the default's questions and schools. A copy can drift; this cannot.
  it('carries the non-event questions and the schools of rectification-default unchanged', () => {
    expect(pack.questions.filter((q) => !isEvent(q))).toEqual(defaultPack.questions);
    expect(pack.schools).toEqual(defaultPack.schools);
    expect(pack.default_school).toBe(defaultPack.default_school);
    expect(pack.margins).toEqual(defaultPack.margins);
    // The hard questions come first, in the default's order, then the events.
    expect(pack.questions.slice(0, defaultPack.questions.length)).toEqual(defaultPack.questions);
  });

  it('adds one soft event question per event category, each naming a technique the pack has', () => {
    const events = pack.questions.filter(isEvent);
    expect(events.map((q) => q.id)).toEqual([...EVENT_CATEGORIES]);
    const ids = new Set(pack.techniques.map((t) => t.id));
    for (const q of events) {
      expect(q.strength, q.id).toBe('soft');
      expect(q.predicate.kind, q.id).toBe('technique_rule');
      if (q.predicate.kind !== 'technique_rule') continue;
      expect(ids.has(q.predicate.technique), q.id).toBe(true);
      expect(q.repeat, q.id).toBeGreaterThan(0);
    }
    // Nothing else is soft; no personality question; the hard kinds are all still covered.
    expect(pack.questions.filter((q) => q.strength === 'soft')).toEqual(events);
    expect(pack.questions.some((q) => q.category === 'personality')).toBe(false);
    const used = new Set(pack.questions.map((q) => q.predicate.kind));
    expect([...HARD_PREDICATE_KINDS].filter((k) => !used.has(k))).toEqual([]);
  });

  it('has five techniques of the five kinds, none on by default, each with a source and no code', () => {
    expect(pack.techniques.map((t) => t.kind).sort()).toEqual([...SOFT_TECHNIQUE_KINDS].sort());
    expect(new Set(pack.techniques.map((t) => t.id)).size).toBe(pack.techniques.length);
    for (const t of pack.techniques) {
      expect(t.enabled_default, t.id).toBe(false);
      expect(t.source.length, t.id).toBeGreaterThan(20);
      expect(t.source, t.id).toMatch(/from memory, not checked/);
      expect(t.rules.length, t.id).toBeGreaterThan(0);
    }
    const total = pack.techniques.reduce((n, t) => n + t.rules.length, 0);
    expect(total).toBeLessThanOrEqual(200);
  });

  it('declares what each technique needs: the Western ones only Sun to Pluto (astronomy), never Swiss', () => {
    const by = Object.fromEntries(pack.techniques.map((t) => [t.kind, t]));
    for (const kind of [
      'western.transit_to_angle',
      'western.secondary_progression',
      'western.solar_arc',
    ]) {
      expect(by[kind]?.requires, kind).toEqual(['kernel.angles', 'ephemeris.astronomy']);
      expect(by[kind]?.accepts, kind).toBeUndefined();
    }
    expect(by['ziwei.liunian_sihua']?.requires).toEqual(['chart.ziwei']);
    expect(by['bazi.dayun_liunian']?.requires).toEqual(['kernel.pillars']);
    for (const t of pack.techniques) expect(t.requires, t.id).not.toContain('ephemeris.swiss');
  });

  it('gives every rule a source, a label in three languages, and ids the technique code can read', () => {
    for (const t of pack.techniques) {
      expect(techniqueIssues(t), t.id).toEqual([]);
      expect(new Set(t.rules.map((r) => r.id)).size, t.id).toBe(t.rules.length);
      for (const r of t.rules) {
        expect(EVENT_CATEGORIES as readonly string[], `${t.id}.${r.id}`).toContain(r.event);
        expect(r.source, `${t.id}.${r.id}`).toMatch(/from memory, not checked/);
        for (const l of LOCALES) expect(r.label[l]?.trim(), `${t.id}.${r.id}.${l}`).toBeTruthy();
      }
    }
  });

  it('covers every event category in the three Western techniques and 紫微, and the 八字 table says which it skips', () => {
    const events = (id: string) =>
      [...new Set(pack.techniques.find((t) => t.id === id)?.rules.map((r) => r.event))].sort();
    const all = [...EVENT_CATEGORIES].sort();
    for (const id of [
      'western_transit_angles',
      'western_secondary_progression',
      'western_solar_arc',
      'ziwei_liunian_sihua',
    ])
      expect(events(id), id).toEqual(all);
    // No ten-god listing for a move or an illness: those events are left out rather than invented.
    expect(events('bazi_dayun_liunian')).toEqual(
      all.filter((e) => e !== 'relocation' && e !== 'illness_or_accident'),
    );
  });

  it('has the orbs in rising order of date vagueness, in the unit of the tradition', () => {
    for (const t of pack.techniques) {
      const o = t.orb_by_precision;
      expect(o.day, t.id).toBeLessThanOrEqual(o.month);
      expect(o.month, t.id).toBeLessThanOrEqual(o.year);
    }
  });

  it('has en, zh-CN and zh-TW for every text, why, help, name and label', () => {
    for (const q of pack.questions.filter(isEvent))
      for (const field of ['text', 'why', 'help'] as const)
        for (const l of LOCALES)
          expect(q[field]?.[l]?.trim(), `${q.id}.${field}.${l}`).toBeTruthy();
    for (const t of pack.techniques)
      for (const l of LOCALES) expect(t.name[l]?.trim(), `${t.id}.name.${l}`).toBeTruthy();
  });

  it('keeps the P2 word lists quiet in every language for every shown string of the pack', () => {
    const texts: { where: string; locale: string; text: string }[] = [];
    for (const q of pack.questions)
      for (const field of ['text', 'why', 'help'] as const)
        for (const [locale, text] of Object.entries(q[field] ?? {}))
          texts.push({ where: `${q.id}.${field}`, locale, text });
    for (const t of pack.techniques) {
      for (const [locale, text] of Object.entries(t.name))
        texts.push({ where: `${t.id}.name`, locale, text });
      for (const r of t.rules)
        for (const [locale, text] of Object.entries(r.label))
          texts.push({ where: `${t.id}.${r.id}`, locale, text });
    }
    for (const s of pack.schools)
      for (const [locale, text] of Object.entries(s.name))
        texts.push({ where: `school ${s.id}`, locale, text });
    // The English of every source is shown on screen too (the Chinese titles in it have no list to check against).
    for (const t of pack.techniques) {
      texts.push({ where: `${t.id}.source`, locale: 'en', text: t.source });
      for (const r of t.rules)
        if (r.source) texts.push({ where: `${t.id}.${r.id}.source`, locale: 'en', text: r.source });
    }
    expect(texts.length).toBeGreaterThan(300);
    const findings = texts.flatMap((t) =>
      p2Findings(t.text, t.locale).map((f) => `${t.where} [${t.locale}] ${f.category}: ${f.word}`),
    );
    expect(findings).toEqual([]);
  });

  // Strict form of the X1 sentence check for this pack: no label or question says what an event, a house or a palace means.
  it('has no sentence that pairs an event or an astrological word with a verb of meaning', () => {
    const MEANING =
      /\b(means?|meaning|signif(?:y|ies|ied|icator)|indicat\w*|represent\w*|symboli[sz]\w*|rules?s? over|governs?|denotes?|stands? for|implies|suggests?|reveals?|predicts?|foretells?|points? to)\b/i;
    const ZH_MEANING = /(意味着|象征|代表|主宰|预示|预兆|暗示|表示|意指)/;
    const shown: string[] = [];
    for (const q of pack.questions.filter(isEvent))
      for (const field of ['text', 'why', 'help'] as const)
        shown.push(...Object.values(q[field] ?? {}));
    for (const t of pack.techniques) {
      shown.push(...Object.values(t.name));
      for (const r of t.rules) shown.push(...Object.values(r.label));
    }
    expect(shown.filter((s) => MEANING.test(s) || ZH_MEANING.test(s))).toEqual([]);
  });

  it('is data only: an unknown key anywhere is refused, so a technique cannot carry code', () => {
    const doc = structuredClone(files['techniques.yaml']) as {
      techniques: Record<string, unknown>[];
    };
    const first = doc.techniques[0];
    if (!first) throw new Error('no technique');
    first.script = 'return 1';
    const { problems } = rectifyDataIssues({ ...files, 'techniques.yaml': doc });
    expect(problems.length).toBeGreaterThan(0);
    expect(problems.map((p) => p.message).join('\n')).toMatch(/key the format does not know/);
  });
});
