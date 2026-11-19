// Multi-user (MU) helpers for the e2e suite: a second account without the invitation flow (MU.2 owns that screen).
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import type { Browser, BrowserContext, Page } from '@playwright/test';
import { Diary, PASSPHRASE, TZ } from '../fixtures.js';
import { REPO } from './paths.js';
import type { Server } from './server.js';

export interface Account {
  id: string;
  name: string;
  username: string;
  passphrase: string;
}

/** Inserts an account into the server's database (`dataDir` of `startServer`); it can then log in with its username. */
export function addAccount(
  dataDir: string,
  a: Account & { role?: 'admin' | 'member' },
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        join(REPO, 'e2e/harness/mu-add-user.mjs'),
        REPO,
        dataDir,
        a.name,
        a.username,
        a.role ?? 'member',
        a.id,
      ],
      {
        env: {
          PATH: process.env.PATH ?? '',
          HOME: process.env.HOME ?? '',
          MU_PASSPHRASE: a.passphrase,
        },
        stdio: ['ignore', 'pipe', 'pipe'],
      },
    );
    let out = '';
    child.stdout?.on('data', (c: Buffer) => {
      out += c.toString('utf8');
    });
    child.stderr?.on('data', (c: Buffer) => {
      out += c.toString('utf8');
    });
    child.once('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`mu-add-user exited ${code}:\n${out}`)),
    );
  });
}

// ---- MU.6a: the invitation flow, for two or more people on one server -------------------------------------------------------------

/** `serverEnv` for a test that needs room for more than one account (the default is one). */
export const FIVE = { SESHATLAS_MAX_USERS: '5' };

/** The people of the journeys. The administrator is the fixture's own (`NAME`, `PASSPHRASE`, username `ada-tester`). */
export const BEA = {
  username: 'bea',
  name: 'Bea Member',
  passphrase: 'maple harbour lantern quiet',
};
export const CAL = {
  username: 'cal',
  name: 'Cal Member',
  passphrase: 'orchid ferry window autumn',
};
export const ADA_USERNAME = 'ada-tester';
export type Who = { username: string; name: string; passphrase: string };

export interface Profile {
  context: BrowserContext;
  page: Page;
  /** The person's API through this profile's cookies. */
  diary: Diary;
}

/** A browser profile of its own (no cookie, storage or service worker shared with another), aimed at `server`. */
export async function newProfile(
  browser: Browser,
  server: Server,
  over: {
    locale?: string;
    viewport?: { width: number; height: number };
    colorScheme?: 'light' | 'dark';
  } = {},
): Promise<Profile> {
  const context = await browser.newContext({
    baseURL: server.url,
    locale: over.locale ?? 'en-GB',
    timezoneId: TZ,
    viewport: over.viewport ?? { width: 1280, height: 900 },
    ...(over.colorScheme ? { colorScheme: over.colorScheme } : {}),
  });
  return { context, page: await context.newPage(), diary: new Diary(context.request, server.url) };
}

export interface Invitation {
  id: string;
  token: string;
  link: string;
  expires_at: string;
}

/** An invitation through the administrator's API; an administrator's own needs the passphrase again. */
export function invite(admin: Diary, role: 'member' | 'admin' = 'member', passphrase?: string) {
  return admin.send<Invitation>('POST', '/api/people/invites', {
    role,
    ...(passphrase ? { passphrase } : {}),
  });
}

/** Opens `link` through the API: the account exists and this profile is signed in as it. */
export async function accept(
  profile: Pick<Profile, 'diary'>,
  link: string,
  who: Who,
  uiLocale: 'en' | 'zh-CN' = 'en',
) {
  const { diary } = profile;
  await diary.session();
  const s = await diary.send<{ csrf_token: string }>('POST', '/api/invites/accept', {
    token: link.split('#invite=')[1],
    username: who.username,
    display_name: who.name,
    passphrase: who.passphrase,
    tz: TZ,
    ui_locale: uiLocale,
  });
  diary.csrf = s.csrf_token;
}

/** A new profile with a new member, made with an invitation of `admin`. */
export async function joined(
  browser: Browser,
  server: Server,
  admin: Diary,
  who: Who,
  over: {
    role?: 'member' | 'admin';
    passphrase?: string;
    locale?: 'en' | 'zh-CN';
    viewport?: { width: number; height: number };
    colorScheme?: 'light' | 'dark';
  } = {},
): Promise<Profile> {
  const profile = await newProfile(browser, server, {
    locale: over.locale === 'zh-CN' ? 'zh-CN' : 'en-GB',
    ...(over.viewport ? { viewport: over.viewport } : {}),
    ...(over.colorScheme ? { colorScheme: over.colorScheme } : {}),
  });
  await accept(profile, (await invite(admin, over.role, over.passphrase)).link, who, over.locale);
  return profile;
}

/** A reset link for an account, through the administrator's API; it asks for the administrator's own passphrase (MU6-1). */
export async function resetLink(admin: Diary, personId: string, passphrase = PASSPHRASE) {
  return admin.send<{ token: string; link: string; expires_at: string }>(
    'POST',
    `/api/people/${personId}/reset-link`,
    { passphrase },
  );
}

/** Uses a reset link through the API: the new passphrase is set and this profile is signed in as the account. */
export async function acceptReset(
  profile: Pick<Profile, 'diary'>,
  link: string,
  passphrase: string,
) {
  const { diary } = profile;
  await diary.session();
  const s = await diary.send<{ csrf_token: string }>('POST', '/api/reset/accept', {
    token: link.split('#reset=')[1],
    passphrase,
  });
  diary.csrf = s.csrf_token;
}

/** `POST /api/login` with a username, on this profile. Returns the response (a failure is a 401). */
export async function signIn(diary: Diary, who: { username: string; passphrase: string }) {
  await diary.session();
  const res = await diary.raw('POST', '/api/login', {
    username: who.username,
    passphrase: who.passphrase,
  });
  if (res.ok()) diary.csrf = ((await res.json()) as { csrf_token: string }).csrf_token;
  return res;
}

export interface PersonRow {
  id: string;
  username: string | null;
  display_name: string;
  role: 'admin' | 'member';
  status: 'active' | 'disabled';
  you: boolean;
}

/** The administrator's list of people, as the server answers it. */
export const people = (admin: Diary) =>
  admin.get<{ items: PersonRow[]; max_users: number; open_invites: number }>('/api/people');

/** The id of the account called `username`, from the administrator's list. */
export async function idOf(admin: Diary, username: string) {
  const row = (await people(admin)).items.find((p) => p.username === username);
  if (!row) throw new Error(`no account ${username}`);
  return row.id;
}
