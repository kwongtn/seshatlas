// MRE.3 T0: the harness itself (e2e/harness/mre.ts). A case is created through the API with answers, settings and a place, read back as the
// server holds it, autosaved by key, and the operator's compute switch set in the environment reaches the capabilities route.
import { expect, test } from '../fixtures.js';
import {
  COMPUTE_SERVER_OFF,
  capabilities,
  createCase,
  GOLDEN,
  installClock,
  KL,
  patchCase,
  readCase,
  SETTINGS,
} from '../harness/mre.js';

test.beforeEach(({ page }, info) => installClock(page, info));

test('a case made with answers and a place reads back as the server holds it', async ({
  diary,
}) => {
  const made = await createCase(diary, {
    title: 'Harness smoke',
    settings: SETTINGS.kualaLumpur1990,
    answers: { ...GOLDEN.dateAndClock, ...GOLDEN.skipped },
  });
  expect(made).toMatchObject({ title: 'Harness smoke', answer_count: 2 });

  const back = await readCase(diary, made.id);
  expect(back.id).toBe(made.id);
  expect(back.settings).toMatchObject({
    places: [KL],
    gender: 'female',
    range: SETTINGS.kualaLumpur1990.range,
  });
  expect(back.answers.birth_period).toMatchObject({
    state: 'answered',
    value: GOLDEN.dateAndClock.birth_period.value,
    confidence: 'think_so',
  });
  expect(back.answers.weekday).toMatchObject({ state: 'skipped' });
});

test('every golden answer set is accepted by the built-in pack', async ({ diary }) => {
  for (const [name, answers] of Object.entries(GOLDEN)) {
    const made = await createCase(diary, {
      title: `Golden ${name}`,
      settings: SETTINGS.kualaLumpur1990,
      answers,
    });
    expect(Object.keys(made.answers).sort(), name).toEqual(Object.keys(answers).sort());
  }
});

test('autosave merges by key and keeps the replaced value in history', async ({ diary }) => {
  const made = await createCase(diary, {
    title: 'Harness autosave',
    answers: GOLDEN.yearPillar,
  });
  const patched = await patchCase(diary, made.id, {
    answers: { year_pillar: { state: 'unknown' } },
  });
  expect(patched.answers.year_pillar).toMatchObject({ state: 'unknown' });
  expect(patched.answers.year_pillar?.history[0]).toMatchObject({
    state: 'answered',
    value: GOLDEN.yearPillar.year_pillar.value,
  });
});

test.describe('with server-side compute switched off by the operator', () => {
  test.use({ serverEnv: COMPUTE_SERVER_OFF });

  test('the environment variable reaches the capabilities route', async ({ diary }) => {
    const caps = await capabilities(diary);
    expect(caps.compute.server).toMatchObject({ available: false, operator_enabled: false });
  });
});
