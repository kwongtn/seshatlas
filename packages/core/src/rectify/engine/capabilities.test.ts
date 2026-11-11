import { describe, expect, it } from 'vitest';
import {
  activeHardQuestions,
  effectiveCapabilities,
  liveAnswers,
  requiredCapabilities,
} from './capabilities.js';
import { answered, clock, inert, inputOf, settingsOf, yearPillar } from './e2a.fixtures.js';

const moon = answered({ kind: 'sign', sign: 4 });
const asc = answered({ kind: 'sign', sign: 2 });
const years = { kind: 'year_range', from_year: 1980, to_year: 1990 } as const;

describe('activeHardQuestions', () => {
  it('lists answered, not ignored, hard answers sorted by key', () => {
    const i = inputOf({
      settings: settingsOf({ ignored_answers: ['clock'] }),
      answers: {
        moon,
        clock: answered(clock),
        year_pillar: answered(yearPillar),
        hour: inert('skipped'),
        asc: inert('cleared'),
        'marriage#1': answered({ kind: 'event', category: 'marriage', date: '2010-05' }),
        not_in_pack: answered({ kind: 'text', text: 'x' }),
      },
    });
    expect(activeHardQuestions(i).map((r) => r.key)).toEqual(['moon', 'year_pillar']);
    expect(activeHardQuestions(i)[0]?.question.predicate.kind).toBe('moon_sign');
    expect(liveAnswers(i).map(([k]) => k)).toEqual([
      'marriage#1',
      'moon',
      'not_in_pack',
      'year_pillar',
    ]);
  });

  it('a guess stays live (it may rank); every inert state is out', () => {
    const answers = {
      moon: answered({ kind: 'sign', sign: 4 }, { confidence: 'guess' }),
      hour: inert('unknown'),
      asc: inert('declined'),
      clock: inert('cleared'),
      year_pillar: inert('skipped'),
    };
    expect(activeHardQuestions(inputOf({ answers })).map((r) => r.key)).toEqual(['moon']);
  });
});

describe('requiredCapabilities', () => {
  it('names what each live hard question needs, not filtered by any runner', () => {
    const r = requiredCapabilities(
      inputOf({ answers: { moon, asc, clock: answered(clock), when: answered(years) } }),
    );
    expect(r).toEqual([
      { question: 'asc', requires: ['kernel.angles', 'civil.tz'] },
      { question: 'clock', requires: ['civil.tz'] },
      { question: 'moon', requires: ['ephemeris.astronomy'] },
      { question: 'when', requires: [] },
    ]);
  });
});

describe('effectiveCapabilities', () => {
  const answers = { moon, asc, year_pillar: answered(yearPillar) };

  it('is sorted and is the same on the browser and the server while only shared capabilities are used', () => {
    const b = effectiveCapabilities(inputOf({ runner: 'browser-worker', answers }));
    const s = effectiveCapabilities(inputOf({ runner: 'server', answers }));
    expect(b).toEqual(['civil.tz', 'ephemeris.astronomy', 'kernel.angles', 'kernel.pillars']);
    expect(s).toEqual(b);
  });

  it('leaves out what the runner does not provide', () => {
    const i = inputOf({ answers });
    i.capabilities = i.capabilities.filter((c) => c !== 'kernel.angles');
    expect(effectiveCapabilities(i)).not.toContain('kernel.angles');
  });

  it('adds the chosen techniques only in the soft stage', () => {
    const hard = inputOf({ stage: 'hard', technique_ids: ['swiss_only'], answers });
    expect(effectiveCapabilities(hard)).not.toContain('ephemeris.swiss');
    const soft = inputOf({
      stage: 'soft',
      runner: 'server',
      technique_ids: ['swiss_only', 'ziwei_flow'],
      answers,
    });
    expect(effectiveCapabilities(soft)).toEqual(
      expect.arrayContaining(['ephemeris.swiss', 'chart.ziwei']),
    );
  });

  it('a technique with an accepted alternative uses the alternative only where the first choice is missing', () => {
    const on = (runner: 'server' | 'browser-worker') =>
      effectiveCapabilities(inputOf({ stage: 'soft', runner, technique_ids: ['transit'] }));
    expect(on('server')).toContain('ephemeris.swiss');
    expect(on('server')).not.toContain('ephemeris.astronomy');
    expect(on('browser-worker')).toContain('ephemeris.astronomy');
    expect(on('browser-worker')).not.toContain('ephemeris.swiss');
  });

  it('a technique no runner alternative serves drops out instead of being degraded', () => {
    const caps = effectiveCapabilities(
      inputOf({ stage: 'soft', runner: 'browser-worker', technique_ids: ['swiss_only'] }),
    );
    expect(caps).not.toContain('ephemeris.swiss');
    expect(caps).not.toContain('ephemeris.astronomy');
  });
});
