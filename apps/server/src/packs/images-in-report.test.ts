// M9 D12: `images_in_report` on the deck views. Built-in decks say yes; an imported or user deck follows the same
// "no" as `images_in_bundle` unless its manifest says otherwise (SPEC 6.1).
import { join } from 'node:path';
import type { DeckDetail, DeckSummary } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { zipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type TestClient, type TestServer, testServer } from '../test/harness.js';
import { imagesInReport } from './views.js';

const FIXTURES = join(import.meta.dirname, '../../../../fixtures/packs');
let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const row = (source: string, policy?: Record<string, boolean>) =>
  ({ source, loaded: { manifest: { export_policy: policy } } }) as unknown as Parameters<
    typeof imagesInReport
  >[0];

describe('images_in_report', () => {
  it('derives the default from the source, and the manifest wins', () => {
    expect(imagesInReport(row('builtin'))).toBe(true);
    expect(imagesInReport(row('import'))).toBe(false);
    expect(imagesInReport(row('user'))).toBe(false);
    expect(imagesInReport(row('import', { share_pack: true }))).toBe(false);
    expect(imagesInReport(row('import', { images_in_report: true }))).toBe(true);
    expect(imagesInReport(row('builtin', { images_in_report: false }))).toBe(false);
  });

  it('is on every built-in deck view', async () => {
    const decks = await c.ok<(DeckSummary & { source: string })[]>(c.get('/api/decks'));
    const builtin = decks.filter((d) => d.source === 'builtin');
    expect(builtin.length).toBeGreaterThan(3);
    expect(builtin.map((d) => d.images_in_report)).toEqual(builtin.map(() => true));
    const detail = await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'));
    expect(detail.images_in_report).toBe(true);
  });

  it('is off for an imported deck whose manifest is silent', async () => {
    const files = await readPackDir(join(FIXTURES, 'valid/round-deck'));
    const form = new FormData();
    form.set(
      'file',
      new File([zipSync(Object.fromEntries(files)) as Uint8Array<ArrayBuffer>], 'pack.zip', {
        type: 'application/zip',
      }),
    );
    const done = await c.request('POST', '/api/packs/import', { form });
    expect(done.status, await done.clone().text()).toBe(201);
    const decks = await c.ok<DeckSummary[]>(c.get('/api/decks'));
    const mine = decks.find((d) => d.id === 'kwongtn/my-round-deck');
    expect(mine).toMatchObject({
      source: 'import',
      images_in_bundle: false,
      images_in_report: false,
    });
  });
});
