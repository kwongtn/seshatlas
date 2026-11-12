import { CaseSettings, QuestionPack } from '@seshatlas/core';
import { describe, expect, it } from 'vitest';
import { MARRIAGE, PACK_SOFT } from '../run/run.fakes.js';
import { autoSoft, autoTechniqueIds, datedEvents } from './events.js';

const entry = (over: Record<string, unknown>) => ({ ...MARRIAGE, ...over });
const settings = (soft: { enabled: boolean; techniques: string[] }, ignored: string[] = []) =>
  CaseSettings.parse({ soft, ignored_answers: ignored });
const UNTOUCHED = { enabled: false, techniques: [] };

describe('datedEvents', () => {
  it('counts the answered, dated events of soft questions, sorted by key', () => {
    const answers = { 'marriage#2': MARRIAGE, 'marriage#1': MARRIAGE };
    expect(datedEvents(answers, PACK_SOFT)).toEqual(['marriage#1', 'marriage#2']);
  });

  it('leaves out skipped, unknown, declined and cleared answers and ignored keys', () => {
    const answers = {
      'marriage#1': MARRIAGE,
      'marriage#2': { state: 'skipped' as const },
      'marriage#3': { state: 'unknown' as const },
      'marriage#4': { state: 'declined' as const },
      'marriage#5': { state: 'cleared' as const },
      'marriage#6': MARRIAGE,
    };
    expect(datedEvents(answers, PACK_SOFT, ['marriage#6'])).toEqual(['marriage#1']);
  });

  it('leaves out hard answers, other value kinds and questions the pack does not have', () => {
    const answers = {
      year_pillar: { state: 'answered' as const, value: { kind: 'text' as const, text: 'x' } },
      'marriage#1': entry({ value: { kind: 'text', text: 'last June' } }),
      'divorce#1': MARRIAGE,
    };
    expect(datedEvents(answers, PACK_SOFT)).toEqual([]);
    expect(datedEvents({ born: MARRIAGE }, PACK_SOFT)).toEqual([]);
  });

  it('counts a guess: it was entered (the engine itself does not score a guess)', () => {
    expect(datedEvents({ 'marriage#1': entry({ confidence: 'guess' }) }, PACK_SOFT)).toHaveLength(
      1,
    );
  });
});

describe('autoTechniqueIds', () => {
  it('lists every technique of the pack when it marks none', () => {
    expect(autoTechniqueIds(PACK_SOFT)).toEqual(['astro_tech', 'bazi_tech', 'swiss_only']);
  });

  it('keeps to the ones the pack marks as default', () => {
    const marked = QuestionPack.parse({
      ...PACK_SOFT,
      techniques: PACK_SOFT.techniques.map((x, i) => ({ ...x, enabled_default: i === 1 })),
    });
    expect(autoTechniqueIds(marked)).toEqual(['bazi_tech']);
  });

  it('stops at twenty, the cap of the setting', () => {
    const many = {
      techniques: Array.from({ length: 25 }, (_, i) => ({
        ...PACK_SOFT.techniques[0],
        id: `t${i}`,
      })),
    } as unknown as QuestionPack;
    expect(autoTechniqueIds(many)).toHaveLength(20);
  });
});

describe('autoSoft', () => {
  const one = { 'marriage#1': MARRIAGE };

  it('switches the ranking on with the pack techniques when the first dated event exists and the switch is untouched', () => {
    expect(autoSoft(one, settings(UNTOUCHED), PACK_SOFT)).toEqual({
      enabled: true,
      techniques: ['astro_tech', 'bazi_tech', 'swiss_only'],
    });
  });

  it('does nothing without a dated event, without the pack, or when the pack lists no techniques', () => {
    expect(autoSoft({}, settings(UNTOUCHED), PACK_SOFT)).toBeNull();
    expect(
      autoSoft({ 'marriage#1': { state: 'skipped' } }, settings(UNTOUCHED), PACK_SOFT),
    ).toBeNull();
    expect(autoSoft(one, settings(UNTOUCHED, ['marriage#1']), PACK_SOFT)).toBeNull();
    expect(autoSoft(one, settings(UNTOUCHED), null)).toBeNull();
    expect(autoSoft(one, settings(UNTOUCHED), { ...PACK_SOFT, techniques: [] })).toBeNull();
  });

  it('leaves a touched switch alone: on, or off with techniques kept', () => {
    expect(autoSoft(one, settings({ enabled: true, techniques: [] }), PACK_SOFT)).toBeNull();
    expect(
      autoSoft(one, settings({ enabled: true, techniques: ['bazi_tech'] }), PACK_SOFT),
    ).toBeNull();
    expect(
      autoSoft(one, settings({ enabled: false, techniques: ['bazi_tech'] }), PACK_SOFT),
    ).toBeNull();
  });
});
