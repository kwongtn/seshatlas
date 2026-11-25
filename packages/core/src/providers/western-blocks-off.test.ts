// Byte identity (SPEC §12.4, MM.4b): with every extra block off, the Western payload and its Markdown are exactly what they were
// before the blocks existed. The expected files were written from the code BEFORE the blocks were built
// (`fixtures/providers/golden/western-blocks-off/`; the payloads are `.payload.txt` so that Biome does not reformat them); a change to one of them is a break of that contract, not a snapshot to refresh.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { EntityBirth } from '../domain/entity.js';
import { degradedBackend, type EphemerisBackend, setEphemerisBackend } from './ephemeris.js';
import { astronomyEngineBackend } from './ephemeris-astronomy.js';
import { westernAstrologyProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { westernFacts } from './western.js';
import { westernVariables } from './western-render.js';

afterEach(() => setEphemerisBackend(null));

const dir = join(import.meta.dirname, '../../../../fixtures/providers/golden/western-blocks-off');
const packDir = join(import.meta.dirname, '../../../packs/methods/western-astrology');
/** The three files the built-in pack had when the blocks were built: a pack folder read the way the server reads it. */
const builtinThree = Object.fromEntries(
  ['aspects', 'orbs', 'bodies'].map((f) => [
    `./${f}.yaml`,
    parse(readFileSync(join(packDir, `${f}.yaml`), 'utf8')) as unknown,
  ]),
);

/** A stand-in for Swiss: real planets from astronomy-engine, equal houses from a fixed Ascendant, scripted gaps. */
function fake(
  over: Partial<EphemerisBackend> & { asc?: number; polar?: boolean } = {},
): EphemerisBackend {
  const asc = over.asc ?? 100;
  return {
    id: 'fake',
    version: '9',
    data: 'moshier',
    body(q) {
      if (q.body === 'true_node' || q.body === 'mean_node')
        return { ok: true, lon: 300, lat: 0, speed: -0.05, mode: 'moseph' };
      if (q.body === 'chiron') return { ok: false, reason: 'needs_data_files' };
      const r = astronomyEngineBackend.body({ ...q, ayanamsa: null });
      return r.ok && q.ayanamsa ? { ...r, lon: (r.lon - 24 + 360) % 360 } : r;
    },
    houses: (q) => ({
      ok: true,
      used: over.polar && (q.system === 'placidus' || q.system === 'koch') ? 'porphyry' : q.system,
      cusps: Array.from({ length: 12 }, (_, i) => (asc + 30 * i) % 360),
      asc,
      mc: (asc + 270) % 360,
      vertex: 50,
      mode: 'moseph',
    }),
    ayanamsa: (_jd, a) => (a === 'lahiri' ? 24 : null),
    ...over,
  };
}

const birth = (lat?: number, time_known: EntityBirth['time_known'] = 'exact'): EntityBirth => ({
  datetime: '2000-01-01T12:00:00Z',
  tz: 'UTC',
  time_known,
  ...(lat === undefined ? {} : { location: { lat, lon: 0 } }),
});
const at = (b: EntityBirth | null): ProviderInput => ({
  occurred_at: '2026-11-05T09:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  birth: b,
});

type Backend = 'engine' | 'fake' | 'polar' | 'degraded';
const CASES: { id: string; backend: Backend; input: ProviderInput; opts: ProviderOptions }[] = [
  { id: 'transit-only', backend: 'engine', input: at(null), opts: {} },
  {
    id: 'natal-no-place-engine',
    backend: 'engine',
    input: at(birth()),
    opts: { orbs: { sextile: 4 } },
  },
  {
    id: 'natal-time-unknown',
    backend: 'engine',
    input: at(birth(undefined, 'date_only')),
    opts: {},
  },
  { id: 'natal-degraded', backend: 'degraded', input: at(birth(51.5)), opts: {} },
  { id: 'natal-place', backend: 'fake', input: at(birth(51.5)), opts: {} },
  {
    id: 'natal-sidereal-whole-sign',
    backend: 'fake',
    input: at(birth(51.5)),
    opts: { zodiac: 'sidereal', ayanamsa: 'lahiri', house_system: 'whole-sign' },
  },
  {
    id: 'natal-polar-fallback',
    backend: 'polar',
    input: at(birth(70)),
    opts: { house_system: 'koch' },
  },
  {
    id: 'natal-extra-bodies-custom-orbs',
    backend: 'fake',
    input: at(birth(51.5)),
    opts: {
      extra_bodies: ['chiron', 'ceres'],
      orb_preset: 'tight',
      minor_aspects: true,
      node: 'mean',
      lilith: 'mean',
      orbs: { trine: 5, quincunx: 2 },
    },
  },
  {
    id: 'natal-moiety-preset',
    backend: 'fake',
    input: at(birth(51.5)),
    opts: { orb_preset: 'traditional' },
  },
  {
    id: 'natal-withhold-place',
    backend: 'fake',
    input: at(birth(51.5)),
    opts: { withhold_place: true },
  },
  {
    id: 'natal-builtin-pack',
    backend: 'fake',
    input: at(birth(51.5)),
    opts: { chart_pack: 'western-astrology@1.0.0', chart_data: builtinThree },
  },
  {
    id: 'natal-user-pack',
    backend: 'fake',
    input: at(birth(51.5)),
    opts: {
      chart_pack: 'my-western@1.0.0',
      chart_data: {
        './orbs.yaml': {
          presets: [
            {
              id: 'mine',
              default: true,
              names: { en: 'Mine' },
              by: 'body',
              aspects: ['conjunction', 'square', 'trine'],
              body_orbs: { default: 6, sun: 10 },
            },
          ],
        },
      },
    },
  },
];

const install = (b: Backend) =>
  setEphemerisBackend(
    b === 'engine'
      ? null
      : b === 'degraded'
        ? degradedBackend('swisseph_load_failed', 'No native build')
        : fake({ polar: b === 'polar' }),
  );

describe('every block off: the payload and the Markdown are the ones written before the blocks existed', () => {
  for (const c of CASES)
    it(c.id, async () => {
      install(c.backend);
      const p = westernFacts(c.input, c.opts);
      await expect(JSON.stringify(p, null, 2)).toMatchFileSnapshot(
        join(dir, `${c.id}.payload.txt`),
      );
      const md = ['en', 'zh-CN', 'zh-TW'].map((l) => {
        const v = westernVariables(p, l);
        return [
          `=== render ${l} ===`,
          westernAstrologyProvider.render(p, l),
          `=== natal variable ${l} ===`,
          v.natal,
          `=== transits variable ${l} ===`,
          v.transits,
        ].join('\n');
      });
      await expect(md.join('\n\n')).toMatchFileSnapshot(join(dir, `${c.id}.md`));
    });
});

describe('the cache key of an option set that predates the blocks is unchanged', () => {
  it('is pinned for every case', async () => {
    const keys: Record<string, string> = {};
    for (const c of CASES) {
      install(c.backend);
      keys[c.id] = westernAstrologyProvider.cacheKey(c.input, c.opts);
    }
    await expect(JSON.stringify(keys, null, 2)).toMatchFileSnapshot(
      join(dir, 'cache-keys.payload.txt'),
    );
  });
});

describe('the built-in pack with its two extra-block files, every block off', () => {
  it('gives the payload, the Markdown and the cache key of the three-file pack written before the blocks', () => {
    const five = {
      ...builtinThree,
      ...Object.fromEntries(
        ['lots', 'patterns'].map((f) => [
          `./${f}.yaml`,
          parse(readFileSync(join(packDir, `${f}.yaml`), 'utf8')) as unknown,
        ]),
      ),
    };
    const input = at(birth(51.5));
    const base = { chart_pack: 'western-astrology@1.0.0' };
    for (const off of [
      {},
      { lots: false, patterns: false, parallels: false },
    ] as ProviderOptions[]) {
      install('fake');
      const three = { ...base, ...off, chart_data: builtinThree };
      const all = { ...base, ...off, chart_data: five };
      expect(JSON.stringify(westernFacts(input, all))).toBe(
        JSON.stringify(westernFacts(input, three)),
      );
      expect(westernAstrologyProvider.cacheKey(input, all)).toBe(
        westernAstrologyProvider.cacheKey(input, three),
      );
      const p = westernFacts(input, all);
      for (const l of ['en', 'zh-CN', 'zh-TW'])
        expect(westernAstrologyProvider.render(p, l)).toBe(
          westernAstrologyProvider.render(westernFacts(input, three), l),
        );
    }
  });
});
