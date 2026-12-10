// The per-client audit timeline (M9, docs/handoffs/m9-contracts.md section 8): everything that left the system or was
// done about one client, merged from export_records (bundles and MCP reads), consent_records and the audit events of
// reports, subject exports and retention. `summary` is a fixed phrase key the web translates, never user text.
//
// Containment of the client's id in `entity_ids` / `details.entity_ids` is decided in TypeScript after a user-scoped
// query (database portability: no json_each / json_extract). shortcut: the client's whole timeline is built in memory,
// then paged; fine for one client's history, page by index range if a client ever has tens of thousands of events.
import {
  AppError,
  type ClientAuditItem,
  type ClientAuditKind,
  type ClientAuditPage,
  epochMs,
} from '@seshatlas/core';
import { and, eq, inArray } from 'drizzle-orm';
import { sha256Hex } from '../auth/crypto.js';
import type { AppContext } from '../context.js';
import { auditEvents, consentRecords, exportRecords } from '../db/schema.js';

/** A timeline entry: the public item plus the row id and instant the order and the cursor use. */
export interface TimelineEntry {
  key: string;
  ms: number;
  item: ClientAuditItem;
}

/** The audit actions of the timeline and how each shows up. */
const EVENTS: Record<string, { kind: ClientAuditKind; summary: string }> = {
  'report.create': { kind: 'report', summary: 'report.created' },
  'report.delete': { kind: 'report', summary: 'report.deleted' },
  'entity.subject_export': { kind: 'subject_export', summary: 'subject_export.created' },
  'retention.due': { kind: 'retention', summary: 'retention.due' },
};

const idsIn = (details: unknown): string[] => {
  const ids = (details as { entity_ids?: unknown } | null)?.entity_ids;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string') : [];
};

/** Newest first, ties by row id; every entry of the client, no paging. */
export async function clientTimeline(
  app: AppContext,
  userId: string,
  clientId: string,
): Promise<TimelineEntry[]> {
  const db = app.db;
  const out: TimelineEntry[] = [];
  const add = (key: string, item: ClientAuditItem) => out.push({ key, ms: epochMs(item.at), item });

  for (const r of await db.rows(
    db
      .select({
        id: exportRecords.id,
        reading_id: exportRecords.reading_id,
        destination: exportRecords.destination,
        chart_ref: exportRecords.chart_ref,
        entity_ids: exportRecords.entity_ids,
        created_at: exportRecords.created_at,
      })
      .from(exportRecords)
      .where(eq(exportRecords.user_id, userId)),
  )) {
    if (!r.entity_ids.includes(clientId)) continue;
    const mcp = r.destination.startsWith('mcp:');
    add(r.id, {
      at: r.created_at,
      kind: mcp ? 'mcp' : 'export',
      summary: mcp ? 'mcp.read' : r.chart_ref ? 'export.chart' : 'export.bundle',
      ref: r.reading_id ? { type: 'reading', id: r.reading_id } : null,
      actor: mcp ? r.destination : 'user',
    });
  }

  // The caller has fetched the client as its own, so its consent records are the user's.
  for (const c of await db.rows(
    db
      .select({
        id: consentRecords.id,
        llm_export: consentRecords.llm_export,
        created_at: consentRecords.created_at,
      })
      .from(consentRecords)
      .where(eq(consentRecords.entity_id, clientId)),
  ))
    add(c.id, {
      at: c.created_at,
      kind: 'consent',
      summary: c.llm_export ? 'consent.granted' : 'consent.refused',
      ref: { type: 'consent', id: c.id },
      actor: 'user',
    });

  for (const e of await db.rows(
    db
      .select()
      .from(auditEvents)
      .where(
        and(eq(auditEvents.user_id, userId), inArray(auditEvents.action, Object.keys(EVENTS))),
      ),
  )) {
    const spec = EVENTS[e.action];
    if (!spec || !(e.target_id === clientId || idsIn(e.details).includes(clientId))) continue;
    const reading = (e.details as { reading_id?: unknown }).reading_id;
    const ref =
      e.action === 'report.create' && e.target_id
        ? { type: 'report', id: e.target_id }
        : typeof reading === 'string'
          ? { type: 'reading', id: reading }
          : null;
    add(e.id, { at: e.created_at, kind: spec.kind, summary: spec.summary, ref, actor: e.actor });
  }

  return out.sort((a, b) => b.ms - a.ms || (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));
}

interface Cursor {
  f: string;
  k: [number, string];
}

/** Bound to the client, so a cursor from another client's timeline is refused. */
const bind = (clientId: string) => sha256Hex(clientId).slice(0, 16);

function decodeCursor(raw: string, f: string): Cursor {
  let c: Cursor | undefined;
  try {
    c = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8')) as Cursor;
  } catch {
    c = undefined;
  }
  if (
    !c ||
    c.f !== f ||
    !Array.isArray(c.k) ||
    typeof c.k[0] !== 'number' ||
    typeof c.k[1] !== 'string' ||
    c.k[1].includes('\0') // a NUL means somebody edited the cursor: refused, never cleaned (ADR-0156)
  )
    throw new AppError('BAD_REQUEST', { detail: 'The cursor does not belong to this client' });
  return c;
}

/** One page of the timeline: keyset on (instant, row id), newest first. */
export async function clientAuditPage(
  app: AppContext,
  userId: string,
  clientId: string,
  query: { cursor?: string | undefined; limit: number },
): Promise<ClientAuditPage> {
  const f = bind(clientId);
  const all = await clientTimeline(app, userId, clientId);
  const after = query.cursor ? decodeCursor(query.cursor, f).k : null;
  const rest = after
    ? all.filter((e) => e.ms < after[0] || (e.ms === after[0] && e.key < after[1]))
    : all;
  const page = rest.slice(0, query.limit);
  const last = page.at(-1);
  return {
    items: page.map((e) => e.item),
    next_cursor:
      last && rest.length > page.length
        ? Buffer.from(JSON.stringify({ f, k: [last.ms, last.key] })).toString('base64url')
        : null,
  };
}

const cell = (v: string) => (/[",\r\n]/.test(v) ? `"${v.replaceAll('"', '""')}"` : v);

/** The timeline as CSV for the subject export: fixed phrase keys, ids and instants only. */
export function auditCsv(entries: readonly TimelineEntry[]): string {
  const rows = entries.map(({ item: i }) =>
    [i.at, i.kind, i.summary, i.ref?.type ?? '', i.ref?.id ?? '', i.actor].map(cell).join(','),
  );
  return `${['at,kind,summary,ref_type,ref_id,actor', ...rows].join('\r\n')}\r\n`;
}
