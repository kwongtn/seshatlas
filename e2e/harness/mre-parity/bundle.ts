// MRE.0 B1: builds the worker bundle the way the browser runner will (esbuild, platform=browser, esm, minified, code splitting so that
// `iztro` is a lazy chunk), reports the size of every chunk, and serves the result on 127.0.0.1 for a real browser engine.

import { mkdirSync, readFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { build, type Plugin } from 'esbuild';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * FINDING (B1): with `splitting: true` esbuild turns `import('iztro')` (a CommonJS package marked `__esModule`, with no `exports.default`) into a
 * namespace whose only key is an undefined `default`, so `const { astro } = await import('iztro')` in providers/ziwei.ts fails in the browser. Rollup (Vite, which builds the real worker)
 * keeps the named exports. This shim gives esbuild the named exports back and changes nothing else: the production code is untouched.
 */
export const iztroNamedExports: Plugin = {
  name: 'iztro-named-exports',
  setup(b) {
    const real = createRequire(join(HERE, '../../../packages/core/package.json')).resolve('iztro');
    b.onResolve({ filter: /^iztro$/ }, () => ({ path: 'iztro', namespace: 'iztro-esm' }));
    b.onLoad({ filter: /.*/, namespace: 'iztro-esm' }, () => ({
      contents: `import * as i from ${JSON.stringify(real)}; export const { astro, util, star, data, version } = i; export default i;`,
      resolveDir: dirname(real),
    }));
  },
};

export interface Chunk {
  file: string;
  /** 'worker' = loaded at once by worker.js, 'lazy' = only through a dynamic import, 'page' = the page script only */
  load: 'worker' | 'lazy' | 'page';
  bytes: number;
  gzip: number;
  brotli: number;
  /** The largest packages inside, by bytes in the chunk. */
  top: { name: string; bytes: number }[];
}
export interface Bundle {
  dir: string;
  chunks: Chunk[];
}

/** The package or source area a bundled input belongs to. */
function owner(input: string): string {
  const nm = input.lastIndexOf('node_modules/');
  if (nm >= 0) {
    const rest = input.slice(nm + 'node_modules/'.length).split('/');
    return rest[0]?.startsWith('@') ? `${rest[0]}/${rest[1]}` : (rest[0] ?? input);
  }
  const m = /packages\/core\/src\/(rectify\/[^/]+|providers|[^/]+)/.exec(input);
  return m ? `core ${m[1]}` : 'harness';
}

export async function buildBundle(dir: string): Promise<Bundle> {
  mkdirSync(dir, { recursive: true });
  const r = await build({
    entryPoints: { worker: join(HERE, 'worker.ts'), host: join(HERE, 'host.ts') },
    outdir: dir,
    bundle: true,
    format: 'esm',
    platform: 'browser',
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
  const key = (f: string) =>
    Object.keys(outs).find((k) => k.endsWith(`/${f}`) || k === f) as string;
  const staticClosure = (entry: string): Set<string> => {
    const seen = new Set<string>();
    const walk = (k: string) => {
      if (seen.has(k)) return;
      seen.add(k);
      for (const i of outs[k]?.imports ?? [])
        if (i.kind === 'import-statement' && !i.external) walk(i.path);
    };
    walk(entry);
    return seen;
  };
  const worker = staticClosure(key('worker.js'));
  const host = staticClosure(key('host.js'));
  const chunks: Chunk[] = Object.entries(outs)
    .filter(([k]) => k.endsWith('.js'))
    .map(([k, o]) => {
      const buf = readFileSync(join(dir, k.slice(k.lastIndexOf('/') + 1)));
      const byOwner = new Map<string, number>();
      for (const [input, v] of Object.entries(o.inputs))
        byOwner.set(owner(input), (byOwner.get(owner(input)) ?? 0) + v.bytesInOutput);
      return {
        file: k.slice(k.lastIndexOf('/') + 1),
        load: (worker.has(k) ? 'worker' : host.has(k) ? 'page' : 'lazy') as Chunk['load'],
        bytes: buf.length,
        gzip: gzipSync(buf, { level: 9 }).length,
        brotli: brotliCompressSync(buf).length,
        top: [...byOwner]
          .map(([name, bytes]) => ({ name, bytes }))
          .sort((a, b) => b.bytes - a.bytes)
          .slice(0, 5),
      };
    })
    .sort((a, b) => b.bytes - a.bytes);
  return { dir, chunks };
}

const PAGE =
  '<!doctype html><meta charset="utf-8"><title>mre parity</title><script type="module" src="/host.js"></script>';

/** A static server for the bundle directory; port 0, loopback only. */
export async function serve(dir: string): Promise<{ url: string; close: () => Promise<void> }> {
  const server: Server = createServer((req, res) => {
    const name = (req.url ?? '/').split('?')[0] ?? '/';
    if (name === '/') {
      res.writeHead(200, { 'content-type': 'text/html' }).end(PAGE);
      return;
    }
    try {
      if (name.includes('..') || !/^\/[\w.-]+\.js$/.test(name)) throw new Error('no');
      res.writeHead(200, { 'content-type': 'text/javascript' }).end(readFileSync(join(dir, name)));
    } catch {
      res.writeHead(404).end();
    }
  });
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => new Promise((ok) => server.close(() => ok())),
  };
}
