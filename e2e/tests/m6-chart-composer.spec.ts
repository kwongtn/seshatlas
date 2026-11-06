// Charts in the prompt composer and on the reading page (ADR-0047): `{{ziwei.natal}}` is filled from the querent's
// birth data; a profile that hides birth data refuses it in plain words, like the other entity variables, and the
// real birth data is nowhere in the preview; the bundle's own chart section follows the same rule. The reading's
// "Calendar and sky" shows the planet table once the operator lists the western provider (SESHATLAS_PROVIDERS).
import { expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { person } from '../harness/m6.js';

const BLOCK = 'Include the 紫微斗数 chart data of the querent';
const FACTS = ['木三局', '壬午', '破军']; // 五行局, 命宫 stem-branch, 命主: only the chart can say these
const SECRETS = ['Mira Chart', '2000-08-16', '2000-8-16', '二〇〇〇年']; // the name and the birth date, in the ways a chart writes it

test('{{ziwei.natal}} fills from the querent; pseudonyms refuse it in words and hide the birth data', async ({
  page,
  diary,
}) => {
  test.setTimeout(90_000);
  const mira = await person(diary, 'Mira Chart');
  const { reading } = await diary.createReading(
    readingBody({
      question: 'What should I weigh first?',
      querent: { type: 'entity', id: mira.id },
    }),
  );
  await openApp(page, `/readings/${reading.id}/export`);
  const preview = page.getByRole('region', { name: 'Preview' }).locator('pre');
  const pool = page.getByRole('region', { name: 'Blocks', exact: true });
  const variables = page.getByRole('region', { name: 'Variables' });

  // ---- 1. The built-in chart block, added from the pool: the variables resolve to the 命盘 table ----
  await expect(preview).toContainText('What should I weigh first?');
  await expect(preview).not.toContainText('木三局');
  await pool.getByRole('button', { name: `Add “${BLOCK}” to the template` }).click();
  for (const fact of FACTS) await expect(preview).toContainText(fact);
  await expect(preview).toContainText('| 命宫 | 壬午 | 紫微 |'); // the 命盘 table, the 命宫 row
  await expect(preview).toContainText(
    'Computed by ziwei v1. This is a calculation, not an interpretation.',
  );
  await expect(variables).toContainText('ziwei.natal');
  await expect(variables).toContainText('(needs the querent’s birth data)');
  await expect(variables).not.toContainText('Left out');

  // ---- 2. Pseudonyms: the chart is a quasi-identifier, so it is refused, and the page says why ----
  await page.getByLabel('Redaction', { exact: true }).selectOption('pseudonymize');
  await expect(variables.getByRole('note').first()).toContainText(
    'Left out: the redaction profile hides birth data.',
  );
  await expect(variables.getByRole('note')).toHaveCount(5); // natal, decadal, yearly, monthly, daily (the footer line is no birth data)
  await expect(preview).not.toContainText('| 命宫 |'); // the block's own words stay; the table does not
  for (const fact of [...FACTS, ...SECRETS]) await expect(preview).not.toContainText(fact);
  await expect(preview).toContainText('What should I weigh first?'); // the rest of the bundle is there

  // ---- 3. Remove people: the same, and the same words ----
  await page.getByLabel('Redaction', { exact: true }).selectOption('strip');
  await expect(variables.getByRole('note').first()).toContainText(
    'the redaction profile hides birth data',
  );
  for (const fact of [...FACTS, ...SECRETS]) await expect(preview).not.toContainText(fact);

  // ---- 4. Back to none: the chart is back (the refusal followed the profile, not a stuck state) ----
  await page.getByLabel('Redaction', { exact: true }).selectOption('none');
  await expect(preview).toContainText('木三局');
  await expect(variables.getByRole('note')).toHaveCount(0);
});

test('the bundle carries the querent’s charts only when birth data may leave; never under strip', async ({
  diary,
}) => {
  const mira = await person(diary, 'Mira Chart');
  const { reading } = await diary.createReading(
    readingBody({
      question: 'What should I weigh first?',
      querent: { type: 'entity', id: mira.id },
    }),
  );
  const markdown = async (redaction_profile: string) =>
    (
      await diary.send<{ markdown: string }>('POST', `/api/readings/${reading.id}/bundle-preview`, {
        toggles: { charts: true, astro: true },
        redaction_profile,
      })
    ).markdown;
  const none = await markdown('none');
  for (const fact of FACTS) expect(none, fact).toContain(fact);
  for (const profile of ['strip', 'pseudonymize']) {
    const text = await markdown(profile);
    for (const hidden of [...FACTS, ...SECRETS])
      expect(text, `${profile}: ${hidden}`).not.toContain(hidden);
  }
  // The owner may allow full birth data under pseudonyms (Settings > Privacy); then the chart is in again.
  const settings = await diary.get<{ redaction_options: Record<string, unknown> }>('/api/settings');
  await diary.updateSettings({
    redaction_options: { ...settings.redaction_options, keep_birth_data: true },
  });
  expect(await markdown('pseudonymize')).toContain('木三局');
  expect(await markdown('strip')).not.toContain('木三局');
});

test('by default the sky is the calendar and the moon only: no planet table', async ({
  page,
  diary,
}) => {
  const { reading } = await diary.createReading(readingBody());
  await openApp(page, `/readings/${reading.id}`);
  const sky = page.getByRole('region', { name: 'Calendar and sky' });
  await expect(sky).toContainText('Computed by moon v1.0');
  await expect(sky.getByRole('table')).toHaveCount(0);
});

test.describe('with the western provider listed by the operator', () => {
  test.use({ serverEnv: { SESHATLAS_PROVIDERS: 'lunar,moon,western-astrology' } });

  test('the reading page’s “Calendar and sky” has the planet table, with its footer', async ({
    page,
    diary,
  }) => {
    const { reading } = await diary.createReading(readingBody());
    await openApp(page, `/readings/${reading.id}`);
    const sky = page.getByRole('region', { name: 'Calendar and sky' });
    await expect(sky).toContainText('Planets · western sky');
    const planets = sky.getByRole('table', { name: /^Planets on / });
    await expect(planets.getByRole('row')).toHaveCount(13); // header + ten planets + the two lunar nodes (default bodies, ADR-0051)
    // 2026-10-31 17:48 in Kuala Lumpur: the Sun at 7.99 degrees of Scorpio (checked against the golden fixture's day).
    await expect(planets.getByRole('row', { name: /^Sun Scorpio 7\.9\d°/ })).toBeVisible();
    await expect(planets.getByRole('row', { name: /^Moon Cancer / })).toBeVisible();
    await expect(sky).toContainText(
      'Computed by western-astrology v1. This is a calculation, not an interpretation.',
    );
    await expect(sky).toContainText('Computed by lunar v1.0');
  });
});
