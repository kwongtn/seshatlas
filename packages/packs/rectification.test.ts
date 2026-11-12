import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  buildQuestionPack,
  EVENT_CATEGORIES,
  HARD_PREDICATE_KINDS,
  PREDICATE_VALUE_KINDS,
  p2Findings,
  type QuestionPack,
  rectifyDataIssues,
  rectifyPackHash,
  SOFT_TECHNIQUE_KINDS,
  SUN_STATE_OPTIONS,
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

const dir = join(methodsDir, 'rectification-default');
const read = (name: string) =>
  parse(readFileSync(join(dir, name), 'utf8')) as Record<string, unknown>;
const files = {
  'questions.yaml': read('questions.yaml'),
  'techniques.yaml': read('techniques.yaml'),
  'schools.yaml': read('schools.yaml'),
};

const LOCALES = ['en', 'zh-CN', 'zh-TW'] as const;
// The hard questions only: what the twelve hard kinds can do. Events are the one extra category, and they are soft (below).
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

// The seventeen hard questions as they stood before the events and techniques were folded in (2026-11-12), in order.
const HARD_IDS = [
  'doc_birth_clock',
  'doc_birth_date',
  'birth_period',
  'weekday',
  'lunar_birthday',
  'zodiac_animal',
  'birth_hour_branch',
  'birth_clock_rough',
  'dark_or_light',
  'year_pillar',
  'month_pillar',
  'day_pillar',
  'hour_pillar',
  'moon_sign',
  'rising_sign',
  'midheaven_sign',
  'yun_age',
];
const isEvent = (q: QuestionPack['questions'][number]) => q.category === 'events';
const hard = pack.questions.filter((q) => !isEvent(q));
const events = pack.questions.filter(isEvent);

describe('rectification-default: the built-in rectification pack', () => {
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
    expect(manifest.data).toEqual(['./questions.yaml', './techniques.yaml', './schools.yaml']);
  });

  it('has zero data problems and zero warnings, and builds a pack', () => {
    const { problems, warnings } = rectifyDataIssues(files);
    expect(problems).toEqual([]);
    expect(warnings).toEqual([]);
    expect(pack.warnings).toEqual([]);
    expect(pack.questions.length).toBeGreaterThan(0);
    expect(pack.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(rectifyPackHash(files)).toBe(pack.hash);
  });

  // The fold of 2026-11-12 added to the hard questions and changed none of them. Their wording is reviewed elsewhere; this pins which they are.
  it('keeps the seventeen hard questions, first and in order, all hard, none about an event or a personality', () => {
    expect(hard.map((q) => q.id)).toEqual(HARD_IDS);
    expect(pack.questions.slice(0, HARD_IDS.length)).toEqual(hard);
    expect(hard.every((q) => q.strength === 'hard')).toBe(true);
    for (const q of hard)
      expect(ALLOWED_CATEGORIES as readonly string[], q.id).toContain(q.category);
    expect(pack.questions.some((q) => q.category === 'personality')).toBe(false);
  });

  it('adds one soft event question per event category, each naming a technique the pack has, and every one has a rule', () => {
    expect(events.map((q) => q.id)).toEqual([...EVENT_CATEGORIES]);
    const ids = new Set(pack.techniques.map((t) => t.id));
    const ruled = new Set(pack.techniques.flatMap((t) => t.rules.map((r) => r.event)));
    for (const q of events) {
      expect(q.strength, q.id).toBe('soft');
      expect(q.predicate.kind, q.id).toBe('technique_rule');
      if (q.predicate.kind !== 'technique_rule') continue;
      expect(ids.has(q.predicate.technique), q.id).toBe(true);
      expect(q.repeat, q.id).toBeGreaterThan(0);
      expect(ruled.has(q.id as (typeof EVENT_CATEGORIES)[number]), `${q.id} has a rule`).toBe(true);
    }
    // Nothing else is soft: events only re-rank, they never remove a window.
    expect(pack.questions.filter((q) => q.strength === 'soft')).toEqual(events);
  });

  it('covers each of the twelve hard predicate kinds with at least one question', () => {
    const used = new Set(pack.questions.map((q) => q.predicate.kind));
    expect([...HARD_PREDICATE_KINDS].filter((k) => !used.has(k))).toEqual([]);
  });

  it('has unique ids and gives every question a value kind its predicate accepts', () => {
    expect(new Set(pack.questions.map((q) => q.id)).size).toBe(pack.questions.length);
    for (const q of hard) {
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
    for (const q of hard)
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

  // Strict form of the X1 sentence check: no label or question says what an event, a house or a palace means.
  it('has no sentence that pairs an event or an astrological word with a verb of meaning', () => {
    const MEANING =
      /\b(means?|meaning|signif(?:y|ies|ied|icator)|indicat\w*|represent\w*|symboli[sz]\w*|rules?s? over|governs?|denotes?|stands? for|implies|suggests?|reveals?|predicts?|foretells?|points? to)\b/i;
    const ZH_MEANING = /(意味着|象征|代表|主宰|预示|预兆|暗示|表示|意指)/;
    const shown: string[] = [];
    for (const q of events)
      for (const field of ['text', 'why', 'help'] as const)
        shown.push(...Object.values(q[field] ?? {}));
    for (const t of pack.techniques) {
      shown.push(...Object.values(t.name));
      for (const r of t.rules) shown.push(...Object.values(r.label));
    }
    expect(shown.filter((s) => MEANING.test(s) || ZH_MEANING.test(s))).toEqual([]);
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

  it('has five techniques of the five kinds, none on by default, each with a source (named from memory, not checked) and no code', () => {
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
    const eventsOf = (id: string) =>
      [...new Set(pack.techniques.find((t) => t.id === id)?.rules.map((r) => r.event))].sort();
    const all = [...EVENT_CATEGORIES].sort();
    for (const id of [
      'western_transit_angles',
      'western_secondary_progression',
      'western_solar_arc',
      'ziwei_liunian_sihua',
    ])
      expect(eventsOf(id), id).toEqual(all);
    // No ten-god listing for a move or an illness: those events are left out rather than invented.
    expect(eventsOf('bazi_dayun_liunian')).toEqual(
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

  it('has en, zh-CN and zh-TW for every technique name', () => {
    for (const t of pack.techniques)
      for (const l of LOCALES) expect(t.name[l]?.trim(), `${t.id}.name.${l}`).toBeTruthy();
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

  it('works without its techniques: a copy that leaves techniques.yaml out still builds, with the event questions and no technique', () => {
    const { 'techniques.yaml': _omitted, ...without } = files;
    const bare = buildQuestionPack('copy-of-default@1.0.0', without);
    expect(bare?.techniques).toEqual([]);
    expect(bare?.questions.map((q) => q.id)).toEqual(pack.questions.map((q) => q.id));
    // The event questions name a technique the copy lacks: a warning, not a refusal (docs/RECTIFICATION-PACKS.md).
    expect(rectifyDataIssues(without).problems).toEqual([]);
  });
});
