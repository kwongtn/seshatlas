// MU.6b: "Download my data" under hostile conditions. (1) Many accounts downloading at once must not hold many zips in memory at once:
// one per account was the only gate, so ten members with a large photo set could take the process down (T12/T13). (2) What a
// person types (a person's name, a question) never reaches a zip entry name as a path that climbs, is absolute or holds a control
// character. (3) The headers do not carry anything the person wrote.
import { strFromU8, unzipSync } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seedAccount } from '../mirror/testing.js';
import { type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
beforeEach(async () => {
  s = await testServer({ SESHATLAS_MAX_USERS: '10' });
  await s.client.setup('Ada');
});
afterEach(() => s.close());

describe('GET /api/me/export holds at most two zips in memory on the whole instance', () => {
  it('four accounts at once: two get their zip, two are told to wait (429), and the slots come back', async () => {
    const clients = [s.client];
    for (const name of ['Bea', 'Cyd', 'Dov']) clients.push(await s.addUser({ name }));
    for (const [i, c] of clients.entries()) await seedAccount(c, 'ABCD'[i] ?? 'X', i + 1);
    const res = await Promise.all(clients.map((c) => c.get('/api/me/export')));
    expect(res.map((r) => r.status).sort()).toEqual([200, 200, 429, 429]);
    for (const r of res) await r.arrayBuffer();
    const again = await Promise.all(clients.slice(0, 2).map((c) => c.get('/api/me/export')));
    expect(again.map((r) => r.status)).toEqual([200, 200]);
    for (const r of again) await r.arrayBuffer();
  });
});

describe('what a person writes cannot become a path in the zip', () => {
  it('names every entry from a safe alphabet, with no climbing, no absolute path, no control character', async () => {
    const nasty = [
      '../../etc/passwd',
      '..\\..\\windows\\system32',
      '/absolute/path',
      'C:\\boot.ini',
      'a/b/c',
      `nul\u0000byte`,
      'tab\there',
      '\u202eevil.txt',
      '.',
      '..',
      'x'.repeat(400),
    ];
    for (const name of nasty) await s.client.post('/api/entities', { type: 'person', name });
    await s.client.ok(
      s.client.post('/api/readings', threeCard({ question: '../../../../tmp/x', tags: ['../up'] })),
      201,
    );
    const res = await s.client.get('/api/me/export');
    expect(res.status).toBe(200);
    // the headers carry no word of the person's
    expect(res.headers.get('content-disposition')).toBe(
      'attachment; filename="seshatlas-my-data.zip"',
    );
    const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
    const names = Object.keys(files);
    expect(names.length).toBeGreaterThan(10);
    for (const n of names) {
      expect(n, n).toMatch(/^[\p{L}\p{N}._\-/% @()+,=]+$/u);
      const parts = n.split('/');
      expect(parts.includes('..'), n).toBe(false);
      expect(parts.includes('.'), n).toBe(false);
      expect(parts.includes(''), n).toBe(false);
      expect(n.startsWith('/'), n).toBe(false);
      expect(n.includes('\\'), n).toBe(false);
      expect(
        parts.every((p) => Buffer.byteLength(p) <= 255),
        n,
      ).toBe(true);
    }
    // the text is there, and it is in a file, not a name
    expect(Object.values(files).some((d) => strFromU8(d, true).includes('../../../../tmp/x'))).toBe(
      true,
    );
  });
});
