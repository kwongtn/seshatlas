// The gate for built-in guides (ADR-0082, SPEC 6.10): every guide under `guides/` validates with zero errors and zero
// warnings (the P2 lint included), every term and entry carries a `review` mark, and every term cites a source.
// `seshatctl pack validate <folder>` gives the same findings; this test makes them a repository rule.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { type PackManifest, parsePack, validatePack } from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { decksDir, guidesDir, methodsDir, spreadsDir } from './index';

interface Item {
  sources?: unknown[];
  review?: { status?: string; drafted_by?: string; date?: string; checked_by?: string };
}
const yamlOf = (path: string) => parse(readFileSync(path, 'utf8')) as Record<string, unknown>;
const filesIn = (dir: string) =>
  readdirSync(dir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith('.yaml'))
    .map((d) => join(dir, d.name));

const guides = readdirSync(guidesDir)
  .filter((d) => statSync(join(guidesDir, d)).isDirectory())
  .sort();

// The decks, spreads and methods the guides name in `targets`, so the install-time checks (dormant, range, card keys) run here too.
async function installedDecks(): Promise<PackManifest[]> {
  const out: PackManifest[] = [];
  for (const root of [decksDir, spreadsDir, methodsDir]) {
    for (const d of readdirSync(root)) {
      const parsed = parsePack(await readPackDir(join(root, d)));
      if (parsed.ok) out.push(...parsed.packs.map((p) => p.manifest));
    }
  }
  return out;
}

describe('built-in guides', () => {
  // The scope-merge chain names "the built-in guide of the scope" (SPEC 6.10): a second one would never answer.
  it('has at most one guide for each scope', () => {
    const scopes = guides.map((id) => yamlOf(join(guidesDir, id, 'guide.yaml')).scope);
    expect(scopes.filter((scope, i) => scopes.indexOf(scope) !== i)).toEqual([]);
  });

  for (const id of guides) {
    const dir = join(guidesDir, id);

    it(`${id}: validates with zero errors and zero warnings, as a folder and against the installed decks`, async () => {
      const files = await readPackDir(dir);
      for (const ctx of [{}, { installed: await installedDecks() }]) {
        const result = validatePack(files, ctx);
        expect(result.errors).toEqual([]);
        expect(result.warnings).toEqual([]);
      }
    });

    it(`${id}: is a guide whose folder name is its id, with an ATTRIBUTION.md that names its sources`, () => {
      const manifest = yamlOf(join(dir, 'guide.yaml'));
      expect(manifest.schema).toBe('seshatlas/guide/v1');
      expect(manifest.id).toBe(id);
      expect(manifest.publisher).toBe('builtin');
      expect(readFileSync(join(dir, 'ATTRIBUTION.md'), 'utf8').length).toBeGreaterThan(500);
    });

    it(`${id}: every term and entry carries a review mark; every term and entry cites a source`, () => {
      let items = 0;
      for (const sub of ['terms', 'background']) {
        let files: string[] = [];
        try {
          files = filesIn(join(dir, sub));
        } catch {
          continue; // a guide may have terms only, or background only
        }
        for (const file of files) {
          const doc = yamlOf(file);
          const list: [string, Item][] =
            sub === 'terms'
              ? Object.entries(doc.terms as Record<string, Item>)
              : (doc.entries as (Item & { id: string })[]).map((e) => [e.id, e]);
          for (const [key, item] of list) {
            const where = `${sub}/${doc.locale} ${key}`;
            items++;
            expect(['draft', 'reviewed'], `${where}: review.status`).toContain(item.review?.status);
            expect(['agent', 'human'], `${where}: review.drafted_by`).toContain(
              item.review?.drafted_by,
            );
            expect(item.review?.date, `${where}: review.date`).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            if (item.review?.status === 'reviewed')
              expect(item.review.checked_by, `${where}: checked_by`).toBeTruthy();
            expect(item.sources?.length ?? 0, `${where}: sources`).toBeGreaterThanOrEqual(1);
          }
        }
      }
      expect(items).toBeGreaterThan(0);
    });

    it(`${id}: carries the same term ids in every locale it lists`, () => {
      const manifest = yamlOf(join(dir, 'guide.yaml'));
      const ids = (locale: unknown) =>
        Object.keys((yamlOf(join(dir, 'terms', `${locale}.yaml`)).terms ?? {}) as object).sort();
      const [first, ...rest] = (manifest.locales as string[]).filter((l) => {
        try {
          return statSync(join(dir, 'terms', `${l}.yaml`)).isFile();
        } catch {
          return false;
        }
      });
      for (const locale of rest) expect(ids(locale), `terms/${locale}`).toEqual(ids(first));
    });
  }
});
