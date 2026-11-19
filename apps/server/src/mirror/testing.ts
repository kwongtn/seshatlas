// Helpers of the per-person mirror tests (MU.5a): seeding an account with a little of everything and reading a mirror tree.
import { createHash } from 'node:crypto';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { ReadingDetail } from '@seshatlas/core';
import sharp from 'sharp';
import { type TestClient, threeCard } from '../test/harness.js';

/** The files of a tree, path -> sha-256 of the bytes (`index.yaml` as text without `exported_at`: it is the only moving line). */
export async function tree(root: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const name of (await readdir(root, { recursive: true, withFileTypes: true }))
    .filter((d) => d.isFile())
    .map((d) => join(d.parentPath, d.name).slice(root.length + 1))
    .sort()) {
    const bytes = await readFile(join(root, name));
    out.set(
      name,
      name === 'index.yaml'
        ? bytes.toString('utf8').replace(/^exported_at: .*$/m, '')
        : createHash('sha256').update(bytes).digest('hex'),
    );
  }
  return out;
}

/** Every file of a tree as one string (latin1, so a binary photo cannot hide a canary), each preceded by its path. */
export async function textOf(root: string): Promise<string> {
  const parts: string[] = [];
  for (const d of (await readdir(root, { recursive: true, withFileTypes: true })).filter((e) =>
    e.isFile(),
  )) {
    const p = join(d.parentPath, d.name);
    parts.push(`${p.slice(root.length)}\n${(await readFile(p)).toString('latin1')}`);
  }
  return parts.join('\n');
}

const photo = (n: number) =>
  sharp({
    create: { width: 20 + n, height: 12 + n, channels: 3, background: { r: 10 * n, g: 90, b: 40 } },
  })
    .png()
    .toBuffer();

export interface Seeded {
  reading: string;
  entity: string;
  attachment: string;
  /** Strings only this account holds. */
  canaries: string[];
}

/**
 * A reading with a photo and a person, a tag and a summary that carry `CANARY_*_<tag>`. `photoNo` must differ between
 * accounts: photos are content-addressed, so two accounts uploading the same bytes would share one file.
 */
export async function seedAccount(c: TestClient, tag: string, photoNo: number): Promise<Seeded> {
  const summary = `CANARY_summary_${tag}`;
  const question = `CANARY_question_${tag}`;
  const entity = await c.ok<{ id: string }>(
    // the same name in every account on purpose: their file names must not depend on each other
    c.post('/api/entities', { type: 'person', name: 'Alex Common', summary }),
    201,
  );
  const reading = (
    await c.ok<ReadingDetail>(
      c.post(
        '/api/readings',
        threeCard({ question, tags: [`tag-${tag.toLowerCase()}`], mentions: [entity.id] }),
      ),
      201,
    )
  ).reading.id;
  const form = new FormData();
  form.set(
    'file',
    new File([(await photo(photoNo)) as Uint8Array<ArrayBuffer>], 'p.png', { type: 'image/png' }),
  );
  form.set('caption', `CANARY_caption_${tag}`);
  const attachment = await c.ok<{ id: string }>(
    c.request('POST', `/api/readings/${reading}/attachments`, { form }),
    201,
  );
  return {
    reading,
    entity: entity.id,
    attachment: attachment.id,
    canaries: [summary, question, `tag-${tag.toLowerCase()}`, `CANARY_caption_${tag}`],
  };
}
