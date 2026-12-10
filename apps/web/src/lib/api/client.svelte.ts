// The one way the app talks to the server: the typed client from @seshatlas/core plus the session
// (state and CSRF token). Every SessionInfo-returning call updates the session.
import {
  type AppError,
  type ArgsTuple,
  type CallArgs,
  createApiClient,
  isAppError,
  type JsonRouteKey,
  type RouteKey,
  type RouteResponse,
  type SessionInfo,
  type UrlArgs,
} from '@seshatlas/core';
import { tick } from 'svelte';
import { t } from '../i18n/index.svelte.js';
import { clearOfflineData, enterAccount } from '../offline.js';
import { toasts } from '../toast.svelte.js';

let info = $state.raw<SessionInfo | null>(null);
let failure = $state.raw<AppError | null>(null);
// The pending-queue badge. Kept apart from `info`: refreshing the count must not look like a new
// session to the screens (and effects) that watch the user.
let waiting = $state<number | null>(null);
// Same for the apps asking for more access (permission requests, M4.1).
let asking = $state<number | null>(null);

// Resolved at call time, so tests can stub the global fetch.
const raw = createApiClient({
  getCsrfToken: () => info?.csrf_token,
  fetch: (input, init) => globalThis.fetch(input, init),
});

export type SessionState = 'loading' | 'unreachable' | SessionInfo['state'];

export const session = {
  get info(): SessionInfo | null {
    return info;
  },
  get state(): SessionState {
    if (info) return info.state;
    return failure ? 'unreachable' : 'loading';
  },
  get failure(): AppError | null {
    return failure;
  },
  get user() {
    return info?.state === 'logged_in' ? info.user : null;
  },
  /** Interpretations that connected apps proposed and that wait for the person (M4). */
  get pendingCount(): number {
    if (waiting !== null) return waiting;
    return info?.state === 'logged_in' ? (info.pending_count ?? 0) : 0;
  },
  /** Approved apps that were refused for lack of a permission and wait for the person (M4.1). */
  get requestCount(): number {
    if (asking !== null) return asking;
    return info?.state === 'logged_in' ? (info.permission_request_count ?? 0) : 0;
  },
  set(next: SessionInfo) {
    info = next;
    failure = null;
    waiting = null;
    asking = null;
  },
  /**
   * `set` for a session that came from the server: when another account signed in here last, its leftovers (drafts, recent
   * cards, the worker's caches) are gone before the screens see this one (MU.3, ADR-0116 decision 13).
   */
  async adopt(next: SessionInfo): Promise<void> {
    if (next.state === 'logged_in') await enterAccount(next.user.id);
    session.set(next);
  },
  /** Back to "not known yet" (tests; a fresh boot). */
  reset() {
    info = null;
    failure = null;
    waiting = null;
    asking = null;
  },
  /**
   * The two badges: after accepting, rejecting or answering a permission request, on each page and when the
   * tab is shown again. A failure keeps the old number.
   */
  async refreshPending(): Promise<void> {
    if (info?.state !== 'logged_in') return;
    await Promise.all([
      raw.call('GET /api/pending/count').then(
        (r) => {
          waiting = r.count;
        },
        () => {
          /* the badge is a hint; the queue itself says the truth */
        },
      ),
      raw.call('GET /api/permission-requests/count').then(
        (r) => {
          asking = r.count;
        },
        () => {},
      ),
    ]);
  },
  async refresh(): Promise<void> {
    try {
      await session.adopt(await raw.call('GET /api/session'));
    } catch (e) {
      if (!isAppError(e)) throw e;
      failure = e;
    }
  },
};

/**
 * `call` with session upkeep: a stale CSRF token (the session rotated) is refreshed and the request
 * retried once (the server rejected it before doing anything); an ended session sends the app back
 * to the login screen.
 */
export async function call<K extends JsonRouteKey>(
  key: K,
  ...args: ArgsTuple<CallArgs<K>>
): Promise<RouteResponse<K>> {
  try {
    return await raw.call(key, ...args);
  } catch (e) {
    if (isAppError(e) && e.code === 'CSRF_FAILED') {
      await session.refresh();
      return raw.call(key, ...args);
    }
    if (isAppError(e) && e.code === 'UNAUTHENTICATED') void session.refresh();
    throw e;
  }
}

/** URL for images, downloads and feeds (binary/text routes). */
export function apiUrl<K extends RouteKey>(key: K, ...args: ArgsTuple<UrlArgs<K>>): string {
  return raw.url(key, ...args);
}

/** `username` only when the login screen asked for one (`username_required`); a one-person diary sends the passphrase alone. */
export async function logIn(passphrase: string, username?: string): Promise<void> {
  await session.adopt(
    await call('POST /api/login', {
      body: username ? { username, passphrase } : { passphrase },
    }),
  );
}

/**
 * The UI only hides what the server refuses (`ADMIN_ONLY`). A session without a role (an older server, a one-person fixture)
 * counts as an administrator, so nothing disappears from a one-person diary.
 */
export function isAdmin(): boolean {
  return info?.state === 'logged_in' && info.user.role !== 'member';
}

/**
 * Where the diary is stored (M11): the purge dialogs say what a delete leaves behind on PostgreSQL. A server that says nothing
 * (an older one, a logged-out screen) is SQLite, whose dialogs read as they always did.
 */
export function storageEngine(): 'sqlite' | 'postgres' {
  return info?.state === 'logged_in' ? (info.storage ?? 'sqlite') : 'sqlite';
}

/** The login name of the person, when the server sent one. */
export function usernameOf(): string | undefined {
  return info?.state === 'logged_in' ? info.user.username : undefined;
}

/** Explicit logout also forgets this device's offline copies and unsaved drafts (shared devices). */
export async function logOut(): Promise<void> {
  try {
    session.set(await call('POST /api/logout'));
  } finally {
    // The screens unmount first (an open wizard writes its pending draft), then the drafts go.
    await tick();
    await clearOfflineData({ drafts: true });
    if (info?.state === 'logged_in') await session.refresh();
  }
}

/** For buttons: a logout that fails (offline) says so instead of failing silently (E2E-014). */
export async function logOutWithNotice(): Promise<void> {
  try {
    await logOut();
  } catch {
    toasts.show(t('nav.logoutFailed'), { tone: 'error', timeout: 10_000 });
  }
}
