// The personal prompt pack `user-prompts` (SPEC §6.7, §10.3, ADR-0041): the person's own blocks and template
// versions, one JSON document per user. It joins the installed prompt packs in the catalog and the bundle
// (`personalPack`), so nothing downstream forks. Ids are opaque (`persona.my-1a2b3c4d`) because routes and
// audit events must never carry what the person typed. Built-in blocks are read-only: duplicate to edit.
import {
  AppError,
  type JsonObject,
  type LoadedPrompts,
  newId,
  PERSONAL_PROMPTS_PACK_ID,
  PERSONAL_PROMPTS_PACK_VERSION,
  type PersonalBlock,
  PersonalLimits,
  type PersonalPrompts,
  type PersonalTemplate,
  type PromptBlock,
  type PromptTemplate,
} from '@seshatlas/core';
import { eq } from 'drizzle-orm';
import type { AppContext } from '../context.js';
import type { Exec } from '../db/exec.js';
import { userPrompts } from '../db/schema.js';
import type { Handlers } from '../http/handlers.js';
import type { Req } from '../http/request.js';
import { notFound, uid } from '../http/util.js';
import { recordAudit } from '../oauth/audit.js';
import { reqNow } from '../time.js';
import type { Installed } from './registry.js';

export const EMPTY_PERSONAL: PersonalPrompts = { blocks: [], templates: [] };

export async function loadPersonal(db: Exec, userId: string): Promise<PersonalPrompts> {
  return (
    (await db.row(db.select().from(userPrompts).where(eq(userPrompts.user_id, userId))))?.doc ??
    EMPTY_PERSONAL
  );
}

/** The pack as the bundle and the catalog read it: live blocks and template versions only; null while empty. */
export async function personalPack(
  app: AppContext,
  userId: string,
): Promise<Installed<LoadedPrompts> | null> {
  const doc = await loadPersonal(app.db, userId);
  const blocks: PromptBlock[] = doc.blocks
    .filter((b) => !b.deleted_at)
    .map(({ id, category, title, body, methods }) => ({
      id,
      category,
      title,
      body,
      ...(methods?.length ? { methods } : {}),
    }));
  const templates: PromptTemplate[] = doc.templates
    .filter((t) => !t.deleted_at)
    .map((t) => ({
      id: t.id,
      version: t.version,
      name: t.name,
      ...(t.description ? { description: t.description } : {}),
      blocks: t.blocks,
      order_mode: t.order_mode,
      defaults: {
        ...(t.defaults?.toggles ? { toggles: t.defaults.toggles } : {}),
        ...(t.defaults?.variant ? { variant: t.defaults.variant } : {}),
      },
      variables: t.variables,
    }));
  if (!blocks.length && !templates.length) return null;
  const manifest = {
    schema: 'seshatlas/prompts/v1' as const,
    id: PERSONAL_PROMPTS_PACK_ID,
    version: PERSONAL_PROMPTS_PACK_VERSION,
    name: { en: 'My prompts', 'zh-CN': '我的提示词', 'zh-TW': '我的提示詞' },
    license: { spdx: 'LicenseRef-personal' },
    private: true,
    blocks,
    templates,
  };
  return {
    pack_id: PERSONAL_PROMPTS_PACK_ID,
    version: PERSONAL_PROMPTS_PACK_VERSION,
    kind: 'prompts',
    source: 'user',
    installed_at: '1970-01-01T00:00:00Z',
    enabled: true,
    checksum: '',
    manifest,
    loaded: { kind: 'prompts', path: 'prompts.yaml', base: '', manifest },
    dir: '',
  } as unknown as Installed<LoadedPrompts>;
}

function builtinBlockIds(app: AppContext): Set<string> {
  return new Set(
    app.packs.ofKind('prompts').flatMap((p) => p.loaded.manifest.blocks.map((b) => b.id)),
  );
}

const tooMany = (what: string) =>
  new AppError('VALIDATION_FAILED', {
    errors: [{ code: 'PROMPTS_LIMIT', detail: `Too many ${what}.`, pointer: '/body' }],
  });

/**
 * Rows in the trash count toward the limit too (the stored document must always fit its schema), so a full pack
 * makes room by dropping the oldest trashed rows; only when nothing is trashed is it really full (ADR-0042).
 */
function makeRoom<T extends { deleted_at: string | null }>(rows: T[], limit: number): void {
  const trashed = rows
    .filter((r) => r.deleted_at)
    .sort((a, b) => (a.deleted_at ?? '').localeCompare(b.deleted_at ?? ''));
  for (const r of trashed) {
    if (rows.length < limit) return;
    rows.splice(rows.indexOf(r), 1);
  }
}

/**
 * Runs `change` on a copy of the document and stores the result (size-limited), with one audit event. The whole row is the
 * document, so the read, `change` and the write are one transaction: an edit built on a copy that another edit has replaced since
 * would write that copy back and lose the other edit. `change` is synchronous, so the body awaits statements only.
 */
async function edit<T>(
  req: Req,
  action: string,
  details: JsonObject,
  change: (doc: PersonalPrompts, now: string) => T,
): Promise<T> {
  const { app } = req;
  const userId = uid(req);
  return await app.db.tx(async (tx) => {
    const now = await reqNow(req); // inside, so a later commit carries a later stamp
    const doc = structuredClone(await loadPersonal(tx, userId));
    const out = change(doc, now);
    if (Buffer.byteLength(JSON.stringify(doc), 'utf8') > PersonalLimits.doc_bytes)
      throw new AppError('PAYLOAD_TOO_LARGE');
    await tx.exec(
      tx
        .insert(userPrompts)
        .values({ user_id: userId, doc, updated_at: now })
        .onConflictDoUpdate({ target: userPrompts.user_id, set: { doc, updated_at: now } }),
    );
    await recordAudit(app, tx, {
      userId,
      actor: 'user',
      action,
      targetType: 'prompt_pack',
      details,
    });
    return out;
  });
}

const liveBlock = (doc: PersonalPrompts, id: string) =>
  doc.blocks.find((b) => b.id === id && !b.deleted_at);

export const personalPromptHandlers = {
  'GET /api/prompts/personal': async (_i, req) => await loadPersonal(req.app.db, uid(req)),

  'POST /api/prompts/personal/blocks': async ({ body }, req) =>
    await edit(req, 'prompt.block.create', { category: body.category }, (doc, now) => {
      makeRoom(doc.blocks, PersonalLimits.blocks);
      if (doc.blocks.length >= PersonalLimits.blocks) throw tooMany('blocks');
      const taken = builtinBlockIds(req.app);
      let id: string;
      do id = `${body.category}.my-${newId().slice(-8)}`;
      while (taken.has(id) || doc.blocks.some((b) => b.id === id));
      const block: PersonalBlock = {
        id,
        ...body,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      doc.blocks.push(block);
      return block;
    }),

  'PUT /api/prompts/personal/blocks/:id': async ({ params, body }, req) =>
    await edit(req, 'prompt.block.update', { category: body.category }, (doc, now) => {
      const old = liveBlock(doc, params.id);
      if (!old) throw notFound('Block');
      // The id starts with its category (pack rule): a block cannot move to another category in place.
      if (old.category !== body.category)
        throw new AppError('VALIDATION_FAILED', {
          errors: [
            {
              code: 'CATEGORY_LOCKED',
              detail: 'A block keeps its category.',
              pointer: '/body/category',
            },
          ],
        });
      const next: PersonalBlock = { ...old, ...body, updated_at: now };
      if (!body.methods) delete next.methods;
      doc.blocks[doc.blocks.indexOf(old)] = next;
      return next;
    }),

  'POST /api/prompts/personal/templates': async ({ body }, req) =>
    await edit(req, 'prompt.template.create', { version: 1 }, (doc, now) => {
      makeRoom(doc.templates, PersonalLimits.templates);
      if (doc.templates.length >= PersonalLimits.templates) throw tooMany('templates');
      let id: string;
      do id = `tpl.my-${newId().slice(-8)}`;
      while (doc.templates.some((t) => t.id === id));
      const tpl: PersonalTemplate = {
        id,
        version: 1,
        ...body,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      doc.templates.push(tpl);
      return tpl;
    }),

  'PUT /api/prompts/personal/templates/:id': async ({ params, body }, req) =>
    await edit(req, 'prompt.template.version', {}, (doc, now) => {
      const mine = doc.templates.filter((t) => t.id === params.id);
      if (!mine.length || mine.every((t) => t.deleted_at)) throw notFound('Template');
      makeRoom(doc.templates, PersonalLimits.templates);
      if (doc.templates.length >= PersonalLimits.templates) throw tooMany('template versions');
      const version = Math.max(...mine.map((t) => t.version)) + 1;
      const tpl: PersonalTemplate = {
        id: params.id,
        version,
        ...body,
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
      doc.templates.push(tpl);
      return tpl;
    }),

  'DELETE /api/prompts/personal/:kind/:id': async ({ params }, req) =>
    await setDeleted(req, params.kind, params.id, true),
  'POST /api/prompts/personal/:kind/:id/restore': async ({ params }, req) =>
    await setDeleted(req, params.kind, params.id, false),
} satisfies Partial<Handlers>;

async function setDeleted(req: Req, kind: 'blocks' | 'templates', id: string, deleted: boolean) {
  return await edit(
    req,
    deleted ? `prompt.${kind}.trash` : `prompt.${kind}.restore`,
    {},
    (doc, now) => {
      const rows: { id: string; deleted_at: string | null }[] =
        kind === 'blocks' ? doc.blocks : doc.templates;
      const hit = rows.filter((r) => r.id === id);
      if (!hit.length) throw notFound('Prompt');
      const stamp = deleted ? now : null;
      for (const r of hit) r.deleted_at = stamp;
      return { id, deleted_at: stamp };
    },
  );
}
