// The person on screen in the learners' section (plan 8): browser MEMORY only. `load(id)` reads the stored birth through the EXISTING
// entity endpoint (`GET /api/entities/:id`) with `cache: 'no-store'`, so the service worker keeps no copy of it (it leaves a no-store
// request alone). Nothing is written to localStorage, sessionStorage, IndexedDB or Cache Storage, nothing goes into the URL, and there
// is no entity write: this file makes one kind of request, a GET. The section's layout calls `clear()` when it is left, and a page that
// is hidden for good (`pagehide`) forgets the person too, so a restored page never shows a stale one.
import { createApiClient, isAppError } from '@seshatlas/core';
import { session } from '../../api/client.svelte.js';
import { t } from '../../i18n/index.svelte.js';
import { type FromEntity, fromEntity, type LoadedBirth, type LoadProblem } from './person.js';

/** The same typed client as the rest of the app, with every request marked `no-store`. */
const client = createApiClient({
  getCsrfToken: () => session.info?.csrf_token,
  fetch: (input, init) => globalThis.fetch(input, { ...init, cache: 'no-store' }),
});

export type LoadFailure = LoadProblem | 'offline' | 'failed';

class LearnPerson {
  /** The loaded person's name, or undefined while the sandbox person is shown. */
  name = $state<string | undefined>();
  birth = $state.raw<LoadedBirth | undefined>();
  /** "Hide the name": the name is replaced in the banner and in the page title. */
  hideName = $state(false);
  loading = $state(false);
  failure = $state<LoadFailure | undefined>();
  /** Bumps when the person changes (a load or a clear): the labs are built again from it. Not bumped by the hide switch. */
  generation = $state(0);
  #ctl: AbortController | undefined;

  get loaded(): boolean {
    return this.birth !== undefined;
  }

  /** What the banner and the page title call the person. */
  get shownName(): string {
    return this.hideName || this.name === undefined ? t('learn.shell.person.hidden') : this.name;
  }

  /** `base`, and the person's shown name after it while a person is loaded. */
  titled(base: string): string {
    return this.loaded ? `${base} · ${this.shownName}` : base;
  }

  async load(id: string): Promise<boolean> {
    this.#ctl?.abort();
    const ctl = new AbortController();
    this.#ctl = ctl;
    this.loading = true;
    this.failure = undefined;
    try {
      const detail = await client.call('GET /api/entities/:id', {
        params: { id },
        query: { limit: 1 },
        signal: ctl.signal,
      });
      if (ctl.signal.aborted) return false;
      const read: FromEntity = fromEntity(detail.entity);
      if (!read.ok) {
        this.failure = read.reason;
        return false;
      }
      this.name = read.name;
      this.birth = read.birth;
      this.generation++;
      return true;
    } catch (e) {
      if (!ctl.signal.aborted)
        this.failure = isAppError(e) && e.code === 'NETWORK_ERROR' ? 'offline' : 'failed';
      return false;
    } finally {
      if (this.#ctl === ctl) {
        this.loading = false;
        this.#ctl = undefined;
      }
    }
  }

  /** Back to the sandbox person: everything of the loaded person is dropped. */
  clear(): void {
    this.#ctl?.abort();
    this.#ctl = undefined;
    const had = this.loaded;
    this.name = undefined;
    this.birth = undefined;
    this.hideName = false;
    this.loading = false;
    this.failure = undefined;
    if (had) this.generation++;
  }
}

export const learnPerson = new LearnPerson();
