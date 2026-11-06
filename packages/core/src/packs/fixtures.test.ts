// Walks fixtures/packs/{valid,invalid}: adding a fixture folder needs no code here.
// invalid/<name>/expect.json: { errors: [codes], warnings?: [codes], limits?: {...}, installed?: [] }
// valid/<name>/expect.json is optional and may list expected warnings.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { readPackDir } from '../node.js';
import type { PackContext } from './context.js';
import { PackReadError } from './issues.js';
import { validatePack } from './pack.js';

const root = join(import.meta.dirname, '../../../../fixtures/packs');

type Issueish = { code: string; message: string };

interface Expect {
  errors?: string[];
  warnings?: string[];
  limits?: PackContext['limits'];
  installed?: [];
}

async function run(dir: string) {
  let spec: Expect = {};
  try {
    spec = JSON.parse(readFileSync(join(dir, 'expect.json'), 'utf8'));
  } catch {}
  const ctx: PackContext = {
    ...(spec.limits && { limits: spec.limits }),
    ...(spec.installed && { installed: spec.installed }),
  };
  let result: { errors: Issueish[]; warnings: Issueish[] };
  try {
    const files = await readPackDir(dir);
    files.delete('expect.json');
    result = validatePack(files, ctx);
  } catch (e) {
    if (!(e instanceof PackReadError)) throw e;
    result = { errors: e.issues, warnings: [] };
  }
  return { spec, result };
}

const codes = (list: { code: string }[]) => list.map((i) => i.code).sort();
const folders = (kind: string) => readdirSync(join(root, kind)).filter((n) => !n.startsWith('.'));

describe('valid fixtures', () => {
  test.each(folders('valid'))('%s validates with no errors', async (name) => {
    const { spec, result } = await run(join(root, 'valid', name));
    expect(result.errors).toEqual([]);
    expect(codes(result.warnings)).toEqual([...(spec.warnings ?? [])].sort());
  });
});

describe('invalid fixtures', () => {
  test.each(folders('invalid'))('%s fails with the expected codes', async (name) => {
    const { spec, result } = await run(join(root, 'invalid', name));
    expect(spec.errors?.length, 'expect.json lists at least one error').toBeGreaterThan(0);
    expect(codes(result.errors)).toEqual([...(spec.errors ?? [])].sort());
    expect(codes(result.warnings)).toEqual([...(spec.warnings ?? [])].sort());
    for (const i of [...result.errors, ...result.warnings]) {
      expect(i.message.length).toBeGreaterThan(10);
    }
  });
});
