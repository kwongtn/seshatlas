// The image installs the native modules from a lock generated out of pnpm-lock.yaml (S8).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error plain .mjs without types
import { nativeLock } from '../scripts/native-lock.mjs';

const HASH = (n: string) => `sha512-${n.repeat(86)}==`;
const FAKE = `---
lockfileVersion: '9.0'
importers:
  .:
    packageManagerDependencies: {pnpm: {specifier: 12.0.0, version: 12.0.0}}
packages:
  pnpm@12.0.0: {resolution: {integrity: ${HASH('p')}}}
---
lockfileVersion: '9.0'
importers:
  apps/server:
    dependencies:
      native:
        specifier: ^1.0.0
        version: 1.0.0(@types/node@9.9.9)
packages:
  native@1.0.0:
    resolution: {integrity: ${HASH('a')}}
    engines: {node: '>=22'}
    peerDependencies: {'@types/node': '*'}
  helper@2.0.0:
    resolution: {integrity: ${HASH('b')}}
  '@scope/native-linux-arm64@1.0.0':
    resolution: {integrity: ${HASH('c')}}
    cpu: [arm64]
    os: [linux]
    libc: [glibc]
  '@scope/native-win32-x64@1.0.0':
    resolution: {integrity: ${HASH('d')}}
    cpu: [x64]
    os: [win32]
snapshots:
  native@1.0.0(@types/node@9.9.9):
    dependencies: {helper: 2.0.0, '@types/node': 9.9.9}
    optionalDependencies: {'@scope/native-linux-arm64': 1.0.0, '@scope/native-win32-x64': 1.0.0}
  helper@2.0.0: {}
  '@scope/native-linux-arm64@1.0.0': {}
  '@scope/native-win32-x64@1.0.0': {}
`;

describe('nativeLock', () => {
  it('pins exact versions with integrity, marks platform builds optional, skips peers', () => {
    const { packageJson, packageLock } = nativeLock(FAKE, 'apps/server', ['native']);
    expect(packageJson.dependencies).toEqual({ native: '1.0.0' });
    expect(packageLock.lockfileVersion).toBe(3);
    expect(Object.keys(packageLock.packages)).toEqual([
      '',
      'node_modules/@scope/native-linux-arm64',
      'node_modules/@scope/native-win32-x64',
      'node_modules/helper',
      'node_modules/native',
    ]);
    const p = packageLock.packages;
    expect(p['node_modules/native']).toEqual({
      version: '1.0.0',
      resolved: 'https://registry.npmjs.org/native/-/native-1.0.0.tgz',
      integrity: HASH('a'),
      engines: { node: '>=22' },
      dependencies: { helper: '2.0.0' }, // the resolved peer (@types/node) is not installed
      optionalDependencies: {
        '@scope/native-linux-arm64': '1.0.0',
        '@scope/native-win32-x64': '1.0.0',
      },
    });
    expect(p['node_modules/helper'].optional).toBeUndefined();
    expect(p['node_modules/@scope/native-linux-arm64']).toMatchObject({
      resolved:
        'https://registry.npmjs.org/@scope/native-linux-arm64/-/native-linux-arm64-1.0.0.tgz',
      integrity: HASH('c'),
      optional: true,
      cpu: ['arm64'],
      os: ['linux'],
      libc: ['glibc'],
    });
    expect(Object.keys(p)).not.toContain('node_modules/@types/node');
    expect(JSON.stringify(nativeLock(FAKE, 'apps/server', ['native']))).toBe(
      JSON.stringify({ packageJson, packageLock }),
    ); // same input, same bytes
  });

  it('refuses what it cannot lock: unknown package, missing integrity, version conflicts', () => {
    expect(() => nativeLock(FAKE, 'apps/server', ['other'])).toThrow(/does not depend on other/);
    expect(() => nativeLock(FAKE, 'apps/none', ['native'])).toThrow(/no importer/);
    expect(() =>
      nativeLock(FAKE.replace(`integrity: ${HASH('b')}`, 'integrity: sha1-nope'), 'apps/server', [
        'native',
      ]),
    ).toThrow(/no integrity for helper@2.0.0/);
    const conflict = FAKE.replace(
      "  '@scope/native-win32-x64@1.0.0': {}\n",
      "  '@scope/native-win32-x64@1.0.0':\n    dependencies: {helper: 3.0.0}\n  helper@3.0.0: {}\n",
    ).replace(
      '  helper@2.0.0:\n',
      `  helper@3.0.0:\n    resolution: {integrity: ${HASH('e')}}\n  helper@2.0.0:\n`,
    );
    expect(() => nativeLock(conflict, 'apps/server', ['native'])).toThrow(
      /nesting is not supported/,
    );
  });

  it('locks the real natives at the versions installed in this repository', () => {
    const natives = ['better-sqlite3', 'sharp', '@node-rs/argon2', 'sweph'];
    const { packageJson, packageLock } = nativeLock(
      readFileSync(join(__dirname, '../../../pnpm-lock.yaml'), 'utf8'),
      'apps/server',
      natives,
    );
    for (const name of natives) {
      const installed = JSON.parse(
        readFileSync(join(__dirname, '../node_modules', name, 'package.json'), 'utf8'),
      );
      expect(packageJson.dependencies[name], name).toBe(installed.version);
      expect(packageLock.packages[`node_modules/${name}`].integrity, name).toMatch(/^sha512-/);
    }
    const entries = Object.entries(packageLock.packages).filter(([k]) => k !== '') as [
      string,
      { integrity: string; resolved: string; version: string; optional?: boolean },
    ][];
    expect(entries.length).toBeGreaterThan(20);
    for (const [key, e] of entries) {
      expect(e.integrity, key).toMatch(/^sha512-[A-Za-z0-9+/]+=*$/);
      expect(e.resolved, key).toBe(
        `https://registry.npmjs.org/${key.slice(13)}/-/${key.split('/').pop()}-${e.version}.tgz`,
      );
    }
    // every platform build is optional, so npm picks the one that fits the image
    expect(packageLock.packages['node_modules/@img/sharp-linux-arm64'].optional).toBe(true);
    expect(packageLock.packages['node_modules/@node-rs/argon2-linux-x64-gnu'].optional).toBe(true);
    expect(packageLock.packages['node_modules/node-addon-api'].optional).toBeUndefined();
    expect(Object.keys(packageLock.packages).some((k) => k.includes('@types'))).toBe(false);
  });
});
