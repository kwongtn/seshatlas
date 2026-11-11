// MRE.3 T2, privacy of the Reverse engineer section (contracts 11.3 and 11.6, D-OFFLINE, plan 11), in a real browser against the real server.
// A case holds life facts and a place, so none of it may leave through the app's egress or be kept where it was not asked to be:
//   - no reading bundle, clipboard copy, file export or entity export zip carries a word of a case (title, notes, place, event note);
//   - the MCP surface has no tool, resource or prompt for a case, no tool answer carries one, and a bearer token cannot reach the case routes;
//   - the service worker keeps no copy of `/api/rectify/*` (a control read of another route IS kept), and the web storages hold no case text;
//   - the server log holds counts, paths and codes only: no title, notes, place name, coordinates, zone, window or input hash.
// The mirror and the backup DO hold cases: that is the owner's own plain-file copy of the data directory (SPEC 14.3, ADR-0104), not an export.
import type { Page } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { type Diary, expect, openApp, test } from '../fixtures.js';
import { readingBody } from '../harness/data.js';
import { ALL_SCOPES, callTool, rpc } from '../harness/m4.js';
import { KL } from '../harness/mre.js';
import { makePerson, NARROW_ANSWERS, REMEMBERED, readPerson } from '../harness/mre-t2.js';

/** What a case holds that nothing else does: made-up words, a made-up harbour with real coordinates and a zone that no other test uses. */
const WORDS = {
  title: 'Quillmark title',
  notes: 'quillmark notes',
  event: 'quillmark event',
  place: 'Quillmark Harbour',
};
const WHERE = { lat: 27.7172, lon: 85.324, tz: 'Asia/Kathmandu' } as const;
const SECRETS = [...Object.values(WORDS), String(WHERE.lat), String(WHERE.lon), WHERE.tz];
const seen = (text: string, among: readonly string[] = SECRETS) =>
  among.filter((s) => text.toLowerCase().includes(s.toLowerCase()));

const PLACE = { id: 'p1', name: WORDS.place, ...WHERE };
const ANSWERS = {
  ...NARROW_ANSWERS,
  'marriage#1': {
    state: 'answered',
    value: { kind: 'event', category: 'marriage', date: '2015-06-01', note: WORDS.event },
    precision: 'month',
    confidence: 'think_so',
  },
};

/** A case with every kind of text a case holds, about `entityId`. */
async function secretCase(diary: Diary, entityId: string | null) {
  const made = await diary.send<{ id: string }>('POST', '/api/rectify/cases', {
    title: WORDS.title,
    ...(entityId ? { entity_id: entityId } : {}),
    settings: { places: [PLACE], gender: 'female' },
    answers: ANSWERS,
  });
  await diary.send('PATCH', `/api/rectify/cases/${made.id}`, { notes: WORDS.notes });
  return made.id;
}

/** The text of every file of a zip. */
async function zipText(diary: Diary, path: string) {
  const res = await diary.request.get(path);
  expect(res.ok(), `${path} -> ${res.status()}`).toBe(true);
  const files = unzipSync(new Uint8Array(await res.body()));
  return Object.entries(files)
    .map(([name, bytes]) => `${name}\n${strFromU8(bytes)}`)
    .join('\n----\n');
}

test.describe('nothing of a case leaves through an export', () => {
  test('no reading bundle, clipboard copy, file export or entity zip carries a case', async ({
    diary,
  }) => {
    const who = await makePerson(diary, 'Quill Subject', REMEMBERED);
    await secretCase(diary, who.id);
    const { reading } = await diary.createReading(
      readingBody({ question: 'Does @Quill Subject wait?', mentions: [who.id] }),
    );

    const preview = await diary.send<{ markdown: string; json: unknown }>(
      'POST',
      `/api/readings/${reading.id}/bundle-preview`,
      { redaction_profile: 'none' },
    );
    const copied = await diary.send<{ content: string }>(
      'POST',
      `/api/readings/${reading.id}/exports`,
      { destination: 'clipboard', format: 'markdown_json', redaction_profile: 'none' },
    );
    const filed = await diary.send<{ content: string }>(
      'POST',
      `/api/readings/${reading.id}/exports`,
      { destination: 'file', format: 'json', redaction_profile: 'none' },
    );
    const texts = {
      'bundle preview': `${preview.markdown}\n${JSON.stringify(preview.json)}`,
      'clipboard export': copied.content,
      'file export': filed.content,
      'entity zip': await zipText(diary, `/api/entities/${who.id}/export`),
    };
    // the controls: the exports do carry the person and the reading, so a case would have been seen
    expect(texts['bundle preview']).toContain('Quill Subject');
    expect(texts['entity zip']).toContain('Quill Subject');
    for (const [what, text] of Object.entries(texts))
      expect(seen(text), `${what} holds nothing of the case`).toEqual([]);
  });

  test('the Copy button of the export screen copies nothing of a case', async ({
    page,
    context,
    diary,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'clipboard permissions can only be granted in Chromium');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    const who = await makePerson(diary, 'Quill Subject', REMEMBERED);
    await secretCase(diary, who.id);
    const { reading } = await diary.createReading(readingBody({ mentions: [who.id] }));
    await openApp(page, `/readings/${reading.id}/export`);
    await page.getByRole('button', { name: 'Copy', exact: true }).click();
    await expect(page.getByText('Copied. The export is recorded.')).toBeVisible();
    const text = await page.evaluate(() => navigator.clipboard.readText());
    expect(text.length).toBeGreaterThan(100);
    expect(seen(text)).toEqual([]);
  });

  test('a case is not found by the global search', async ({ diary }) => {
    const who = await makePerson(diary, 'Quill Subject', REMEMBERED);
    await secretCase(diary, who.id);
    await diary.createReading(readingBody({ question: 'Quillreading about the harbour?' }));
    const search = (q: string) =>
      diary.get<Record<string, { items?: unknown[] }>>(`/api/search?q=${q}`);
    expect(
      (await search('Quillreading')).readings?.items?.length,
      'the control: search finds a reading',
    ).toBe(1);
    for (const q of ['Quillmark', 'Kathmandu']) {
      const hits = await search(q);
      expect(JSON.stringify(hits), `search for ${q}`).not.toContain(WORDS.title);
      for (const group of Object.values(hits)) expect(group.items ?? []).toEqual([]);
    }
  });
});

test.describe('nothing of a case reaches the MCP surface', () => {
  test.use({ oauth: true });

  test('no tool, resource or prompt names a case, no answer carries one, a bearer token cannot reach the routes', async ({
    diary,
    server,
  }) => {
    const origin = server.url;
    const who = await makePerson(diary, 'Quill Subject', REMEMBERED);
    const id = await secretCase(diary, who.id);
    const made = await diary.send<{ token: string }>('POST', '/api/connected-apps/local-tokens', {
      name: 'Everything',
      scopes: ALL_SCOPES.split(' '),
    });
    const token = made.token;

    const listed = await rpc(origin, token, 'tools/list');
    const names = (
      (listed.message as { result?: { tools?: { name: string }[] } }).result?.tools ?? []
    ).map((t) => t.name);
    expect(names.length, 'the control: tools are listed').toBeGreaterThan(5);
    expect(names.filter((n) => /rectif|case|reverse/i.test(n))).toEqual([]);
    const surface = JSON.stringify(listed.message);
    expect(seen(surface)).toEqual([]);
    for (const method of ['resources/list', 'prompts/list']) {
      const r = await rpc(origin, token, method);
      expect(seen(r.raw), method).toEqual([]);
      expect(r.raw, method).not.toMatch(/rectif|reverse engineer/i);
    }

    // what the tools that read people answer for the person the case is about
    for (const [tool, args] of [
      ['list_entities', {}],
      ['get_entity', { entity_id: who.id }],
      ['search_readings', {}],
    ] as const) {
      const out = await callTool(origin, token, tool, args);
      expect(out.status, tool).toBe(200);
      expect(seen(out.raw), tool).toEqual([]);
      if (tool === 'get_entity')
        expect(out.text, 'the control: the person is read').toContain('"type": "person"');
    }

    // the case routes take the cookie session only
    for (const [method, path] of [
      ['GET', '/api/rectify/cases'],
      ['GET', `/api/rectify/cases/${id}`],
      ['GET', '/api/rectify/capabilities'],
    ] as const) {
      const res = await fetch(`${origin}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}` },
      });
      expect([401, 403], `${method} ${path} with a bearer token`).toContain(res.status);
      expect(seen(await res.text())).toEqual([]);
    }
  });
});

// ---- what the browser keeps -----------------------------------------------------------------------------------------------------------

/** The service worker controls the page, so its copies of API answers are really being made (the control of the cache check). */
async function controlled(page: Page) {
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker?.controller !== null), {
      timeout: 15_000,
    })
    .toBe(true);
}

/** Everything the page can keep on the device, as text: both web storages, cookies, database names, and every Cache Storage copy (address and body). */
async function kept(page: Page) {
  return page.evaluate(async () => {
    const copies: { url: string; body: string }[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const res = await cache.match(req);
        copies.push({ url: new URL(req.url).pathname, body: res ? await res.clone().text() : '' });
      }
    }
    return {
      web: JSON.stringify([
        Object.entries(localStorage),
        Object.entries(sessionStorage),
        document.cookie,
        (await indexedDB.databases?.()) ?? [],
      ]),
      copies,
    };
  });
}

test('the service worker keeps no copy of the section, and the web storages hold no case text', async ({
  page,
  diary,
}) => {
  const who = await makePerson(diary, 'Quill Subject', REMEMBERED);
  const id = await secretCase(diary, who.id);
  await openApp(page, '/rectify');
  await page.waitForLoadState('networkidle');
  await controlled(page);

  for (const path of ['/rectify', 'setup', 'questions', 'candidates', 'review']) {
    await openApp(page, path.startsWith('/') ? path : `/rectify/${id}/${path}`);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.waitForLoadState('networkidle');
  }
  // the case was really read from the server, so the check below has something to find if the worker had kept it
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const text = await page.evaluate(
    (i) => fetch(`/api/rectify/cases/${i}`).then((r) => r.text()),
    id,
  );
  expect(seen(text), 'the control: the case answer holds the words').not.toEqual([]);

  // the control: an ordinary read IS kept, so a copy of the section would be seen
  await page.evaluate(() => fetch('/api/entities').then((r) => r.text()));
  await expect
    .poll(async () => (await kept(page)).copies.some((c) => c.url === '/api/entities'), {
      timeout: 10_000,
    })
    .toBe(true);

  const after = await kept(page);
  expect(after.copies.filter((c) => c.url.startsWith('/api/rectify')).map((c) => c.url)).toEqual(
    [],
  );
  for (const c of after.copies) expect(seen(c.body), `a copy of ${c.url}`).toEqual([]);
  // the web storages may hold the case's id (the last screen of the visit) and nothing the case says
  expect(seen(after.web), 'localStorage, sessionStorage, cookies, IndexedDB').toEqual([]);
});

// ---- the server log ---------------------------------------------------------------------------------------------------------------------

test('the server log holds counts, paths and codes: no title, notes, place, zone, window or input hash', async ({
  page,
  diary,
  server,
}) => {
  const who = await makePerson(diary, 'Quill Subject', REMEMBERED);
  const id = await secretCase(diary, who.id);

  // the web path: the screens read the case, the pack and the zone data, run the search in the browser and write the summary back
  await openApp(page, `/rectify/${id}/candidates`);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await page.waitForLoadState('networkidle');
  await openApp(page, `/rectify/${id}/review`);
  await page.waitForLoadState('networkidle');

  // the API path: the server's own search, its zone data, adopt with the place written, undo, trash and purge
  const zone = await diary.get<{ segments: unknown[] }>(
    `/api/rectify/tz-segments?tz=${encodeURIComponent(WHERE.tz)}&from=1990-01-01&to=1990-12-31`,
  );
  expect(zone.segments.length).toBeGreaterThan(0);
  const derived = await diary.send<{
    mode: string;
    result?: { input_hash: string; windows: { start: number; end: number }[] };
  }>('POST', `/api/rectify/cases/${id}/derive`, { stage: 'hard' });
  const result = derived.result;
  const marks = [...SECRETS];
  if (result) {
    marks.push(result.input_hash);
    for (const w of result.windows.slice(0, 3)) marks.push(String(w.start), String(w.end));
  }
  const first = result?.windows[0];
  expect(first, 'the control: the server search found a window to adopt').toBeDefined();
  if (first) {
    await diary.send('POST', `/api/rectify/cases/${id}/adopt`, {
      window: { start: first.start, end: first.end },
      birth_time: new Date(Math.round((first.start + first.end) / 2 / 60_000) * 60_000)
        .toISOString()
        .replace('.000Z', 'Z'),
      write_tz: true,
      write_location: true,
      place_id: 'p1',
    });
    await diary.send('POST', `/api/rectify/cases/${id}/adopt/undo`, {});
  }
  await diary.send('DELETE', `/api/rectify/cases/${id}`);
  await diary.send('POST', `/api/rectify/cases/${id}/purge`, { confirm: id.slice(0, 8) });
  // the person's own place stays theirs: Adopt was undone
  expect((await readPerson(diary, who.id)).birth?.location?.name).toBe(KL.name);

  const log = server.logs.join('\n');
  expect(log).toContain('/api/rectify/cases');
  for (const path of [
    'tz-segments',
    `cases/${id}/derive`,
    `cases/${id}/adopt`,
    `cases/${id}/purge`,
  ])
    expect(log, `the control: the log names ${path}`).toContain(`/api/rectify/${path}`);
  expect(result, 'the control: the server search returned a result inline').toBeDefined();
  expect(seen(log, marks), 'the server log').toEqual([]);
});
