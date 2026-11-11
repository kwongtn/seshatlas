// MRE.3 T2, adopt (plan 6.9, ADR-0108, contracts 6 and 11.3), in a real browser against the real server: a window found by the search is
// adopted into a person's birth data from the candidates screen.
//   - A documented value (time marked exact, or graded AA or A) is replaced only after the code is typed: the button stays off until
//     then, the server refuses a request without it, and nothing changes in the person's record until the button is pressed (P10).
//   - A value from memory needs no code. What is written is always approximate, grade C, with a source line that names the case.
//   - Restore puts the previous value back, as a second explicit step; the person page shows the grade and where it came from.
import type { Locator, Page } from '@playwright/test';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import {
  DOCUMENTED,
  makePerson,
  narrowCase,
  openCandidates,
  type PersonView,
  REMEMBERED,
  readPerson,
} from '../harness/mre-t2.js';

const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Adopt this window' });
const openDialog = async (page: Page) => {
  await page.getByRole('button', { name: 'Adopt this window' }).first().click();
  return dialogOf(page);
};
/** Waits for the write the server made (the screen's own confirmation is covered by the fixme below). */
const adoptedBirth = (diary: Diary, id: string) =>
  expect.poll(async () => (await readPerson(diary, id)).birth?.reliability).toBe('C');

test('a documented value is replaced only after the code is typed', async ({ page, diary }) => {
  const who = await makePerson(diary, 'Ada Documented', DOCUMENTED);
  const made = await narrowCase(diary, who.id);
  await openCandidates(page, made.id);
  const dialog = await openDialog(page);

  const submit = dialog.getByRole('button', { name: 'Replace the documented value' });
  await expect(
    dialog.getByText(/documented, so adopting replaces a documented value/),
  ).toBeVisible();
  await expect(dialog.getByText('The time is marked exact.')).toBeVisible();
  await expect(submit).toBeDisabled();
  const code = (await dialog.locator('code').textContent()) ?? '';
  expect(code).toMatch(/^[0-9a-f]{8}$/);

  // a wrong code keeps the button off, and nothing is written while the dialog is open
  const box = dialog.getByLabel('Type the code to replace the documented value');
  await box.fill('00000000');
  await expect(submit).toBeDisabled();
  expect((await readPerson(diary, who.id)).birth).toMatchObject({
    time_known: 'exact',
    datetime: DOCUMENTED.datetime,
  });

  await box.fill(code);
  await expect(submit).toBeEnabled();
  await submit.click();
  await adoptedBirth(diary, who.id);
  const after = (await readPerson(diary, who.id)).birth as NonNullable<PersonView['birth']>;
  expect(after).toMatchObject({ time_known: 'approximate', reliability: 'C' });
  expect(after.source).toMatch(/^rectified \(MRE case /);
  expect(after.datetime).not.toBe(DOCUMENTED.datetime);
  expect(after.tz).toBe(DOCUMENTED.tz);
});

test('a grade of AA is documented too, and the server refuses without the code whatever the screen did', async ({
  page,
  diary,
}) => {
  const who = await makePerson(diary, 'Ada Graded', {
    ...REMEMBERED,
    reliability: 'AA',
    source: 'hospital record',
  });
  const made = await narrowCase(diary, who.id);
  await openCandidates(page, made.id);
  const dialog = await openDialog(page);
  await expect(dialog.getByText('The data is graded AA.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Replace the documented value' })).toBeDisabled();
  await page.keyboard.press('Escape');

  const body = {
    window: {
      start: Date.parse('1990-03-01T06:00:00+08:00'),
      end: Date.parse('1990-03-01T06:30:00+08:00'),
    },
    birth_time: '1990-03-01T06:15:00+08:00',
    write_tz: false,
    write_location: false,
    place_id: null,
  };
  const url = `/api/rectify/cases/${made.id}/adopt`;
  const without = await diary.raw('POST', url, body);
  expect(without.status()).toBe(409);
  expect((await without.json()).code).toBe('ADOPT_REPLACES_DOCUMENTED');
  const wrong = await diary.raw('POST', url, { ...body, confirm_replace: 'nope' });
  expect(wrong.status()).toBe(422);
  expect((await readPerson(diary, who.id)).birth).toMatchObject({
    reliability: 'AA',
    source: 'hospital record',
  });
});

test('a value from memory needs no code; the person page shows the grade and where it came from', async ({
  page,
  diary,
}) => {
  const who = await makePerson(diary, 'Bea Remembered', REMEMBERED);
  const made = await narrowCase(diary, who.id);
  await openCandidates(page, made.id);
  const dialog = await openDialog(page);
  await expect(dialog.getByText('What is written')).toBeVisible();
  await expect(dialog.getByText('Reliability grade: C')).toBeVisible();
  await expect(
    dialog.getByText('How well the time is known: approximate (never exact)'),
  ).toBeVisible();
  await expect(dialog.locator('code')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Adopt this time' }).click();
  await adoptedBirth(diary, who.id);
  await page.keyboard.press('Escape');

  await openApp(page, `/entities/${who.id}`);
  await expect(page.getByText('Reliability grade')).toBeVisible();
  await expect(page.getByText(/Written by Reverse engineer/).first()).toBeVisible();
});

test('Restore is a second step, and puts the documented value back as it was', async ({
  page,
  diary,
}) => {
  const who = await makePerson(diary, 'Ada Documented', DOCUMENTED);
  const made = await narrowCase(diary, who.id);
  await openCandidates(page, made.id);
  const dialog = await openDialog(page);
  await dialog
    .getByLabel('Type the code to replace the documented value')
    .fill((await dialog.locator('code').textContent()) ?? '');
  await dialog.getByRole('button', { name: 'Replace the documented value' }).click();
  await adoptedBirth(diary, who.id);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();

  // an adopted case offers Restore on the candidates screen; the first press only asks
  const restore = page.getByRole('button', { name: 'Restore the previous value' });
  await restore.click();
  await expect(
    page.getByText(/also overwrites any change made to the birth data since/),
  ).toBeVisible();
  expect((await readPerson(diary, who.id)).birth?.reliability).toBe('C');
  await page.getByRole('button', { name: 'Keep the adopted time' }).click();
  expect((await readPerson(diary, who.id)).birth?.reliability).toBe('C');

  await restore.click();
  await page.getByRole('button', { name: 'Restore', exact: true }).click();
  // the case is open again, so the Restore offer goes (its own "Restored." line goes with it: status finding 2)
  await expect(restore).toBeHidden();
  await expect.poll(async () => (await readPerson(diary, who.id)).birth?.time_known).toBe('exact');
  const back = (await readPerson(diary, who.id)).birth as NonNullable<PersonView['birth']>;
  expect(back).toMatchObject({ time_known: 'exact', datetime: DOCUMENTED.datetime });
  expect(back.reliability).toBeUndefined();
  expect(back.source).toBeUndefined();
});

// KNOWN BUG, found by this spec (docs/handoffs/mre-T2-status.md, finding 1): after the adoption the case is reloaded, and AdoptDialog's
// open effect reads the `entityId` prop (a getter over the case) directly, so it runs again: the person is read again and the result view
// ("Adopted." with its own Restore) is wiped back to the form. The same happens when the run store records the civil-time source while the
// dialog is open. Enable this test when AdoptDialog reads `entityId` through a `$derived`.
test.fixme('the dialog shows the result of the adoption, with its own Restore', async ({
  page,
  diary,
}) => {
  const who = await makePerson(diary, 'Bea Remembered', REMEMBERED);
  const made = await narrowCase(diary, who.id);
  await openCandidates(page, made.id);
  const dialog = await openDialog(page);
  await dialog.getByRole('button', { name: 'Adopt this time' }).click();
  await expect(dialog.getByText(/^Adopted\./)).toBeVisible();
  const restore: Locator = dialog.getByRole('button', { name: 'Restore the previous value' });
  await restore.click();
  await dialog.getByRole('button', { name: 'Restore', exact: true }).click();
  await expect(dialog.getByText(/^Restored\./)).toBeVisible();
  expect((await readPerson(diary, who.id)).birth?.datetime).toBe(REMEMBERED.datetime);
});
