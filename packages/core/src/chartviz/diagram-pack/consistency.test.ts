// The closed lists of diagram packs are held equal to the ones they mirror, so a change in the scene or the registry cannot leave a pack
// grammar behind: providers, roles, tones, layers, families, the place-gated providers. And the place check itself.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CHART_PROVIDER_IDS } from '../../api/views/context.js';
import { REPO } from '../../providers/chart-data-test-util.js';
import type { KindFamily } from '../kinds.js';
import { LAYER_NAMES, type Role } from '../scene.js';
import { TONES } from '../tones.js';
import { derivedReadsPlace, PLACE_GATED_PROVIDERS, placeFreePatterns } from './place.js';
import {
  DIAGRAM_FAMILIES,
  DIAGRAM_LIBRARY_VERSION,
  DIAGRAM_PROVIDERS,
  DIAGRAM_ROLES,
  type DiagramFamily,
  type DiagramProvider,
  PLACE_LAYERS,
  RESERVED_LAYERS,
} from './types.js';

// Compile-time: the role list is every Role except the engine's `background`; the families are exactly the registry's.
type MissingRoles = Exclude<Role, 'background' | (typeof DIAGRAM_ROLES)[number]>;
const rolesComplete: [MissingRoles] extends [never] ? true : false = true;
const familiesComplete: [
  Exclude<KindFamily, DiagramFamily>,
  Exclude<DiagramFamily, KindFamily>,
] extends [never, never]
  ? true
  : false = true;

describe('the closed lists', () => {
  it("providers are the eleven chart providers, in the registry's order", () => {
    expect([...DIAGRAM_PROVIDERS]).toEqual([...CHART_PROVIDER_IDS]);
  });
  it("roles: every role but the engine's own background; the layer lists name real layers", () => {
    expect(rolesComplete).toBe(true);
    expect(DIAGRAM_ROLES).toHaveLength(22);
    expect(new Set(DIAGRAM_ROLES).size).toBe(22);
    for (const l of [...RESERVED_LAYERS, ...PLACE_LAYERS]) expect(LAYER_NAMES).toContain(l);
    expect(LAYER_NAMES).toHaveLength(25);
    expect(TONES).toHaveLength(25);
  });
  it("families are the registry's families (a pack cannot make one)", () => {
    expect(familiesComplete).toBe(true);
    expect(DIAGRAM_FAMILIES).toEqual(['western', 'ziwei', 'bazi', 'vedic', 'cycles']);
  });
  it('the grammar release is 1', () => {
    expect(DIAGRAM_LIBRARY_VERSION).toBe(1);
  });
});

describe('the static place check', () => {
  it('names the providers the server gates (apps/server PLACE_GATED)', () => {
    const src = readFileSync(join(REPO, 'apps/server/src/context/charts.ts'), 'utf8');
    const m = /export const PLACE_GATED: readonly ChartId\[\] = \[([^\]]*)\]/.exec(src);
    expect(m).not.toBeNull();
    const server = (m?.[1] ?? '')
      .split(',')
      .map((x) => x.trim().replace(/['"]/g, ''))
      .filter(Boolean);
    expect([...PLACE_GATED_PROVIDERS]).toEqual(server);
  });
  it('every allow-list entry is a pointer pattern, and no allowed field is a known place-derived one', () => {
    for (const p of PLACE_GATED_PROVIDERS)
      for (const e of placeFreePatterns(p)) {
        expect(e, `${p} ${e}`).toMatch(/^\/[A-Za-z0-9_*-]+(\/[A-Za-z0-9_*-]+)*$/);
        expect(e).not.toMatch(
          /house|angle|cusp|lagna|ascendant|asc\b|lots|date|omer|panchang|dasha|varga/,
        );
      }
    expect(placeFreePatterns('bazi')).toEqual([]);
  });
  it('fails closed: anything not on the allow-list of a gated provider is place-derived', () => {
    const d = (provider: DiagramProvider, ...reads: string[]) =>
      derivedReadsPlace(
        provider,
        reads.map((r) => r.slice(1).split('/')),
      );
    for (const p of PLACE_GATED_PROVIDERS) {
      expect(d(p, '/totally/new/field'), p).toBe(true);
      expect(d(p, '/'.concat('x')), p).toBe(true);
      expect(d(p, '/*'), p).toBe(true);
      expect(d(p, '/*/*/*'), p).toBe(true);
    }
    expect(d('western-astrology', '/natal/bodies/*/longitude')).toBe(false);
    expect(d('western-astrology', '/natal/bodies/3/longitude')).toBe(false);
    expect(d('western-astrology', '/natal/bodies/*/longitude', '/natal/houses')).toBe(true);
    expect(d('western-astrology', '/natal/bodies/*')).toBe(true);
    expect(d('western-astrology', '/natal/bodies')).toBe(true);
    expect(d('western-astrology', '/natal')).toBe(true);
    expect(d('western-astrology', '/natal/bodies/*/house')).toBe(true);
    expect(d('vedic', '/lagna/rashi')).toBe(true);
    expect(d('vedic', '/grahas/*/house')).toBe(true);
    expect(d('vedic', '/grahas/*/rashi')).toBe(false);
    expect(d('hebrew', '/date/month')).toBe(true);
    expect(d('hebrew', '/omer')).toBe(true);
    expect(d('kp', '/cusps/rows/*/sign')).toBe(true);
    expect(d('kp', '/planets/*/body')).toBe(false);
  });
  it('providers the server never gates never need reads_place', () => {
    for (const p of DIAGRAM_PROVIDERS.filter(
      (x) => !(PLACE_GATED_PROVIDERS as readonly string[]).includes(x),
    ))
      expect(derivedReadsPlace(p, [['anything', '*']]), p).toBe(false);
  });
});
