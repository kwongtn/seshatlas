// Builders of entity-transfer zips for tests (ET.2): hand-built, in the layout of docs/handoffs/et-contracts.md section 2,
// with the mirror's renderers. A test says what the zip holds (including what a hostile file would hold) and gets bytes.
import { createHash } from 'node:crypto';
import { newId, type ReadingFile, TRANSFER_SCHEMA } from '@seshatlas/core';
import { type Zippable, zipSync } from 'fflate';
import sharp from 'sharp';
import { renderEntityFile } from '../../mirror/entity-file.js';
import { renderReadingFile, toYaml } from '../../mirror/format.js';

export const AT = '2026-10-31T09:48:00+08:00';
const enc = (s: string) => new TextEncoder().encode(s);

export interface FxEntity {
  id: string;
  role?: 'root' | 'bring' | 'placeholder';
  type?: string;
  name: string;
  aliases?: string[];
  summary?: string;
  relationship?: string | null;
  gender?: 'female' | 'male' | 'other' | null;
  birth?: Record<string, unknown> | null;
  privacy_class?: string;
  is_client?: boolean;
  client?: Record<string, unknown> | null;
  consent?: Record<string, unknown>;
  pseudonym?: string;
  links?: { entity_id: string; relation: string; note?: string }[];
  stories?: { id: string; date: string; text: string; tags?: string[] }[];
  consents?: {
    id: string;
    llm_export: boolean;
    note?: string | null;
    text_version?: number | null;
    text_hash?: string | null;
    channel?: string | null;
    created_at?: string;
  }[];
  /** More front-matter keys, as a hostile file would carry them. */
  front?: Record<string, unknown>;
  created_at?: string;
}

export function entityText(e: FxEntity): string {
  const created = e.created_at ?? AT;
  const front = {
    schema: 'seshatlas/entity/v1',
    id: e.id,
    type: e.type ?? 'person',
    name: e.name,
    ...(e.aliases ? { aliases: e.aliases } : {}),
    ...(e.relationship !== undefined ? { relationship: e.relationship } : {}),
    ...(e.summary !== undefined ? { summary: e.summary } : {}),
    ...(e.pseudonym ? { pseudonym: e.pseudonym } : {}),
    ...(e.privacy_class ? { privacy_class: e.privacy_class } : {}),
    ...(e.is_client !== undefined ? { is_client: e.is_client } : {}),
    ...(e.consent ? { consent: e.consent } : {}),
    ...(e.gender !== undefined ? { gender: e.gender } : {}),
    ...(e.birth !== undefined ? { birth: e.birth } : {}),
    ...(e.client !== undefined ? { client: e.client } : {}),
    links: (e.links ?? []).map((l) => ({ ...l })),
    created_at: created,
    updated_at: created,
    ...e.front,
  } as never;
  const stories = (e.stories ?? []).map((s) => ({
    id: s.id,
    entity_id: e.id,
    date: s.date,
    text: s.text,
    tags: s.tags ?? [],
    created_at: created,
    updated_at: created,
    deleted_at: null,
  }));
  const consents = (e.consents ?? []).map((c) => ({
    id: c.id,
    entity_id: e.id,
    llm_export: c.llm_export,
    redaction_min: null,
    recorded_at: created,
    note: c.note ?? null,
    text_version: c.text_version ?? null,
    text_hash: c.text_hash ?? null,
    channel: c.channel ?? null,
    created_at: c.created_at ?? created,
  }));
  return renderEntityFile(
    front,
    { aliases: e.aliases ?? [], links: [], stories, consents } as never,
    new Map(),
  );
}

export interface FxPhoto {
  id: string;
  owner_type?: 'reading' | 'interpretation';
  owner_id?: string;
  bytes: Uint8Array;
  mime?: string;
  ext?: string;
  /** What the record says about its size (default: the file's). */
  size?: number;
}

export interface FxReading {
  id: string;
  question?: string;
  querent?: { type: 'self' } | { type: 'entity'; id: string };
  reader?: { type: 'self' } | { type: 'entity'; id: string };
  mentions?: string[];
  tags?: string[];
  revision?: number;
  placements?: {
    id: string;
    clarifies?: string;
    role?: 'position' | 'clarifier';
    position_key?: string;
    card?: string;
    sequence: number;
  }[];
  interpretations?: {
    id: string;
    status?: 'pending' | 'accepted' | 'rejected';
    channel?: 'manual' | 'paste' | 'mcp';
    body?: string;
    llm?: boolean;
    revision?: number;
    export_record_id?: string | null;
  }[];
  predictions?: { id: string; interpretation_id: string; text?: string }[];
  followups?: { id: string; prediction_id: string | null; text?: string }[];
  photos?: FxPhoto[];
  front?: Record<string, unknown>;
}

const CARDS = ['pentacles-08', 'swords-02', 'major-18'];

export function readingText(r: FxReading): string {
  const placements = r.placements ?? [
    { id: newId(), sequence: 1, position_key: 'p1' },
    { id: newId(), sequence: 2, position_key: 'p2' },
    { id: newId(), sequence: 3, position_key: 'p3' },
  ];
  const front = {
    schema: 'seshatlas/reading/v1',
    id: r.id,
    kind: 'reading',
    method: 'tarot',
    status: 'complete',
    occurred_at: AT,
    tz: 'Asia/Kuala_Lumpur',
    querent: r.querent ?? { type: 'self' },
    reader: r.reader ?? { type: 'self' },
    question: r.question ?? 'A question for the test?',
    context_notes: '',
    deck_ref: 'rws-1909@1.0.0',
    spread_ref: 'three-card@1.0.0',
    placements: placements.map((p) => ({
      id: p.id,
      role: p.role ?? 'position',
      ...(p.role === 'clarifier' ? {} : { position_key: p.position_key ?? `p${p.sequence}` }),
      ...(p.clarifies ? { clarifies: p.clarifies } : {}),
      card_ref: `rws-1909/${p.card ?? CARDS[(p.sequence - 1) % 3]}`,
      rotation_deg: 0,
      orientation_key: 'upright',
      sequence: p.sequence,
    })),
    mentions: r.mentions ?? [],
    tags: r.tags ?? [],
    privacy: 'private',
    revision: r.revision ?? 1,
    created_at: AT,
    updated_at: AT,
    ...r.front,
  } as unknown as ReadingFile;
  const interpretations = (r.interpretations ?? []).map((i) => ({
    id: i.id,
    reading_id: r.id,
    reading_revision: i.revision ?? 1,
    author: i.llm
      ? {
          type: 'llm',
          name: 'Claude',
          provider: 'anthropic',
          model: 'claude-test',
          client_id: null,
        }
      : { type: 'human', name: 'Ada' },
    channel: i.channel ?? 'manual',
    status: i.status ?? 'accepted',
    status_changed_at: null,
    body_markdown: i.body ?? 'An interpretation.',
    structured: null,
    trailer_error: null,
    prompt_ref: null,
    export_record_id: i.export_record_id ?? null,
    language: 'en',
    rating: null,
    created_at: AT,
    updated_at: AT,
    deleted_at: null,
  }));
  const predictions = (r.predictions ?? []).map((p) => ({
    id: p.id,
    interpretation_id: p.interpretation_id,
    reading_id: r.id,
    text: p.text ?? 'Something will happen.',
    horizon: { kind: 'open', from: null, to: null, relative: null },
    confidence: null,
    check_in_at: null,
    status: 'open',
    created_at: AT,
    updated_at: AT,
    deleted_at: null,
  }));
  const followups = (r.followups ?? []).map((f) => ({
    id: f.id,
    reading_id: r.id,
    prediction_id: f.prediction_id,
    recorded_at: AT,
    outcome: 'unclear',
    text: f.text ?? 'It did.',
    rating: null,
    created_at: AT,
    updated_at: AT,
    deleted_at: null,
  }));
  const attachments = (r.photos ?? []).map((p) => ({
    id: p.id,
    owner_type: p.owner_type ?? 'reading',
    owner_id: p.owner_id ?? r.id,
    kind: 'photo',
    mime: p.mime ?? 'image/webp',
    bytes: p.size ?? p.bytes.length,
    sha256: sha(p.bytes),
    ext: p.ext ?? 'webp',
    width: 8,
    height: 8,
    caption: null,
    exif_stripped: true,
    created_at: AT,
    deleted_at: null,
  }));
  return renderReadingFile(
    front,
    'A reading',
    {
      interpretations,
      predictions,
      followups,
      revisions: [],
      exports: [],
      attachments,
      snapshots: [],
    } as never,
    '',
  );
}

export const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');

/** A real WebP, different for each `n` (photos are content-addressed). */
export const photo = (n: number) =>
  sharp({
    create: { width: 8 + n, height: 8, channels: 3, background: { r: 10 * n, g: 90, b: 40 } },
  })
    .webp()
    .toBuffer() as Promise<Uint8Array>;

export interface FxZip {
  root: string;
  entities: FxEntity[];
  readings?: FxReading[];
  /** Replaces the generated manifest (for a hostile one). */
  manifest?: Record<string, unknown>;
  /** Files by path, added as they are (any name), after the generated ones. */
  extra?: Record<string, Uint8Array>;
  /** Paths to leave out of the generated set. */
  omit?: string[];
}

export function transferFiles(z: FxZip): Zippable {
  const files: Zippable = {};
  const manifest = z.manifest ?? {
    schema: TRANSFER_SCHEMA,
    exported_at: AT,
    root: z.root,
    entities: z.entities.map((e) => ({
      id: e.id,
      role: e.role ?? (e.id === z.root ? 'root' : 'bring'),
    })),
    readings: (z.readings ?? []).map((r) => r.id),
  };
  files['transfer.yaml'] = enc(toYaml(manifest));
  for (const e of z.entities) files[`entities/${e.id}.md`] = enc(entityText(e));
  for (const r of z.readings ?? []) {
    files[`readings/${r.id}.md`] = enc(readingText(r));
    for (const p of r.photos ?? [])
      files[`attachments/${sha(p.bytes).slice(0, 2)}/${sha(p.bytes)}.${p.ext ?? 'webp'}`] = p.bytes;
  }
  for (const path of z.omit ?? []) delete files[path];
  for (const [path, bytes] of Object.entries(z.extra ?? {})) files[path] = bytes;
  return files;
}

export function transferZip(z: FxZip): Uint8Array {
  return zipSync(transferFiles(z), { mtime: new Date(Date.UTC(2026, 0, 1)) });
}

// ---- the server side of a test: requests, and what "writes nothing" means ----

import { readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import type { TransferImportOptions, TransferImportReport } from '@seshatlas/core';
import { is, Table } from 'drizzle-orm';
import * as schema from '../../db/schema.js';
import type { TestClient, TestServer } from '../../test/harness.js';
import { searchRows, searchTable } from '../../test/search-tables.js';

export function importForm(
  bytes: Uint8Array,
  options: unknown,
  dry: boolean | undefined,
): FormData {
  const form = new FormData();
  form.set(
    'file',
    new File([bytes as Uint8Array<ArrayBuffer>], 't.zip', { type: 'application/zip' }),
  );
  if (options !== undefined) form.set('options', JSON.stringify(options));
  if (dry !== undefined) form.set('dry_run', dry ? 'true' : 'false');
  return form;
}

/** `POST /api/entity-transfer/import`; `dry` undefined sends no `dry_run` field at all (the default is a dry run). */
export const importZip = (
  c: TestClient,
  bytes: Uint8Array,
  options: TransferImportOptions | Record<string, unknown> = {},
  dry: boolean | undefined = true,
) => c.post('/api/entity-transfer/import', undefined, { form: importForm(bytes, options, dry) });

export const importOk = (
  c: TestClient,
  bytes: Uint8Array,
  options: TransferImportOptions | Record<string, unknown> = {},
  dry = true,
) => c.ok<TransferImportReport>(importZip(c, bytes, options, dry));

/** The transfer zip of one entry, as the owner downloads it. */
export async function exportZip(
  c: TestClient,
  id: string,
  body: unknown = {},
): Promise<Uint8Array> {
  const res = await c.post(`/api/entities/${id}/transfer/export`, body);
  if (res.status !== 200) throw new Error(`export ${res.status}: ${await res.text()}`);
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * Every row of every table (the sessions of the test client move with every request, so they are left out) and of both
 * search indexes: the FTS5 tables on SQLite, `entities_search` and `readings_search` on PostgreSQL.
 */
export async function dump(s: TestServer): Promise<Record<string, unknown[]>> {
  const out: Record<string, unknown[]> = {};
  for (const [name, t] of Object.entries(schema))
    if (is(t, Table) && name !== 'sessions')
      out[name] = (await s.ctx.db.rows(
        s.ctx.db.select().from(t as typeof schema.users),
      )) as unknown[];
  for (const kind of ['entities', 'readings'] as const)
    out[searchTable(kind)] = await searchRows(s.ctx.db, kind);
  return out;
}

/** The files under the data directory (the database files move on every request) with their sizes. */
export function tree(s: TestServer): string[] {
  const out: string[] = [];
  const walk = (dir: string) => {
    for (const name of readdirSync(dir).sort()) {
      const p = join(dir, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (!/\.(db|sqlite)(-wal|-shm)?$/.test(name) && !/-(wal|shm)$/.test(name))
        out.push(`${p.slice(s.dir.length)}:${statSync(p).size}`);
    }
  };
  walk(s.dir);
  return out;
}
