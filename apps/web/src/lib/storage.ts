// localStorage for per-device conveniences (theme, drafts, recent cards). It can be missing, full or
// blocked (private windows), so every access is guarded and the app works without it.
//
// Personal keys (drafts, recent cards, the offline stamp, last chart, ...) live under `seshatlas:u:<user id>:` once a
// sign-in has bound the account (MU.3, ADR-0116 decision 13), so one browser can serve several people without a draft or a
// remembered choice of one showing for another. Until an account is bound (older server, tests) they keep their plain keys.
// The theme and the record of who signed in last are about the device, not the person.
const PREFIX = 'seshatlas:';
/** Raw keys of the chart choices, older than the prefix; `seshatlas.charts.x` is kept as `charts.x` in a namespace. */
const RAW = 'seshatlas.';
const DEVICE = new Set(['theme', 'last-user']);

let user: string | undefined;

/** The localStorage key of a personal value: `name` is `draft:new:reading`, or a raw chart key (`seshatlas.charts.last`). */
export function userKey(name: string): string {
  if (DEVICE.has(name)) return PREFIX + name;
  const raw = name.startsWith(RAW);
  if (!user) return raw ? name : PREFIX + name;
  return `${PREFIX}u:${user}:${raw ? name.slice(RAW.length) : name}`;
}

/** The account the personal keys belong to (`undefined` before sign-in). */
export const boundUser = (): string | undefined => user;

/** The account that signed in on this device last, whose data may still be here. */
export const lastUser = (): string | undefined => readJson<string>('last-user');

/**
 * Binds the personal keys to an account and records it as the device's last one. Keys from before MU.3 (no namespace) move
 * under the first account only when no other account was ever recorded here; otherwise `clearPersonal` has dropped them.
 */
export function bindUser(id: string): void {
  if (lastUser() === undefined) {
    user = id;
    try {
      for (const [key, name] of personal()) {
        if (key.startsWith(`${PREFIX}u:`)) continue;
        const value = localStorage.getItem(key);
        localStorage.removeItem(key);
        if (value !== null) localStorage.setItem(userKey(key.startsWith(RAW) ? key : name), value);
      }
    } catch {
      // storage unavailable
    }
  }
  user = id;
  writeJson('last-user', id);
}

/** Unbinds (tests, a fresh boot). */
export function unbindUser(): void {
  user = undefined;
}

/** Every personal localStorage key on the device, for any account, with its name (namespace removed). */
function personal(): [key: string, name: string][] {
  try {
    return Object.keys(localStorage).flatMap((key): [string, string][] => {
      const name = key.startsWith(PREFIX)
        ? key.slice(PREFIX.length).replace(/^u:[^:]*:/, '')
        : key.startsWith(RAW)
          ? key.slice(RAW.length)
          : undefined;
      return name === undefined || DEVICE.has(name) ? [] : [[key, name]];
    });
  } catch {
    return [];
  }
}

export function readJson<T>(key: string): T | undefined {
  try {
    const raw = localStorage.getItem(userKey(key));
    return raw === null ? undefined : (JSON.parse(raw) as T);
  } catch {
    return undefined;
  }
}

export function writeJson(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(userKey(key), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function removeKey(key: string): void {
  try {
    localStorage.removeItem(userKey(key));
  } catch {
    // nothing stored, nothing to remove
  }
}

/** Removes the personal keys of every account whose name starts with `prefix`, e.g. `draft:`. */
export function removePrefix(prefix: string): void {
  for (const [key, name] of personal()) {
    if (name.startsWith(prefix)) drop(key);
  }
}

/** Removes every personal key of every account, drafts and chart choices included; the theme and the last-user record stay. */
export function clearPersonal(): void {
  for (const [key] of personal()) drop(key);
}

function drop(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // storage unavailable
  }
}
