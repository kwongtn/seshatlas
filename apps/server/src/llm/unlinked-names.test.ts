// sqlite-only: raw SQLite handle (sqliteClient)
// Names of people who are not linked to a reading, in the owner's own exports (decision 13, ADR-0031).
// MCP apps always had them replaced (M1, I1 to I3); now a clipboard or file export does too under
// `pseudonymize` and `strip`, unless the owner switches `redaction_options.redact_unlinked_names` off.
// `none` never touches anything. Trashed and client entities count, and nothing here gates a bundle.
import type { BundleRender, EntityView, ExportResult, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sqliteClient } from '../db/sqlite.js';
import { callTool, localToken } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let linked: EntityView; // mentioned by the reading
let stranger: EntityView; // never linked
let trashed: EntityView; // never linked, in the trash
let reading: string;

const entity = (b: Record<string, unknown>) => c.ok<EntityView>(c.post('/api/entities', b), 201);
const make = async (o: Record<string, unknown>) =>
  (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard(o)), 201)).reading.id;

async function setOption(value: boolean | 'absent') {
  const {
    ics_feed_url: _i,
    updated_at: _u,
    providers: _p,
    ...doc
  } = await c.ok<Record<string, Record<string, unknown>>>(c.get('/api/settings'));
  const options = { ...doc.redaction_options };
  if (value === 'absent') {
    // A document written before the option existed.
    sqliteClient(s.ctx.db)
      .prepare(
        "UPDATE settings SET data = json_remove(data, '$.redaction_options.redact_unlinked_names')",
      )
      .run();
    return;
  }
  options.redact_unlinked_names = value;
  await c.ok(c.put('/api/settings', { ...doc, redaction_options: options }));
}

const exportOf = (
  id: string,
  profile: 'none' | 'pseudonymize' | 'strip',
  destination = 'clipboard',
) =>
  c.ok<ExportResult>(
    c.post(`/api/readings/${id}/exports`, {
      destination,
      format: 'markdown',
      redaction_profile: profile,
    }),
    201,
  );

const STRANGERS = ['Priya Nair', 'Priya', 'Mo Trash', 'Clara Client', 'Clara'];

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  linked = await entity({ type: 'person', name: 'Lena Voss', aliases: ['Lena'] });
  stranger = await entity({ type: 'person', name: 'Priya Nair', aliases: ['Priya'] });
  trashed = await entity({ type: 'person', name: 'Mo Trash' });
  // A client entity, never linked, no consent: it must neither gate the export nor be recorded.
  await entity({
    type: 'person',
    name: 'Clara Client',
    aliases: ['Clara'],
    is_client: true,
  });
  await c.ok(c.delete(`/api/entities/${trashed.id}`));
  reading = await make({
    question: 'Should Lena talk to Priya Nair about Clara? Mo Trash heard.',
    context_notes: 'Priya said so; Clara agreed.',
    mentions: [linked.id],
  });
}, 60_000);
afterAll(() => s.close());

describe('an unlinked name in an owner export', () => {
  it('stays when the profile is none, with the option on or off (nothing to replace)', async () => {
    for (const value of [true, false]) {
      await setOption(value);
      const out = (await exportOf(reading, 'none')).content;
      for (const name of ['Priya Nair', 'Mo Trash', 'Clara', 'Lena'])
        expect(out, name).toContain(name);
    }
  });

  it('is replaced under pseudonymize by default, trashed and client entities included', async () => {
    await setOption('absent'); // a database from before the option: counts as on
    const res = await exportOf(reading, 'pseudonymize');
    for (const name of [...STRANGERS, 'Lena', 'Voss'])
      expect(res.content, name).not.toContain(name);
    expect(res.content).toContain(linked.pseudonym);
    expect(res.content).toContain(stranger.pseudonym);
    // The strangers neither gate the bundle (the client has no consent) nor appear in the record.
    expect(res.export_record.entity_ids).toEqual([linked.id]);
    expect(res.export_record.redaction_profile).toBe('pseudonymize');
    const file = await exportOf(reading, 'pseudonymize', 'file');
    for (const name of STRANGERS) expect(file.content, name).not.toContain(name);
  });

  it('is replaced under strip, and the preview agrees with the export', async () => {
    await setOption(true);
    const res = await exportOf(reading, 'strip');
    for (const name of [...STRANGERS, 'Lena']) expect(res.content, name).not.toContain(name);
    const preview = await c.ok<BundleRender>(
      c.post(`/api/readings/${reading}/bundle-preview`, { redaction_profile: 'strip' }),
    );
    for (const name of STRANGERS) expect(preview.markdown, name).not.toContain(name);
    expect(preview.bundle_hash).toBe(res.bundle_hash);
  });

  it('stays when the owner switches the option off, while linked people are still replaced', async () => {
    await setOption(false);
    const res = await exportOf(reading, 'pseudonymize');
    for (const name of ['Priya Nair', 'Mo Trash', 'Clara'])
      expect(res.content, name).toContain(name);
    expect(res.content).not.toContain('Lena');
    expect(res.content).toContain(linked.pseudonym);
    expect(res.export_record.entity_ids).toEqual([linked.id]);
  });

  it('leaves the bytes of a reading that names only linked people exactly as they were', async () => {
    // Only redaction is added: nothing else about the bundle moves. A journal of its own, so that no
    // related reading drags a stranger's name in.
    const solo = await testServer();
    try {
      const o = solo.client;
      await o.setup();
      const lena = await o.ok<EntityView>(
        o.post('/api/entities', { type: 'person', name: 'Lena Voss', aliases: ['Lena'] }),
        201,
      );
      const id = (
        await o.ok<ReadingDetail>(
          o.post(
            '/api/readings',
            threeCard({ question: 'Does Lena stay?', mentions: [lena.id], tags: ['alone'] }),
          ),
          201,
        )
      ).reading.id;
      const put = async (value: boolean) => {
        const {
          ics_feed_url: _i,
          updated_at: _u,
          providers: _p,
          ...doc
        } = await o.ok<Record<string, Record<string, unknown>>>(o.get('/api/settings'));
        await o.ok(
          o.put('/api/settings', {
            ...doc,
            redaction_options: { ...doc.redaction_options, redact_unlinked_names: value },
          }),
        );
      };
      const out = () =>
        o.ok<BundleRender>(
          o.post(`/api/readings/${id}/bundle-preview`, { redaction_profile: 'pseudonymize' }),
        );
      await put(false);
      const off = await out();
      await put(true);
      const on = await out();
      expect(on.markdown).toBe(off.markdown);
      expect(on.bundle_hash).toBe(off.bundle_hash);
    } finally {
      await solo.close();
    }
  });

  it('is always on for an MCP app, whatever the option says', async () => {
    await setOption(false);
    const t = await localToken(c, { redaction_profile: 'pseudonymize', scopes: ['readings:read'] });
    const out = await callTool(s.app, t.token, 'get_context_bundle', { reading_id: reading });
    expect(out.isError).toBe(false);
    for (const name of STRANGERS) expect(out.text, name).not.toContain(name);
    await setOption(true);
  });

  it('keeps the matcher cheap with a few hundred people in the journal', async () => {
    await setOption(true);
    for (let i = 0; i < 300; i++)
      await entity({
        type: 'person',
        name: `Person Number${i} Surname${i}`,
        aliases: [`Num${i}x`],
      });
    // A tripwire for algorithmic blow-ups (a matcher rebuilt per field, or a lookup per word), not a benchmark: the
    // first export after the list of people changes compiles the name patterns (about a second for 300 people,
    // measured), the next ones reuse them (milliseconds). The bound is loose so a loaded machine cannot fail it.
    const started = performance.now();
    const res = await exportOf(reading, 'pseudonymize');
    expect(performance.now() - started).toBeLessThan(15_000);
    const again = performance.now();
    await exportOf(reading, 'pseudonymize');
    expect(performance.now() - again).toBeLessThan(5000);
    for (const name of STRANGERS) expect(res.content, name).not.toContain(name);
  }, 60_000);
});

// J4 (ADR-0034): a stranger recorded in capitals is still found when the reading writes the name normally. Only an
// alias of two or three capitals ("PN") is exact, so a lower-case "pn" stays.
describe('a name recorded in capitals', () => {
  it('is replaced however the reading spells it, in an owner export and for an MCP app', async () => {
    const solo = await testServer();
    try {
      const o = solo.client;
      await o.setup();
      await o.ok(
        o.post('/api/entities', {
          type: 'person',
          name: 'PRIYA NAIR',
          aliases: ['PN', 'PRIYA'],
          pseudonym: 'Person P',
        }),
        201,
      );
      const id = (
        await o.ok<ReadingDetail>(
          o.post(
            '/api/readings',
            threeCard({ question: 'Does Priya Nair know? priya said no. PN did, pn did not.' }),
          ),
          201,
        )
      ).reading.id;
      const check = (text: string) => {
        expect(text).not.toMatch(/priya|nair/i);
        expect(text).not.toContain('PN did');
        expect(text).toContain('pn did not');
      };
      for (const redaction_profile of ['pseudonymize', 'strip'])
        check(
          (
            await o.ok<ExportResult>(
              o.post(`/api/readings/${id}/exports`, {
                destination: 'clipboard',
                format: 'markdown',
                redaction_profile,
              }),
              201,
            )
          ).content,
        );
      const t = await localToken(o, {
        redaction_profile: 'pseudonymize',
        scopes: ['readings:read'],
      });
      const out = await callTool(solo.app, t.token, 'get_context_bundle', { reading_id: id });
      expect(out.isError).toBe(false);
      check(out.text);
    } finally {
      await solo.close();
    }
  }, 60_000);
});
