// MRE.2b B2: B1's bundler (same esbuild options, same `iztroNamedExports` shim, same loopback `serve`) applied to the derive worker.
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';
import { iztroNamedExports } from '../bundle.js';

export { serve } from '../bundle.js';

const HERE = dirname(fileURLToPath(import.meta.url));

export interface DeriveBundle {
  dir: string;
  /** Every JS file written, with the size the worker pays for it (`worker` = reached by static imports from worker.js). */
  chunks: { file: string; load: 'worker' | 'other'; bytes: number; gzip: number }[];
}

export async function buildDeriveBundle(dir: string): Promise<DeriveBundle> {
  mkdirSync(dir, { recursive: true });
  const r = await build({
    entryPoints: { worker: join(HERE, 'worker.ts'), host: join(HERE, 'host.ts') },
    outdir: dir,
    bundle: true,
    format: 'esm',
    platform: 'browser', // esbuild refuses a `node:` import here: that is the isomorphic check of contracts 11.7
    target: 'es2022',
    splitting: true,
    minify: true,
    metafile: true,
    legalComments: 'none',
    chunkNames: 'chunk-[hash]',
    logLevel: 'silent',
    plugins: [iztroNamedExports],
  });
  const outs = r.metafile.outputs;
  const base = (k: string) => k.slice(k.lastIndexOf('/') + 1);
  const entry = Object.keys(outs).find((k) => base(k) === 'worker.js') as string;
  const closure = new Set<string>();
  const walk = (k: string) => {
    if (closure.has(k)) return;
    closure.add(k);
    for (const i of outs[k]?.imports ?? [])
      if (i.kind === 'import-statement' && !i.external) walk(i.path);
  };
  walk(entry);
  const chunks = Object.keys(outs)
    .filter((k) => k.endsWith('.js'))
    .map((k) => {
      const buf = readFileSync(join(dir, base(k)));
      return {
        file: base(k),
        load: (closure.has(k) ? 'worker' : 'other') as 'worker' | 'other',
        bytes: buf.length,
        gzip: gzipSync(buf, { level: 9 }).length,
      };
    })
    .sort((a, b) => b.bytes - a.bytes);
  return { dir, chunks };
}
