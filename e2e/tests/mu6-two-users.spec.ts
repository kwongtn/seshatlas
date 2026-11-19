// MU.6a: two people on one server, through two browser profiles. The administrator is the fixture's own (made by setup); the members come
// in through the real invitation link or, where an invitation is not the subject, through the same route called by the API. Every test has its
// own server that takes five accounts (SESHATLAS_MAX_USERS=5; the default is one). The screens under test are driven by clicking; the API
// helpers do the setup and read back what the server says.
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { expect, NAME, openApp, PASSPHRASE, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { authorizeUrl, callTool, exchange, pkce, register, type Tokens } from '../harness/m4.js';
import {
  ADA_USERNAME,
  BEA,
  CAL,
  FIVE,
  idOf,
  joined,
  newProfile,
  people,
  signIn,
} from '../harness/mu.js';
import { E2E_ASSETS } from '../harness/paths.js';

test.use({ serverEnv: FIVE });

const NOT_FOUND = 'This could not be found. It may have been deleted.';
const WRONG = 'not the passphrase at all';
/** A well-formed id that no record has. */
const UNKNOWN_ID = '0194a6b0-0000-7000-8000-000000000001';
/** A canary: nothing but the member's own pages may ever show it. */
const CANARY = 'Bea canary: the lighthouse keeper';

/** The text of the page body without the chrome that changes (the sidebar shows who is signed in). */
const mainText = async (page: Page) => (await page.locator('main').first().textContent()) ?? '';

// ---- (a) invitations ------------------------------------------------------------------------------------------------------------------

test('an invitation works once, can be withdrawn, and every failure looks the same', async ({
  page,
  diary,
  browser,
  server,
}) => {
  // The administrator, on Settings > People.
  await openApp(page, '/settings/people');
  await expect(page.getByRole('heading', { level: 1, name: 'People' })).toBeVisible();
  await page.getByRole('button', { name: 'Invite someone' }).click();
  const dialog = page.getByRole('dialog', { name: 'Invite someone' });

  // An invitation for an administrator asks for the passphrase again; a wrong one is refused calmly.
  await dialog.getByRole('radio', { name: 'Administrator' }).check();
  const create = dialog.getByRole('button', { name: 'Create the link' });
  await expect(create).toBeDisabled();
  await dialog.getByLabel('Your passphrase').fill(WRONG);
  await create.click();
  await expect(dialog.getByText('That is not the current passphrase.')).toBeVisible();
  await dialog.getByLabel('Your passphrase').fill(PASSPHRASE);
  await create.click();
  const adminLink = await dialog.getByLabel('Invitation link').inputValue();
  expect(adminLink).toMatch(new RegExp(`^${server.url}/#invite=[A-Za-z0-9_-]{40,}$`));
  await expect(dialog.getByText(/This link is shown only now/)).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();

  // An invitation for a member needs no passphrase.
  await page.getByRole('button', { name: 'Invite someone' }).click();
  await expect(dialog.getByRole('radio', { name: 'Member' })).toBeChecked();
  await expect(dialog.getByLabel('Your passphrase')).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Create the link' }).click();
  const link = await dialog.getByLabel('Invitation link').inputValue();
  await dialog.getByRole('button', { name: 'Done' }).click();

  // Both are in the list of open invitations, each with its own Withdraw; the server calls them open.
  const open = page.getByRole('list').filter({ hasText: 'expires' }).getByRole('listitem');
  await expect(open).toHaveCount(2);
  await expect(open.filter({ hasText: 'Administrator' })).toHaveCount(1);
  await expect(open.filter({ hasText: 'Member' })).toHaveCount(1);
  const listed = await diary.get<{ items: { status: string }[] }>('/api/people/invites');
  expect(listed.items.map((i) => i.status)).toEqual(['open', 'open']);

  // The administrator's invitation is withdrawn, from the list.
  await page.getByRole('button', { name: /Withdraw the invitation for a Administrator/ }).click();
  await expect(open).toHaveCount(1);
  expect(
    (await diary.get<{ items: { status: string }[] }>('/api/people/invites')).items.map(
      (i) => i.status,
    ),
  ).toContain('revoked');

  // The member opens the link in a browser of their own: the accept screen, with the token gone from the address and the history.
  const bea = await newProfile(browser, server);
  await bea.page.goto(link);
  await expect(
    bea.page.getByRole('heading', { level: 1, name: 'You are invited to Seshatlas' }),
  ).toBeVisible();
  expect(bea.page.url()).toBe(`${server.url}/`);
  expect(await bea.page.evaluate(() => location.hash)).toBe('');
  const cdp = await bea.context.newCDPSession(bea.page);
  const history = await cdp.send('Page.getNavigationHistory');
  expect(history.entries.map((e) => e.url).filter((u) => u.includes('invite='))).toEqual([]);
  await bea.page.getByLabel('Username').fill(BEA.username);
  await bea.page.getByLabel('Your name').fill(BEA.name);
  await bea.page.getByLabel('Passphrase', { exact: true }).fill(BEA.passphrase);
  await bea.page.getByLabel('Type it again').fill(BEA.passphrase);
  await bea.page.getByRole('button', { name: 'Join' }).click();
  // Signed in, with a diary of their own: nothing in it.
  await expect(bea.page.getByRole('navigation').first()).toBeVisible();
  await bea.diary.session();
  expect(await bea.diary.get('/api/session')).toMatchObject({
    state: 'logged_in',
    user: { name: BEA.name, username: BEA.username, role: 'member' },
  });
  expect((await bea.diary.get<{ items: unknown[] }>('/api/readings')).items).toEqual([]);

  // The same link in a third browser, a withdrawn one and a made-up one: each answers the same, in words and on the wire.
  const failures: { text: string; status: number; body: string }[] = [];
  for (const token of [
    link.split('#invite=')[1],
    adminLink.split('#invite=')[1],
    'made-up-token-that-no-invitation-ever-had-0123456789',
  ]) {
    const other = await newProfile(browser, server);
    await other.page.goto(`/#invite=${token}`);
    await other.page.getByLabel('Username').fill('zed');
    await other.page.getByLabel('Your name').fill('Zed');
    await other.page.getByLabel('Passphrase', { exact: true }).fill('quartz meadow ember lantern');
    await other.page.getByLabel('Type it again').fill('quartz meadow ember lantern');
    const answer = other.page.waitForResponse(
      (r) => new URL(r.url()).pathname === '/api/invites/accept',
    );
    await other.page.getByRole('button', { name: 'Join' }).click();
    const res = await answer;
    await expect(
      other.page.getByRole('heading', { level: 1, name: 'This link is not valid' }),
    ).toBeVisible();
    failures.push({
      text: await mainText(other.page),
      status: res.status(),
      body: await res.text(),
    });
    await other.context.close();
  }
  expect(failures[0]?.status).toBe(404);
  expect(failures[0]?.body).toContain('INVITE_INVALID');
  for (const f of failures.slice(1)) expect(f).toEqual(failures[0]);

  // Nobody new exists, and the used link shows as used.
  expect((await people(diary)).items.map((p) => p.username)).toEqual([ADA_USERNAME, BEA.username]);
  expect(
    (await diary.get<{ items: { status: string }[] }>('/api/people/invites')).items
      .map((i) => i.status)
      .sort(),
  ).toEqual(['revoked', 'used']);
});

// ---- (b) privacy: the administrator cannot read a member's diary, the member cannot use the administrator's screens --------------------

test('an administrator sees who has an account and nothing of what they write, and a member sees no administrator screens', async ({
  page,
  diary,
  browser,
  server,
}) => {
  const bea = await joined(browser, server, diary, BEA);
  const { reading } = await bea.diary.createReading(readingBody({ question: CANARY }));
  await diary.createReading(readingBody({ question: 'Ada: a question of her own' }));

  // The People list: metadata only, on the page and on the wire.
  await openApp(page, '/settings/people');
  const card = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: BEA.name }) });
  await expect(card).toContainText(BEA.username);
  await expect(card).toContainText('Member');
  await expect(card).toContainText('Active');
  await expect(card).toContainText('Attachments');
  const body = (await mainText(page)).toLowerCase();
  expect(body).not.toContain('lighthouse');
  expect(body).not.toMatch(/\b\d+ (readings?|entries|people|tags)\b/);
  const list = await people(diary);
  expect(JSON.stringify(list)).not.toContain('lighthouse');
  for (const p of list.items)
    expect(Object.keys(p).sort()).toEqual(
      [
        'attachment_bytes',
        'created_at',
        'display_name',
        'id',
        'last_login_ms',
        'quota_bytes',
        'role',
        'sessions',
        'status',
        'username',
        'you',
      ].sort(),
    );

  // The administrator's own pages hold nothing of it: not the timeline, not search, not the statistics.
  await page.goto('/timeline');
  await expect(page.getByText('Ada: a question of her own').first()).toBeVisible();
  expect(await mainText(page)).not.toContain('lighthouse');
  await page.goto('/search?q=lighthouse');
  await expect(page.getByRole('searchbox').or(page.getByRole('textbox')).first()).toHaveValue(
    'lighthouse',
  );
  await expect(page.getByRole('link', { name: /keeper/ })).toHaveCount(0);
  expect(await mainText(page)).not.toContain('keeper');
  const hits = await diary.get<{ readings: { items: unknown[] } }>('/api/search?q=lighthouse');
  expect(hits.readings.items).toEqual([]);
  await page.goto('/stats');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(await mainText(page)).not.toContain('lighthouse');

  // The member's reading by its address is the same "not found" as an address nothing has, on the page and on the wire.
  await page.goto(`/readings/${reading.id}`);
  await expect(page.getByText(NOT_FOUND).first()).toBeVisible();
  const foreign = await mainText(page);
  await page.goto(`/readings/${UNKNOWN_ID}`);
  await expect(page.getByText(NOT_FOUND).first()).toBeVisible();
  expect(await mainText(page)).toBe(foreign);
  expect(foreign).not.toContain('lighthouse');
  const seen = await diary.raw('GET', `/api/readings/${reading.id}`);
  const none = await diary.raw('GET', `/api/readings/${UNKNOWN_ID}`);
  expect(seen.status()).toBe(404);
  expect(none.status()).toBe(404);
  expect(((await seen.json()) as { code: string }).code).toBe(
    ((await none.json()) as { code: string }).code,
  );

  // The member: no People, no administrator controls, and the server says why.
  await openApp(bea.page, '/settings/people');
  await expect(bea.page.getByText('Only an administrator can do this')).toBeVisible();
  await expect(bea.page.getByRole('button', { name: 'Invite someone' })).toHaveCount(0);
  const refused = await bea.diary.raw('GET', '/api/people');
  expect(refused.status()).toBe(403);
  expect(((await refused.json()) as { code: string }).code).toBe('ADMIN_ONLY');
  await bea.page.goto('/settings');
  await expect(bea.page.getByRole('heading', { name: 'Passphrase' }).first()).toBeVisible();
  for (const heading of ['Backups', 'Plain-file mirror', 'People'])
    await expect(bea.page.getByRole('heading', { name: heading, exact: true })).toHaveCount(0);
  await expect(bea.page.getByRole('link', { name: 'Open People' })).toHaveCount(0);
  await bea.page.goto('/settings/packs');
  await expect(bea.page.getByRole('heading', { name: 'Installed packs' })).toBeVisible();
  await expect(bea.page.getByLabel('Pack file (.zip)')).toHaveCount(0);
  // and the member still reads their own
  await bea.page.goto(`/readings/${reading.id}`);
  await expect(bea.page.getByRole('heading', { level: 1, name: CANARY })).toBeVisible();
});

// ---- (c) login with two accounts, on one browser profile -----------------------------------------------------------------------------

test('with two accounts the login asks for a username, fails the same way for both mistakes, and a switch leaves nothing behind', async ({
  page,
  diary,
  browser,
  server,
}) => {
  await joined(browser, server, diary, BEA);
  const { reading } = await diary.createReading(readingBody({ question: 'Ada: what is next?' }));
  const draft = 'Ada private draft: is the garden ready?';
  await openApp(page, '/readings/new');
  await page.getByRole('textbox', { name: 'The question you asked' }).fill(draft);
  await expect
    .poll(async () => (await page.evaluate(() => Object.values(localStorage))).join('\n'))
    .toContain(draft);

  // Ada signs out; the login now asks who is coming.
  await page.getByRole('button', { name: 'Log out' }).click();
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  const username = page.getByLabel('Username');
  const passphrase = page.getByLabel('Passphrase', { exact: true });
  await expect(username).toBeVisible();

  // A name nobody has, and a wrong passphrase for a name somebody has: one message, one status, one body.
  const tried: { text: string; status: number; body: unknown }[] = [];
  for (const [who, secret] of [
    ['nobody-here', PASSPHRASE],
    [BEA.username, WRONG],
  ] as const) {
    await username.fill(who);
    await passphrase.fill(secret);
    const answer = page.waitForResponse((r) => new URL(r.url()).pathname === '/api/login');
    await page.getByRole('button', { name: 'Open diary' }).click();
    const res = await answer;
    await expect(page.getByText('That username or passphrase did not work.')).toBeVisible();
    tried.push({
      text: (await mainText(page)).replace(/\s+/g, ' '),
      status: res.status(),
      body: await res.json(),
    });
  }
  expect(tried[0]?.status).toBe(401);
  expect(tried[1]).toEqual(tried[0]);

  // Bea signs in on the same profile and finds a diary with none of Ada's in it, not even the draft she left in the browser.
  await username.fill(BEA.username);
  await passphrase.fill(BEA.passphrase);
  await page.getByRole('button', { name: 'Open diary' }).click();
  await expect(page.getByRole('navigation').first()).toBeVisible();
  await expect(page.getByText(BEA.name).first()).toBeVisible();
  await page.goto('/readings/new');
  await expect(page.getByRole('textbox', { name: 'The question you asked' })).toHaveValue('');
  await expect(page.getByText('Your unsaved entry is back.')).toHaveCount(0);
  expect((await page.evaluate(() => Object.values(localStorage))).join('\n')).not.toContain(draft);
  await page.goto('/timeline');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

  // Bea signs out and Ada signs in again: her own diary, with her own reading.
  await page.getByRole('button', { name: 'Log out' }).click();
  await username.fill(ADA_USERNAME);
  await passphrase.fill(PASSPHRASE);
  await page.getByRole('button', { name: 'Open diary' }).click();
  await expect(page.getByText(NAME).first()).toBeVisible();
  await page.goto(`/readings/${reading.id}`);
  await expect(page.getByRole('heading', { level: 1, name: 'Ada: what is next?' })).toBeVisible();
});

// ---- (d) an administrator's reset link --------------------------------------------------------------------------------------------------

test('a reset link signs the member out, sets a new passphrase, and the member is told once', async ({
  page,
  diary,
  browser,
  server,
}) => {
  const bea = await joined(browser, server, diary, BEA);
  const { reading } = await bea.diary.createReading(readingBody({ question: CANARY }));
  await openApp(bea.page, '/');
  await expect(bea.page.getByText(BEA.name).first()).toBeVisible();

  // The administrator makes the link; making it changes nothing for Bea yet.
  await openApp(page, '/settings/people');
  await page.getByRole('button', { name: `Reset link: ${BEA.name}` }).click();
  await expect(
    page.getByRole('dialog', { name: `Make a reset link for ${BEA.name}?` }),
  ).toContainText('that includes you');
  const dialog = page.getByRole('dialog'); // its title changes once the link is made
  // A link takes over an account: it asks for the administrator's passphrase, and a wrong one is refused calmly.
  const create = dialog.getByRole('button', { name: 'Create the link' });
  await expect(create).toBeDisabled();
  await dialog.getByLabel('Your passphrase').fill(WRONG);
  await create.click();
  await expect(dialog.getByText('That is not the current passphrase.')).toBeVisible();
  await dialog.getByLabel('Your passphrase').fill(PASSPHRASE);
  await create.click();
  const link = await dialog.getByLabel('Reset link').inputValue();
  expect(link).toMatch(new RegExp(`^${server.url}/#reset=[A-Za-z0-9_-]{40,}$`));
  await dialog.getByRole('button', { name: 'Done' }).click();
  expect((await bea.diary.get<{ state: string }>('/api/session')).state).toBe('logged_in');

  // The link in a browser of its own: a new passphrase, and the member is in.
  const fresh = await newProfile(browser, server);
  await fresh.page.goto(link);
  await expect(
    fresh.page.getByRole('heading', { level: 1, name: 'Set a new passphrase' }),
  ).toBeVisible();
  expect(fresh.page.url()).toBe(`${server.url}/`);
  const renewed = 'cedar plateau violin morning';
  await fresh.page.getByLabel('Passphrase', { exact: true }).fill(renewed);
  await fresh.page.getByLabel('Type it again').fill(renewed);
  await fresh.page.getByRole('button', { name: 'Save the passphrase' }).click();
  await expect(fresh.page.getByRole('navigation').first()).toBeVisible();

  // Bea's open session ended the moment the link was used, on the page and on the wire; the old passphrase is no use.
  expect((await bea.diary.get<{ state: string }>('/api/session')).state).toBe('logged_out');
  await bea.page.reload();
  await expect(bea.page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  const old = await newProfile(browser, server);
  expect((await signIn(old.diary, BEA)).status()).toBe(401);

  // The notice: said in the first session, still there after a reload and on a second device, gone everywhere once dismissed.
  const notice = fresh.page.getByRole('complementary').filter({
    has: fresh.page.getByRole('heading', { name: 'An administrator reset your passphrase' }),
  });
  await expect(notice).toContainText('was signed out');
  await fresh.page.reload();
  await expect(notice).toBeVisible();
  const other = await newProfile(browser, server);
  expect((await signIn(other.diary, { ...BEA, passphrase: renewed })).status()).toBe(200);
  await openApp(other.page, '/');
  await expect(
    other.page.getByRole('heading', { name: 'An administrator reset your passphrase' }),
  ).toBeVisible();
  await notice.getByRole('button', { name: 'Dismiss' }).click();
  await expect(notice).toHaveCount(0);
  await fresh.page.reload();
  await expect(fresh.page.getByRole('navigation').first()).toBeAttached();
  await expect(notice).toHaveCount(0);
  await other.page.reload();
  await expect(other.page.getByRole('navigation').first()).toBeAttached();
  await expect(
    other.page.getByRole('heading', { name: 'An administrator reset your passphrase' }),
  ).toHaveCount(0);

  // Bea's own audit says so, and the diary is as she left it.
  await fresh.page.goto('/settings/audit');
  await expect(
    fresh.page.getByText(
      'An administrator reset your passphrase with a link. Every session and connected app was signed out.',
    ),
  ).toBeVisible();
  await fresh.page.goto(`/readings/${reading.id}`);
  await expect(fresh.page.getByRole('heading', { level: 1, name: CANARY })).toBeVisible();
});

// ---- (e) disabling and removing an account; the last administrator ---------------------------------------------------------------------

test('disabling signs a member out for good until enabled, removing erases them, and the last administrator stays', async ({
  page,
  diary,
  browser,
  server,
}) => {
  const bea = await joined(browser, server, diary, BEA);
  const { reading } = await bea.diary.createReading(readingBody({ question: CANARY }));
  await diary.createReading(readingBody({ question: 'Ada: what is next?' }));
  await openApp(bea.page, '/timeline');
  await expect(bea.page.getByText(CANARY).first()).toBeVisible();

  // The administrator disables Bea: the dialog says what happens, and Bea's next request is a sign-out.
  await openApp(page, '/settings/people');
  const card = page
    .getByRole('listitem')
    .filter({ has: page.getByRole('heading', { name: BEA.name }) });
  await page.getByRole('button', { name: `Disable: ${BEA.name}` }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toContainText('Their journal and files stay exactly as they are');
  await dialog.getByRole('button', { name: 'Disable the account' }).click();
  await expect(card).toContainText('Disabled');
  expect((await bea.diary.get<{ state: string }>('/api/session')).state).toBe('logged_out');
  await bea.page.reload();
  await expect(bea.page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  // ... and cannot come back: the failure is the one every failure gives.
  const refused = await signIn((await newProfile(browser, server)).diary, BEA);
  const stranger = await signIn((await newProfile(browser, server)).diary, {
    username: 'nobody-here',
    passphrase: BEA.passphrase,
  });
  expect(refused.status()).toBe(401);
  expect([stranger.status(), await stranger.json()]).toEqual([401, await refused.json()]);

  // Enabled again, Bea signs in to the same diary.
  await page.getByRole('button', { name: `Enable: ${BEA.name}` }).click();
  await expect(dialog).toContainText('can sign in again with their own passphrase');
  await dialog.getByRole('button', { name: 'Enable the account' }).click();
  await expect(card).toContainText('Active');
  const back = await newProfile(browser, server);
  expect((await signIn(back.diary, BEA)).status()).toBe(200);
  expect((await back.diary.get<{ items: { id: string }[] }>('/api/readings')).items).toHaveLength(
    1,
  );

  // Disabled again, then removed: the username typed, the passphrase again.
  await page.getByRole('button', { name: `Disable: ${BEA.name}` }).click();
  await dialog.getByRole('button', { name: 'Disable the account' }).click();
  await expect(card).toContainText('Disabled');
  await page.getByRole('button', { name: `Remove: ${BEA.name}` }).click();
  await expect(dialog).toContainText('This deletes the account and everything in it');
  const remove = dialog.getByRole('button', { name: 'Remove for good' });
  await expect(remove).toBeDisabled();
  await dialog.getByLabel(`Type the username ${BEA.username} to confirm`).fill(BEA.username);
  await dialog.getByLabel('Your passphrase').fill(PASSPHRASE);
  await remove.click();
  await expect(card).toHaveCount(0);
  expect((await people(diary)).items.map((p) => p.username)).toEqual([ADA_USERNAME]);

  // Nothing of Bea is left: her cookies, her sign-in, her diary; the administrator's own is as it was.
  expect((await back.diary.get<{ state: string }>('/api/session')).state).toBe('logged_out');
  expect((await signIn((await newProfile(browser, server)).diary, BEA)).status()).toBe(401);
  const mine = await diary.get<{ items: { question: string }[] }>('/api/readings');
  expect(mine.items.map((r) => r.question)).toEqual(['Ada: what is next?']);
  expect((await diary.raw('GET', `/api/readings/${reading.id}`)).status()).toBe(404);

  // The last administrator cannot be demoted, disabled or removed, and the screen says why.
  const me = await idOf(diary, ADA_USERNAME);
  const demote = await diary.raw('PATCH', `/api/people/${me}`, {
    role: 'member',
    passphrase: PASSPHRASE,
  });
  const disable = await diary.raw('PATCH', `/api/people/${me}`, { status: 'disabled' });
  for (const res of [demote, disable]) {
    expect(res.status()).toBe(409);
    expect(((await res.json()) as { code: string }).code).toBe('LAST_ADMIN');
  }
  // Removing needs a disabled account, and the last administrator can never be disabled: the first guard is the one that answers.
  const removal = await diary.raw('DELETE', `/api/people/${me}`, {
    passphrase: PASSPHRASE,
    confirm: ADA_USERNAME,
  });
  expect(removal.status()).toBe(422);
  expect(((await removal.json()) as { code: string }).code).toBe('VALIDATION_FAILED');
  expect((await people(diary)).items).toMatchObject([
    { username: ADA_USERNAME, role: 'admin', status: 'active' },
  ]);
  await page.reload();
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
  await expect(
    page.getByRole('listitem').filter({ hasText: NAME }).getByRole('button'),
  ).toHaveCount(0);
  await page.goto('/settings');
  await page.getByRole('button', { name: 'Delete my account' }).click();
  const own = page.getByRole('dialog');
  await own.getByLabel(/Type your username/).fill(ADA_USERNAME);
  await own.getByLabel('Your passphrase').fill(PASSPHRASE);
  const answer = page.waitForResponse(
    (r) => r.request().method() === 'DELETE' && new URL(r.url()).pathname === '/api/me',
  );
  await own.getByRole('button', { name: 'Delete my account' }).click();
  expect((await answer).status()).toBe(409);
  await expect(own.getByText('There must always be one active administrator.')).toBeVisible();
  expect((await diary.get<{ state: string }>('/api/session')).state).toBe('logged_in');
});

// ---- (f) a member downloads their data and deletes their own account -------------------------------------------------------------------

const CAL_CANARY = 'Cal canary: the orchard gate';

test('a member downloads only their own data, deletes their account, and the other member is untouched', async ({
  diary,
  browser,
  server,
}) => {
  const bea = await joined(browser, server, diary, BEA);
  const cal = await joined(browser, server, diary, CAL);
  const { reading } = await bea.diary.createReading(readingBody({ question: CANARY }));
  const other = await cal.diary.createReading(readingBody({ question: CAL_CANARY }));
  await diary.createReading(readingBody({ question: 'Ada: what is next?' }));
  // The same photo in two diaries is one file on disk: Bea's deletion must leave Cal's copy readable.
  const photo = {
    name: 'spread.jpg',
    mimeType: 'image/jpeg',
    buffer: readFileSync(join(E2E_ASSETS, 'photo-with-gps.jpg')),
  };
  await bea.diary.upload(reading.id, photo);
  const calPhoto = await cal.diary.upload(other.reading.id, photo);

  // Settings > Account: "Download my data" is a zip of Bea's own diary and of nothing else.
  await openApp(bea.page, '/settings');
  await expect(bea.page.getByRole('heading', { name: 'Your account' })).toBeVisible();
  const [download] = await Promise.all([
    bea.page.waitForEvent('download'),
    bea.page.getByRole('link', { name: 'Download my data' }).click(),
  ]);
  const entries = unzipSync(new Uint8Array(await readFile((await download.path()) as string)));
  const names = Object.keys(entries);
  const text = names.map((n) => Buffer.from(entries[n] as Uint8Array).toString('utf8')).join('\n');
  expect(names.length).toBeGreaterThan(3);
  expect(text).toContain(CANARY);
  expect(text).not.toContain(CAL_CANARY);
  expect(text).not.toContain('Ada: what is next?');
  expect(text).toContain(reading.id);
  expect(text).not.toContain(other.reading.id);
  expect(names.filter((n) => n.startsWith('attachments/'))).toHaveLength(1);

  // The deletion dialog says what goes and what stays, and a wrong passphrase erases nothing.
  await bea.page.getByRole('button', { name: 'Delete my account' }).click();
  const dialog = bea.page.getByRole('dialog', { name: 'Delete your account?' });
  await expect(dialog).toContainText('Backups the server already made keep a copy');
  const confirm = dialog.getByRole('button', { name: 'Delete my account' });
  await expect(confirm).toBeDisabled();
  await dialog.getByLabel(/Type your username/).fill(BEA.username);
  await dialog.getByLabel('Your passphrase').fill(WRONG);
  await confirm.click();
  await expect(dialog.getByText('That is not the current passphrase.')).toBeVisible();
  expect((await bea.diary.get<{ state: string }>('/api/session')).state).toBe('logged_in');

  // The right one: Bea is signed out and gone.
  await dialog.getByLabel('Your passphrase').fill(BEA.passphrase);
  await confirm.click();
  await expect(bea.page.getByText('Your account was deleted from this server.')).toBeVisible();
  await expect(bea.page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  expect((await bea.diary.get<{ state: string }>('/api/session')).state).toBe('logged_out');
  expect((await signIn((await newProfile(browser, server)).diary, BEA)).status()).toBe(401);
  expect((await people(diary)).items.map((p) => p.username)).toEqual([ADA_USERNAME, CAL.username]);

  // Cal and Ada have what they had.
  expect((await cal.diary.get<{ state: string }>('/api/session')).state).toBe('logged_in');
  await openApp(cal.page, `/readings/${other.reading.id}`);
  await expect(cal.page.getByRole('heading', { level: 1, name: CAL_CANARY })).toBeVisible();
  expect((await cal.diary.raw('GET', `/api/attachments/${calPhoto.id}`)).status()).toBe(200);
  expect((await diary.get<{ items: unknown[] }>('/api/readings')).items).toHaveLength(1);
});

// ---- (g) a member connects an app; it is theirs alone ------------------------------------------------------------------------------------

test.describe('connected apps', () => {
  test.use({ oauth: true });

  test('an app a member connects is the member’s alone, nobody else can decide its request, and the personal switch stops it', async ({
    page,
    diary,
    browser,
    server,
  }) => {
    test.setTimeout(90_000);
    const origin = server.url;
    await diary.createReading(readingBody({ question: 'Ada: what is next?' }));
    const bea = await joined(browser, server, diary, BEA);
    await bea.diary.createReading(readingBody({ question: CANARY }));
    // The administrator switched MCP on for the server (the fixture); Bea switches it on for herself.
    await bea.diary.send('PUT', '/api/me/mcp', { enabled: true });
    // The connector's callback is not a real server: answer it, so the browser has somewhere to land.
    await bea.context.route('http://localhost:7777/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'text/html',
        body: '<!doctype html><title>cb</title>',
      }),
    );

    // Bea reads the consent screen, which says whose it is, and approves.
    const clientId = await register(origin, 'Bea Connector');
    const { verifier, challenge } = pkce();
    await bea.page.goto(authorizeUrl(origin, clientId, challenge, { scope: 'readings:read' }));
    await expect(bea.page).toHaveURL(/\/oauth\/consent\?request=/);
    await expect(bea.page.getByRole('heading', { level: 1, name: 'Connect an app' })).toBeVisible();
    await expect(bea.page.getByRole('group', { name: 'Account' })).toContainText(
      /Signed in as .*Bea Member.* \(.*bea.*\)/,
    );
    await bea.page.getByRole('button', { name: 'Approve' }).click();
    await bea.page.waitForURL(/^http:\/\/localhost:7777\/callback\?/);
    const code = new URL(bea.page.url()).searchParams.get('code') as string;
    const granted = await exchange(origin, clientId, code, verifier);
    expect(granted.status, await granted.clone().text()).toBe(200);
    const tokens = (await granted.json()) as Tokens;

    // The app sees Bea's diary and none of Ada's.
    const seen = await callTool(origin, tokens.access_token, 'search_readings', {});
    expect(seen.status).toBe(200);
    expect(seen.isError, seen.text).toBe(false);
    expect(seen.text).toContain(CANARY);
    expect(seen.text).not.toContain('Ada: what is next?');

    // It is on Bea's list of apps and not on the administrator's, in the app and on the wire.
    await bea.page.goto('/settings/apps');
    await expect(bea.page.getByText('Bea Connector').first()).toBeVisible();
    await openApp(page, '/settings/apps');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    expect(await mainText(page)).not.toContain('Bea Connector');
    const theirs = await diary.get<{ items: { id: string }[] }>('/api/connected-apps');
    expect(JSON.stringify(theirs)).not.toContain(clientId);
    expect(JSON.stringify(await bea.diary.get('/api/connected-apps'))).toContain(clientId);

    // A request Bea opened cannot be seen or decided by the administrator: the same "not found" as a request nobody made.
    const second = await register(origin, 'Second Connector');
    await bea.page.goto(authorizeUrl(origin, second, pkce().challenge, { scope: 'readings:read' }));
    await expect(bea.page.getByRole('button', { name: 'Approve' })).toBeVisible();
    const consent = new URL(bea.page.url());
    const requestId = consent.searchParams.get('request') as string;
    await page.goto(`/oauth/consent?request=${requestId}`);
    await expect(page.getByRole('heading', { name: 'This request has ended' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Approve' })).toHaveCount(0);
    const mine = await mainText(page);
    await page.goto('/oauth/consent?request=req_that_nobody_ever_opened_0123456789');
    await expect(page.getByRole('heading', { name: 'This request has ended' })).toBeVisible();
    expect(await mainText(page)).toBe(mine);
    const decide = (id: string) =>
      diary.raw('POST', `/api/oauth/requests/${id}/decision`, {
        decision: 'approve',
        scopes: ['readings:read'],
        redaction_profile: 'pseudonyms',
        can_see_clients: false,
      });
    const refused = await decide(requestId);
    const nobody = await decide('req_that_nobody_ever_opened_0123456789');
    expect(refused.status()).toBeGreaterThanOrEqual(400);
    expect([refused.status(), await refused.json()]).toEqual([
      nobody.status(),
      await nobody.json(),
    ]);
    // Bea's request is still hers to decide.
    await expect(bea.page.getByRole('button', { name: 'Approve' })).toBeVisible();

    // Bea's own switch off stops the app while the server's stays on; on again, it works.
    expect(
      (await diary.get<{ instance_enabled?: boolean }>('/api/mcp/status')).instance_enabled,
    ).toBe(true);
    await bea.diary.send('PUT', '/api/me/mcp', { enabled: false });
    expect((await callTool(origin, tokens.access_token, 'search_readings', {})).status).toBe(404);
    expect(
      (await diary.get<{ instance_enabled?: boolean }>('/api/mcp/status')).instance_enabled,
    ).toBe(true);
    await bea.diary.send('PUT', '/api/me/mcp', { enabled: true });
    expect((await callTool(origin, tokens.access_token, 'search_readings', {})).status).toBe(200);
  });
});
