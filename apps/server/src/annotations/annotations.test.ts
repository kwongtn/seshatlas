// The personal annotation layer (ADR-0043): own wording wins over the pack's name in every surface that resolves
// names; notes and review notes stay in the database and the mirror; soft delete and undo; hostile mirror files.
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  type AnnotationList,
  type AnnotationView,
  type BundleRender,
  type CardPage,
  type DeckDetail,
  type MethodDataView,
  type ReadingDetail,
  type SearchResult,
  type Settings,
  SettingsInput,
  type SpreadDetail,
} from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { parse as parseYaml } from 'yaml';
import { ALL_SCOPES, auditRows, callTool, localToken, rowsOf } from '../mcp/testing.js';
import { exportMirror } from '../mirror/export.js';
import { MirrorError, toYaml } from '../mirror/format.js';
import { importMirror } from '../mirror/import.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

const NOTE = 'SECRET-NOTE-private-thought';
const REVIEW_NOTE = 'SECRET-REVIEW-check-with-teacher';
const FOOL = '傻瓜';

let s: TestServer;
let c: TestClient;
let readingId: string;

beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  readingId = (
    await c.ok<ReadingDetail>(
      c.post('/api/readings', threeCard({ placements: placementsWithFool() })),
      201,
    )
  ).reading.id;
}, 60_000);
afterAll(() => s.close());

function placementsWithFool() {
  const p = threeCard().placements;
  return [{ ...p[0], card_ref: 'rws-1909/major-00' }, p[1], p[2]];
}

async function setLanguage(language: 'en' | 'zh-CN') {
  const current = await c.ok<Settings>(c.get('/api/settings'));
  const body = Object.fromEntries(
    Object.keys(SettingsInput.shape).map((k) => [k, current[k as keyof Settings]]),
  );
  await c.ok(c.put('/api/settings', { ...body, ui_locale: language, card_language: 'auto' }));
}

const put = (body: Record<string, unknown>) =>
  c.ok<AnnotationView>(c.put('/api/annotations', { ...body }));
const fool = async () => (await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'))).cards[0];
const list = async (q = '') => (await c.ok<AnnotationList>(c.get(`/api/annotations${q}`))).items;
const bundle = async () => {
  const r = await c.ok<BundleRender>(c.post(`/api/readings/${readingId}/bundle-preview`, {}));
  return JSON.stringify(r);
};

describe('personal annotations', () => {
  let cardNote: AnnotationView;

  it('validates the target, the sizes and the owner', async () => {
    const bad = (body: Record<string, unknown>) => c.put('/api/annotations', body);
    const base = { kind: 'card', pack_id: 'rws-1909', ref: 'major-00', locale: 'zh-CN' };
    expect((await bad({ ...base, ref: 'Not A Key' })).status).toBe(422);
    expect((await bad({ ...base, kind: 'deck' })).status).toBe(422); // a deck's ref is `-`
    expect((await bad({ ...base, kind: 'hexagram', ref: '65' })).status).toBe(422);
    expect((await bad({ ...base, name: 'x'.repeat(201) })).status).toBe(422);
    expect((await bad({ ...base, note: 'x'.repeat(4001) })).status).toBe(422);
    expect((await bad({ ...base, review_note: 'x'.repeat(501) })).status).toBe(422);
    expect((await bad({ ...base, review: 'maybe' })).status).toBe(422);
    expect((await bad({ ...base, extra: 1 })).status).toBe(422);
    expect((await bad({ ...base, pack_id: 'no-such-deck' })).status).toBe(404);
    expect((await bad({ ...base, ref: 'major-99' })).status).toBe(404);
    const res = await c.request('PUT', '/api/annotations', { json: base, noCsrf: true });
    expect(res.status).toBe(403);
    expect(await list()).toEqual([]);
  });

  it('a personal name beats the pack name for its locale only; the chain is otherwise unchanged', async () => {
    cardNote = await put({
      kind: 'card',
      pack_id: 'rws-1909',
      ref: 'major-00',
      locale: 'zh-CN',
      name: FOOL,
      note: NOTE,
      review: 'needs_review',
      review_note: REVIEW_NOTE,
    });
    expect(cardNote.label).toBe('The Fool');
    await setLanguage('zh-CN');
    expect((await fool())?.name).toBe(FOOL);
    expect((await fool())?.name_i18n).toMatchObject({ 'zh-CN': FOOL, en: 'The Fool' });
    await setLanguage('en');
    expect((await fool())?.name).toBe('The Fool');
    // A card without an annotation is untouched.
    expect((await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'))).cards[1]?.name).toBe(
      'The Magician',
    );
  });

  it('applies to the card page, search, the reading and the search index', async () => {
    await setLanguage('zh-CN');
    const page = await c.ok<CardPage>(c.get('/api/cards/rws-1909%2Fmajor-00'));
    expect(page.card.name).toBe(FOOL);
    const found = await c.ok<SearchResult>(c.get(`/api/search?q=${encodeURIComponent(FOOL)}`));
    expect(found.cards.map((h) => h.card_ref)).toContain('rws-1909/major-00');
    expect(found.readings.items.map((r) => r.id)).toContain(readingId); // reindexed on save
    const detail = await c.ok<ReadingDetail>(c.get(`/api/readings/${readingId}`));
    expect(detail.reading.placements[0]).toBeDefined();
    expect(JSON.stringify(detail)).toContain(FOOL);
    const timeline = await c.ok(c.get('/api/readings'));
    expect(JSON.stringify(timeline)).toContain(FOOL);
    await setLanguage('en');
  });

  it('position labels, spread names and hexagram names are resolved the same way', async () => {
    await put({ kind: 'position', pack_id: 'three-card', ref: 'p1', locale: 'en', name: 'Origin' });
    await put({ kind: 'spread', pack_id: 'three-card', ref: '-', locale: 'en', name: 'My triple' });
    const sp = await c.ok<SpreadDetail>(c.get('/api/spreads/three-card'));
    expect(sp.name).toBe('My triple');
    expect(sp.positions[0]?.label).toBe('Origin');
    expect(sp.positions[1]?.label).toBe('Present');

    const before = await c.get('/api/methods/iching/data');
    const etag = before.headers.get('etag');
    await put({ kind: 'hexagram', pack_id: 'iching', ref: '1', locale: 'en', name: 'Sky' });
    const after = await c.get('/api/methods/iching/data');
    expect(after.headers.get('etag')).not.toBe(etag); // the validator follows the wording
    const data = ((await after.json()) as MethodDataView).data as {
      hexagrams: { number: number; name: Record<string, string> }[];
    };
    expect(data.hexagrams.find((h) => h.number === 1)?.name.en).toBe('Sky');
    expect(data.hexagrams.find((h) => h.number === 2)?.name.en).not.toBe('Sky');
    // The 304 for the old validator must not hide the new wording.
    const stale = await c.get('/api/methods/iching/data', {
      headers: { 'if-none-match': etag ?? '' },
    });
    expect(stale.status).toBe(200);
  });

  it('bundles and MCP tools carry the wording, never the notes', async () => {
    await setLanguage('zh-CN');
    const text = await bundle();
    expect(text).toContain(FOOL);
    expect(text).toContain('过去'); // the position label has no zh-CN annotation: the pack's own text
    expect(text).not.toContain(NOTE);
    expect(text).not.toContain(REVIEW_NOTE);

    const { token } = await localToken(c, { scopes: ALL_SCOPES });
    const deck = await callTool(s.app, token, 'get_deck', { deck_id: 'rws-1909' });
    expect(deck.text).toContain(FOOL);
    const card = await callTool(s.app, token, 'get_card', { card_ref: 'rws-1909/major-00' });
    expect(card.text).toContain(FOOL);
    for (const t of [deck.text, card.text]) {
      expect(t).not.toContain(NOTE);
      expect(t).not.toContain(REVIEW_NOTE);
    }
    await setLanguage('en');
  });

  it('redacts the wording like any text the person typed, but not the pack names', async () => {
    await c.ok(c.post('/api/entities', { type: 'person', name: 'Zelda Quimby' }), 201);
    await put({
      kind: 'card',
      pack_id: 'rws-1909',
      ref: 'major-00',
      locale: 'en',
      name: 'Zelda Quimby as the Fool',
    });
    const render = async (profile: string) =>
      JSON.stringify(
        await c.ok<BundleRender>(
          c.post(`/api/readings/${readingId}/bundle-preview`, { redaction_profile: profile }),
        ),
      );
    expect(await render('none')).toContain('Zelda Quimby as the Fool');
    const redacted = await render('pseudonymize');
    expect(redacted).not.toContain('Zelda');
    expect(redacted).not.toContain('Quimby');
    expect(redacted).toContain('as the Fool');
    await put({ kind: 'card', pack_id: 'rws-1909', ref: 'major-00', locale: 'en', name: null });
  });

  it('keeps the audit trail free of wording and notes', async () => {
    const rows = await rowsOf<{ action: string; details: string }>(
      s,
      `SELECT action, details FROM audit_events WHERE action LIKE 'annotation.%'`,
    );
    expect(rows.length).toBeGreaterThan(0);
    const all = JSON.stringify(rows);
    for (const secret of [NOTE, REVIEW_NOTE, FOOL]) expect(all).not.toContain(secret);
    expect((await auditRows(s, 'user')).length).toBeGreaterThan(0);
  });

  it('filters the list and keeps one live row per target', async () => {
    expect(await list('?review=needs_review')).toHaveLength(1);
    expect(await list('?pack_id=three-card')).toHaveLength(2);
    expect(await list('?kind=card&ref=major-00&locale=zh-CN')).toHaveLength(1);
    // "Every language" is its own target; a second one for the same item replaces it.
    const a = await put({
      kind: 'card',
      pack_id: 'rws-1909',
      ref: 'major-01',
      locale: null,
      name: 'Mage',
    });
    const b = await put({
      kind: 'card',
      pack_id: 'rws-1909',
      ref: 'major-01',
      locale: null,
      name: 'Wizard',
    });
    expect(b.id).toBe(a.id);
    expect(await list('?kind=card&ref=major-01')).toHaveLength(1);
    expect((await c.ok<DeckDetail>(c.get('/api/decks/rws-1909'))).cards[1]?.name).toBe('Wizard');
    await c.ok(c.delete(`/api/annotations/${a.id}`));
  });

  it('soft-deletes, undoes, and revives a deleted target on save', async () => {
    await setLanguage('zh-CN');
    const gone = await c.ok<{ id: string }>(c.delete(`/api/annotations/${cardNote.id}`));
    expect(gone.id).toBe(cardNote.id);
    expect((await fool())?.name).toBe('愚者');
    expect((await list('?kind=card&ref=major-00&locale=zh-CN')).length).toBe(0);
    expect((await c.delete(`/api/annotations/${cardNote.id}`)).status).toBe(404); // already deleted
    expect(JSON.stringify(await c.ok(c.get('/api/readings')))).not.toContain(FOOL); // index follows

    const back = await c.ok<AnnotationView>(c.post(`/api/annotations/${cardNote.id}/restore`));
    expect(back).toMatchObject({ id: cardNote.id, name: FOOL, note: NOTE, review: 'needs_review' });
    expect((await fool())?.name).toBe(FOOL);

    await c.ok(c.delete(`/api/annotations/${cardNote.id}`));
    const revived = await put({
      kind: 'card',
      pack_id: 'rws-1909',
      ref: 'major-00',
      locale: 'zh-CN',
      name: '愚人',
    });
    expect(revived.id).toBe(cardNote.id); // the deleted row is reused, its old note is gone
    expect(revived.note).toBeNull();
    expect(
      (await c.post('/api/annotations/00000000-0000-4000-8000-000000000000/restore')).status,
    ).toBe(404);
    await put({
      kind: 'card',
      pack_id: 'rws-1909',
      ref: 'major-00',
      locale: 'zh-CN',
      name: FOOL,
      note: NOTE,
      review: 'needs_review',
      review_note: REVIEW_NOTE,
    });
    await setLanguage('en');
  });
});

describe('mirror', () => {
  it('round-trips annotations, deleted ones included, and refuses hostile files', async () => {
    const gone = await put({
      kind: 'trigram',
      pack_id: 'iching',
      ref: 'qian',
      locale: 'en',
      name: 'Gone',
      note: 'x',
    });
    await c.ok(c.delete(`/api/annotations/${gone.id}`));
    const rows = await rowsOf(s, 'SELECT * FROM user_annotations ORDER BY id');
    expect(rows.length).toBeGreaterThanOrEqual(5);

    const dir = join(s.dir, 'mirror');
    await exportMirror(s.ctx, dir);
    const yaml = await readFile(join(dir, 'settings.yaml'), 'utf8');
    expect(yaml).toContain('personal_annotations:');
    expect(yaml).not.toMatch(/user_id/);

    const b = await testServer();
    try {
      await importMirror(b.ctx, dir);
      expect(await rowsOf(b, 'SELECT * FROM user_annotations ORDER BY id')).toEqual(
        rows.map((r) => ({ ...r })),
      );
      await b.client.setup();
      const items = (await b.client.ok<AnnotationList>(b.client.get('/api/annotations'))).items;
      expect(items.map((i) => i.id).sort()).toEqual((await list()).map((i) => i.id).sort());
      // The search index is rebuilt with the wording on the other side too.
      await exportMirror(b.ctx, join(b.dir, 'again'));
      const again = parseYaml(await readFile(join(b.dir, 'again', 'settings.yaml'), 'utf8'));
      expect(again.personal_annotations).toEqual(parseYaml(yaml).personal_annotations);
    } finally {
      await b.close();
    }

    // Hostile copies: an oversized note, a ref that does not fit its kind, a duplicate target.
    const hostile = async (n: number, edit: (rows: Record<string, unknown>[]) => void) => {
      const copy = join(s.dir, `hostile-${n}`);
      await exportMirror(s.ctx, copy);
      const doc = parseYaml(yaml) as { personal_annotations: Record<string, unknown>[] };
      edit(doc.personal_annotations);
      await writeFile(join(copy, 'settings.yaml'), toYaml(doc));
      const t = await testServer();
      try {
        await expect(importMirror(t.ctx, copy)).rejects.toThrow(MirrorError);
        await expect(importMirror(t.ctx, copy)).rejects.toThrow(/personal_annotations/);
      } finally {
        await t.close();
      }
    };
    await hostile(1, (rows) => {
      if (rows[0]) rows[0].note = 'n'.repeat(4001);
    });
    await hostile(2, (rows) => {
      if (rows[0]) rows[0].ref = 'not a key';
    });
    await hostile(3, (rows) => {
      if (rows[0]) rows.push({ ...rows[0], id: '00000000-0000-4000-8000-000000000001' });
    });
  });
});
