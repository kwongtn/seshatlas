// The store of the person on screen (plan 8): one GET through the existing entity endpoint, marked no-store; memory only; the name and its
// hiding; a failure leaves the sandbox; a newer request wins.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { entityDetail, entityView } from '../../entities/test-fixtures.js';
import { loadArea } from '../../i18n/index.svelte.js';
import { learnPerson } from './person.svelte.js';

beforeAll(() => loadArea('learn'));

const ID = '0192f3b2-7c1e-7e00-8000-000000000001';
const entity = (over = {}) =>
  entityView({
    id: ID,
    name: 'Zeno Quillfeather',
    gender: 'male',
    birth: {
      datetime: '1987-11-17T05:43:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      time_known: 'exact',
      location: { lat: 13.4567, lon: 101.7654 },
    },
    ...over,
  });

interface Seen {
  url: string;
  init: RequestInit | undefined;
}
let seen: Seen[];
function answer(make: () => Response | Promise<Response>) {
  seen = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      seen.push({ url: String(url), init });
      return make();
    }),
  );
}
const detail =
  (e = entity()) =>
  () =>
    Response.json(entityDetail(e));

beforeEach(() => learnPerson.clear());
afterEach(() => {
  learnPerson.clear();
  vi.unstubAllGlobals();
});

describe('loading a person', () => {
  it('makes one GET of the entity, marked no-store, and keeps what it read in memory', async () => {
    answer(detail());
    const g0 = learnPerson.generation;
    expect(await learnPerson.load(ID)).toBe(true);
    expect(seen).toHaveLength(1);
    expect(seen[0]?.url).toContain(`/api/entities/${ID}`);
    expect(seen[0]?.init?.method).toBe('GET');
    expect(seen[0]?.init?.cache).toBe('no-store');
    expect(seen[0]?.init?.body).toBeUndefined();
    expect(learnPerson.loaded).toBe(true);
    expect(learnPerson.name).toBe('Zeno Quillfeather');
    expect(learnPerson.birth).toMatchObject({
      date: '1987-11-17',
      time: '05:43',
      place: { lat: 13.4567, lon: 101.7654 },
      gender: 'male',
    });
    expect(learnPerson.generation).toBe(g0 + 1);
  });

  it('writes nothing to the browser: no storage of any kind', async () => {
    answer(detail());
    const keys = () => [Object.keys(localStorage), Object.keys(sessionStorage)];
    const before = keys();
    await learnPerson.load(ID);
    expect(keys()).toEqual(before);
    expect(JSON.stringify([localStorage, sessionStorage])).not.toContain('1987');
  });

  it('a record with no birth loads nothing and says why; the sandbox stays', async () => {
    answer(detail(entity({ birth: null })));
    const g0 = learnPerson.generation;
    expect(await learnPerson.load(ID)).toBe(false);
    expect(learnPerson.failure).toBe('no_birth');
    expect(learnPerson.loaded).toBe(false);
    expect(learnPerson.generation).toBe(g0);
  });

  it('a network failure is "offline", any other refusal is "failed"; neither loads anything', async () => {
    seen = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => Promise.reject(new TypeError('Failed to fetch'))),
    );
    expect(await learnPerson.load(ID)).toBe(false);
    expect(learnPerson.failure).toBe('offline');
    answer(
      () => new Response('{}', { status: 500, headers: { 'content-type': 'application/json' } }),
    );
    expect(await learnPerson.load(ID)).toBe(false);
    expect(learnPerson.failure).toBe('failed');
    expect(learnPerson.loaded).toBe(false);
  });

  it('a newer load replaces an older one still in flight', async () => {
    let release: (r: Response) => void = () => undefined;
    seen = [];
    let n = 0;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init?: RequestInit) => {
        n++;
        if (n === 1)
          return new Promise<Response>((resolve, reject) => {
            release = resolve;
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('', 'AbortError')),
            );
          });
        return Response.json(entityDetail(entity({ name: 'Second Person' })));
      }),
    );
    const first = learnPerson.load(ID);
    const second = learnPerson.load(ID);
    expect(await second).toBe(true);
    expect(await first).toBe(false);
    release(Response.json(entityDetail(entity({ name: 'First Person' }))));
    expect(learnPerson.name).toBe('Second Person');
  });
});

describe('the name and the way back', () => {
  it('shows the name, or "the loaded person" while it is hidden, in the banner words and in the title', async () => {
    answer(detail());
    await learnPerson.load(ID);
    expect(learnPerson.shownName).toBe('Zeno Quillfeather');
    expect(learnPerson.titled('Western lab')).toBe('Western lab · Zeno Quillfeather');
    learnPerson.hideName = true;
    expect(learnPerson.shownName).toBe('the loaded person');
    expect(learnPerson.titled('Western lab')).toBe('Western lab · the loaded person');
    expect(learnPerson.titled('Western lab')).not.toContain('Zeno');
  });

  it('the sandbox person has no suffix in the title', () => {
    expect(learnPerson.titled('Western lab')).toBe('Western lab');
  });

  it('hiding the name does not rebuild the labs; a load and a clear do', async () => {
    answer(detail());
    await learnPerson.load(ID);
    const g = learnPerson.generation;
    learnPerson.hideName = true;
    expect(learnPerson.generation).toBe(g);
    learnPerson.clear();
    expect(learnPerson.generation).toBe(g + 1);
  });

  it('clear forgets the name, the birth and the switch; clearing the sandbox changes nothing', async () => {
    const g0 = learnPerson.generation;
    learnPerson.clear();
    expect(learnPerson.generation).toBe(g0);
    answer(detail());
    await learnPerson.load(ID);
    learnPerson.hideName = true;
    learnPerson.clear();
    expect(learnPerson.loaded).toBe(false);
    expect(learnPerson.name).toBeUndefined();
    expect(learnPerson.birth).toBeUndefined();
    expect(learnPerson.hideName).toBe(false);
  });
});
