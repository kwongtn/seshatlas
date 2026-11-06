// Prints the built JS/CSS size (raw and gzip) and what the first load of `/` fetches.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { gzipSync } from 'node:zlib';

const root = new URL('../build/', import.meta.url).pathname;
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.(js|css)$/.test(name)) files.push(p);
  }
})(join(root, '_app'));

const size = (p) => {
  const buf = readFileSync(p);
  return { raw: buf.length, gz: gzipSync(buf, { level: 9 }).length };
};
const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
const total = { raw: 0, gz: 0, js: 0, jsGz: 0 };
for (const f of files) {
  const s = size(f);
  total.raw += s.raw;
  total.gz += s.gz;
  if (f.endsWith('.js')) {
    total.js += s.raw;
    total.jsGz += s.gz;
  }
}

// First load: index.html's modulepreload links and stylesheets, plus their static imports.
const html = readFileSync(join(root, 'index.html'), 'utf8');
const entry = [...html.matchAll(/(?:href|src)="([^"]+\.(?:js|css))"/g)].map((m) => m[1]);
const seen = new Set();
const queue = entry.map((u) => join(root, u.replace(/^\.?\//, '')));
while (queue.length) {
  const f = queue.shift();
  if (seen.has(f)) continue;
  seen.add(f);
  if (!f.endsWith('.js')) continue;
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(/(?:^|[;\s])import\s*(?:[^'"()]*?from\s*)?["']([^"']+\.js)["']/g)) {
    queue.push(join(f, '..', m[1]));
  }
}
const first = { raw: 0, gz: 0 };
for (const f of seen) {
  const s = size(f);
  first.raw += s.raw;
  first.gz += s.gz;
}
console.log(
  `web build: ${files.length} JS/CSS files, ${kb(total.raw)} (${kb(total.gz)} gzip); JS ${kb(total.js)} (${kb(total.jsGz)} gzip)`,
);
console.log(`first load of /: ${seen.size} files, ${kb(first.raw)} (${kb(first.gz)} gzip)`);
if (process.argv.includes('--list')) {
  for (const f of [...seen].sort()) console.log(`  ${relative(root, f)} ${kb(size(f).gz)} gz`);
}
