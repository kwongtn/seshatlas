// Entity files (SPEC §9, §14.3, ADR-0009 conventions): `entities/<slug>.md` = entity/v1 front matter
// plus the stories and the consent history as marker blocks. birth_lunar is derived and not written
// (import recomputes it). The derived charts are carried in the front matter (`derived_charts`) by the
// mirror only, and kept on import while still current (ADR-0026, as ADR-0018 does for readings). The
// per-entity export reuses this file as entity.md, without the charts.
import { type ContextSnapshot, type Entity, shortId } from '@seshatlas/core';
import type { consentRecords, entities, entityLinks, entityStories } from '../db/schema.js';
import { slugOf } from './export.js';
import {
  block,
  escapeText,
  fromYaml,
  MirrorError,
  parseBlocks,
  toYaml,
  unescapeText,
} from './format.js';

type EntityRow = typeof entities.$inferSelect;
type StoryRow = typeof entityStories.$inferSelect;
type ConsentRow = typeof consentRecords.$inferSelect;
type LinkRow = typeof entityLinks.$inferSelect;

export interface EntityParts {
  aliases: string[];
  /** Outgoing links in position order. */
  links: LinkRow[];
  stories: StoryRow[];
  consents: ConsentRow[];
  /**
   * The derived charts, carried by the mirror (ADR-0026) so a rebuilt journal has the same snapshot ids
   * and times; left out (undefined) in the per-entity export, which holds only what the person wrote.
   */
  charts?: ContextSnapshot[];
}

/** entity/v1 in schema key order; `stories` only for the export's entity.yaml (live ones). */
export function entityFront(row: EntityRow, p: EntityParts, withStories = false): Entity {
  return {
    schema: 'seshatlas/entity/v1',
    id: row.id,
    type: row.type,
    name: row.name,
    aliases: p.aliases,
    relationship: row.relationship,
    summary: row.summary,
    pseudonym: row.pseudonym,
    privacy_class: row.privacy_class,
    is_client: row.is_client,
    ...(row.consent ? { consent: row.consent } : {}),
    // M9: the stored string, so `contact` stays `enc:v1:` ciphertext (D4); the key never enters a mirror.
    ...(row.client ? { client: row.client } : {}),
    gender: row.gender,
    // MM.3c.1: typed spellings, in schema key order; left out when there are none, so no existing file changes. The strict
    // `Entity` of an older build refuses the key, so an older build cannot read a mirror that holds one.
    ...(row.spellings ? { spellings: row.spellings } : {}),
    birth: row.birth,
    // MM.7.1: numbers only (a facing and a period); left out when there are none, so no existing file changes.
    ...(row.property ? { property: row.property } : {}),
    ...(withStories
      ? {
          stories: p.stories
            .filter((s) => s.deleted_at === null)
            .map((s) => ({ id: s.id, date: s.date, text: s.text, tags: s.tags })),
        }
      : {}),
    links: p.links.map((l) => ({
      entity_id: l.target_id,
      relation: l.relation,
      ...(l.note !== null ? { note: l.note } : {}),
    })),
    ...(p.charts?.length ? { derived_charts: p.charts } : {}),
    created_at: row.created_at,
    updated_at: row.updated_at,
    ...(row.deleted_at ? { deleted_at: row.deleted_at } : {}),
  };
}

/** `entities/<slug>.md` per entity id: ASCII slug of the name, else `entity-<shortId>`; unique. */
export function entityPaths(rows: readonly Pick<EntityRow, 'id' | 'name'>[]): Map<string, string> {
  const taken = new Set<string>();
  const out = new Map<string, string>();
  for (const r of rows) {
    const slug = slugOf(null, r.name) || `entity-${shortId(r.id)}`;
    const path = [slug, `${slug}-${shortId(r.id)}`, `${slug}-${r.id}`]
      .map((s) => `entities/${s}`)
      .find((p) => !taken.has(p));
    if (!path) throw new MirrorError(`No free file name for entity ${r.id}`);
    taken.add(path);
    out.set(r.id, path);
  }
  return out;
}

/** `[[entities/alex-tan]]` for an entity path. */
export const wikilink = (path: string | undefined) => (path ? `[[${path}]]` : '');

const storyBlock = (s: StoryRow) =>
  `### ${s.date}\n\n${block(
    'story',
    {
      id: s.id,
      date: s.date,
      tags: s.tags.length ? JSON.stringify(s.tags) : null,
      created: s.created_at,
      updated: s.updated_at,
      deleted: s.deleted_at,
    },
    escapeText(s.text),
  )}`;

const section = (title: string, parts: string[]) =>
  `## ${title}\n\n${parts.map((p) => `${p}\n\n`).join('')}`;

export function renderEntityFile(
  front: Entity,
  p: EntityParts,
  paths: ReadonlyMap<string, string>,
): string {
  const out = [
    `---\n${toYaml(front)}---\n\n# ${escapeText(front.name)}\n\n`,
    front.summary ? `${escapeText(front.summary)}\n\n` : '',
    section('Stories', p.stories.filter((s) => s.deleted_at === null).map(storyBlock)),
    section(
      'Consent',
      p.consents.map((c) =>
        block(
          'consent',
          {
            id: c.id,
            llm_export: String(c.llm_export),
            redaction: c.redaction_min,
            recorded: c.recorded_at,
            // M9: the consent text version and hash it was given against, and how (omitted when null).
            text_version: c.text_version,
            text_hash: c.text_hash,
            channel: c.channel,
            created: c.created_at,
          },
          escapeText(c.note ?? ''),
        ),
      ),
    ),
    section(
      'Links',
      p.links.map((l) => `- ${escapeText(l.relation)}: ${wikilink(paths.get(l.target_id))}`),
    ),
    section('Trash', p.stories.filter((s) => s.deleted_at !== null).map(storyBlock)),
  ].join('');
  return `${out.trimEnd()}\n`;
}

/** Raw front matter plus row-shaped stories and consent records (validated by the importer). */
export interface ParsedEntityFile {
  front: unknown;
  stories: Record<string, unknown>[];
  consents: Record<string, unknown>[];
}

export function parseEntityFile(text: string, where: string): ParsedEntityFile {
  if (!text.startsWith('---\n')) throw new MirrorError(`${where}: missing YAML front matter`);
  const end = text.indexOf('\n---\n', 3);
  if (end < 0) throw new MirrorError(`${where}: unterminated YAML front matter`);
  const front = fromYaml(text.slice(4, end + 1), where);
  const id = (front as { id?: unknown } | null)?.id ?? null;
  const body = text.slice(end + 5);
  const out: ParsedEntityFile = { front, stories: [], consents: [] };
  const lineOffset = text.slice(0, end + 5).split('\n').length - 1;
  for (const b of parseBlocks(body, where, lineOffset)) {
    const a = b.attrs;
    const at = `${where}:${b.line}`;
    const str = (k: string): string | null => a[k] ?? null;
    if (b.type === 'story') {
      let tags: unknown = [];
      try {
        tags = a.tags === undefined ? [] : JSON.parse(a.tags);
      } catch {
        throw new MirrorError(`${at}: tags is not a JSON list`);
      }
      out.stories.push({
        id: str('id'),
        entity_id: id,
        date: str('date'),
        text: unescapeText(b.region),
        tags,
        created_at: str('created'),
        updated_at: str('updated'),
        deleted_at: str('deleted'),
      });
    } else if (b.type === 'consent') {
      if (a.llm_export !== 'true' && a.llm_export !== 'false')
        throw new MirrorError(`${at}: llm_export must be true or false`);
      const note = unescapeText(b.region);
      out.consents.push({
        id: str('id'),
        entity_id: id,
        llm_export: a.llm_export === 'true',
        redaction_min: str('redaction'),
        recorded_at: str('recorded'),
        note: note === '' ? null : note,
        text_version: a.text_version === undefined ? null : Number(a.text_version),
        text_hash: str('text_hash'),
        channel: str('channel'),
        created_at: str('created'),
      });
    } else throw new MirrorError(`${at}: unknown marker ${b.type}`);
  }
  return out;
}

/** The entity export's entity.yaml (SPEC §9 example form: live stories in the YAML). */
export const entityYaml = (row: EntityRow, p: EntityParts) => toYaml(entityFront(row, p, true));
