// Built-in packs install at boot through the same path as user packs (P4, docs/handoffs/packs.md).
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { readPackDir } from '@seshatlas/core/node';
import { decksDir, guidesDir, methodsDir, promptsDir, spreadsDir } from '@seshatlas/packs';
import type { AppContext } from '../context.js';
import { installPackFiles } from './install.js';

/** Decks first, so spreads and prompt packs can be checked against them. Guides last: their targets only warn (ADR-0079). */
export const BUILTIN_ROOTS = [decksDir, spreadsDir, methodsDir, promptsDir, guidesDir];

export async function installBuiltins(app: AppContext, roots = BUILTIN_ROOTS): Promise<string[]> {
  const installed: string[] = [];
  for (const root of roots) {
    const names = (await readdir(root, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
      .sort();
    for (const name of names) {
      const files = await readPackDir(join(root, name));
      const result = await installPackFiles(app, files, { source: 'builtin' });
      for (const row of result.installed) installed.push(`${row.pack_id}@${row.version}`);
    }
  }
  if (installed.length) app.log.info({ packs: installed }, 'built-in packs installed');
  return installed;
}
