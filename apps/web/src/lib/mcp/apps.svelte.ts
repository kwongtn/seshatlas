// Names of connected apps by id, for screens that only hold a client id: an interpretation's author, an
// export destination, an audit row. Loaded once on first use. `null` means the app no longer exists.
import { call } from '../api/client.svelte.js';

let names = $state.raw(new Map<string, string>());
let loaded = $state(false);
let inflight: Promise<void> | null = null;

export const appNames = {
  get loaded(): boolean {
    return loaded;
  },
  /** Every known app as [id, name], in the order the server sent them. */
  get all(): [string, string][] {
    return [...names];
  },
  /** `undefined` until the list arrives, `null` for an app that was deleted. */
  get(id: string): string | null | undefined {
    return loaded ? (names.get(id) ?? null) : undefined;
  },
  load(force = false): Promise<void> {
    if (loaded && !force) return Promise.resolve();
    inflight ??= call('GET /api/connected-apps')
      .then((apps) => {
        names = new Map(apps.map((a) => [a.id, a.name]));
        loaded = true;
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
  },
  /** Logout or an ended session: nothing about apps stays in memory. */
  clear() {
    names = new Map();
    loaded = false;
  },
};
