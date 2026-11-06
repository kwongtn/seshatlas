// Reproducible native-module install for the server image (security review S8). The bundle keeps
// better-sqlite3, sharp and @node-rs/argon2 external; this turns the pnpm lockfile's resolution of
// them and of everything they need (exact versions, sha512 integrity, os/cpu/libc of the per-platform
// builds) into the package.json + package-lock.json that `npm ci --omit=dev --ignore-scripts` reads in
// dist/. npm then verifies every tarball against the hash pnpm locked, nothing is resolved fresh, and
// the platform builds that do not fit the image's CPU are skipped (optional).
import { parseAllDocuments } from 'yaml';

const base = (version) => version.replace(/\(.*$/, '');
const tarball = (name, version) =>
  `https://registry.npmjs.org/${name}/-/${name.split('/').pop()}-${version}.tgz`;

/**
 * @param {string} lockText contents of pnpm-lock.yaml
 * @param {string} importer workspace path of the package, e.g. `apps/server`
 * @param {string[]} natives names of the dependencies to install
 * @returns {{ packageJson: object, packageLock: object }}
 */
export function nativeLock(lockText, importer, natives) {
  const lock = parseAllDocuments(lockText)
    .map((d) => d.toJS())
    .find((d) => d?.importers?.[importer]); // pnpm 12 writes a first document for its own tooling
  if (!lock) throw new Error(`pnpm-lock.yaml has no importer ${importer}`);
  const direct = lock.importers[importer].dependencies ?? {};
  const roots = natives.map((name) => {
    const dep = direct[name];
    if (!dep) throw new Error(`${importer} does not depend on ${name} in pnpm-lock.yaml`);
    return `${name}@${dep.version}`;
  });

  /** snapshot key -> { name, version, required } */
  const found = new Map();
  const visit = (key, required) => {
    const seen = found.get(key);
    if (seen && (seen.required || !required)) return;
    const name = key.slice(0, key.indexOf('@', 1));
    const version = base(key.slice(name.length + 1));
    const snap = lock.snapshots?.[key];
    const info = lock.packages?.[`${name}@${version}`];
    if (!snap || !info?.resolution?.integrity?.startsWith('sha512-'))
      throw new Error(`pnpm-lock.yaml has no integrity for ${key}`);
    found.set(key, { name, version, required, snap, info });
    // Resolved peers are listed with the dependencies in a pnpm snapshot but are not installed by npm.
    const peers = new Set(Object.keys(info.peerDependencies ?? {}));
    for (const [kind, edge] of [
      ['dependencies', required],
      ['optionalDependencies', false],
    ])
      for (const [dep, v] of Object.entries(snap[kind] ?? {}))
        if (!peers.has(dep)) {
          if (/^(link:|file:|npm:|https?:)/.test(v))
            throw new Error(`${key}: cannot lock ${dep}@${v}`);
          visit(`${dep}@${v}`, edge);
        }
  };
  for (const root of roots) visit(root, true);

  // One version per package name, all at the top level. A conflict would need nesting: not built,
  // since the three native modules share no differing dependency. The build fails loudly instead.
  const byName = new Map();
  for (const p of found.values()) {
    const have = byName.get(p.name);
    if (have && have.version !== p.version)
      throw new Error(
        `${p.name} is locked at ${have.version} and ${p.version}: nesting is not supported`,
      );
    if (!have || (p.required && !have.required)) byName.set(p.name, p);
  }

  const exact = Object.fromEntries(natives.map((n, i) => [n, base(roots[i].slice(n.length + 1))]));
  const packages = { '': { name: 'seshatlas-server-dist', dependencies: exact } };
  for (const name of [...byName.keys()].sort()) {
    const { version, required, snap, info } = byName.get(name);
    const deps = (kind) =>
      Object.keys(snap[kind] ?? {}).length
        ? Object.fromEntries(
            Object.entries(snap[kind])
              .filter(([d]) => !(d in (info.peerDependencies ?? {})))
              .map(([d, v]) => [d, base(v)]),
          )
        : undefined;
    const entry = {
      version,
      resolved: tarball(name, version),
      integrity: info.resolution.integrity,
      ...(required ? {} : { optional: true }),
      ...(info.cpu ? { cpu: info.cpu } : {}),
      ...(info.os ? { os: info.os } : {}),
      ...(info.libc ? { libc: info.libc } : {}),
      ...(info.engines ? { engines: info.engines } : {}),
      ...(deps('dependencies') ? { dependencies: deps('dependencies') } : {}),
      ...(deps('optionalDependencies')
        ? { optionalDependencies: deps('optionalDependencies') }
        : {}),
    };
    packages[`node_modules/${name}`] = entry;
  }
  return {
    packageJson: {
      name: 'seshatlas-server-dist',
      private: true,
      type: 'module',
      dependencies: exact,
    },
    packageLock: {
      name: 'seshatlas-server-dist',
      lockfileVersion: 3,
      requires: true,
      packages,
    },
  };
}
