// Byte identity (SPEC §12.13, MM.5b and MM.5d): with every block off, the Vedic payload, its Markdown in en, zh-CN and zh-TW, its prompt
// variables and its cache key are exactly what they were before the blocks existed. The expected files were written from the code BEFORE
// the blocks were built (`fixtures/providers/golden/vedic-blocks-off/`; the payloads are `.payload.txt` so that Biome does not reformat
// them); a change to one of them is a break of that contract, not a snapshot to refresh: never re-record them with `-u`.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import type { EntityBirth } from '../domain/entity.js';
import { parseVedicData } from './chart-data-vedic.js';
import { setEphemerisBackend } from './ephemeris.js';
import { vedicProvider } from './registry.js';
import type { ProviderInput, ProviderOptions } from './types.js';
import { vedicFacts } from './vedic.js';
import { ASHTAKAVARGA_YAML, RULES_YAML, VARGAS_YAML } from './vedic-blocks-test-util.js';
import { vedicVariables } from './vedic-render.js';
import { birthOf, probeBackend, probeInput, vedicFiles } from './vedic-test-util.js';

afterEach(() => setEphemerisBackend(null));

const dir = join(import.meta.dirname, '../../../../fixtures/providers/golden/vedic-blocks-off');
let files: Record<string, Record<string, unknown>>;
beforeAll(() => {
  files = vedicFiles();
});

type Case = { id: string; input: ProviderInput; opts: ProviderOptions };
const REF = 'vedic-default@1.0.0';
const cases = (): Case[] => {
  const base = { chart_data: files, chart_pack: REF };
  const later = probeInput(birthOf(), '2026-11-26T09:00:00+08:00');
  const summer = (over: Partial<EntityBirth> = {}) =>
    probeInput(
      birthOf({ datetime: '2005-06-21T04:30:00+05:30', ...over }),
      '2005-06-21T04:30:00+05:30',
    );
  return [
    { id: 'probe', input: probeInput(), opts: base },
    { id: 'probe-no-place', input: probeInput(birthOf({ location: undefined })), opts: base },
    { id: 'probe-withhold-place', input: probeInput(), opts: { ...base, withhold_place: true } },
    {
      id: 'probe-approximate-time',
      input: probeInput(birthOf({ time_known: 'approximate' })),
      opts: base,
    },
    {
      id: 'probe-mean-node-equal-houses',
      input: probeInput(),
      opts: { ...base, node: 'mean', house_system: 'equal' },
    },
    {
      id: 'probe-yogini-midnight-level-5',
      input: probeInput(),
      opts: { ...base, school: 'yogini', day_begins: 'midnight', dasha_levels: 5 },
    },
    {
      id: 'probe-fagan-bradley-julian-year',
      input: probeInput(),
      opts: { ...base, ayanamsa: 'fagan-bradley', year_length: 'julian', dasha_levels: 2 },
    },
    { id: 'probe-later-as-of', input: later, opts: base },
    { id: 'summer-day', input: summer(), opts: base },
    {
      id: 'polar-no-sunrise',
      input: summer({ location: { lat: 69.65, lon: 18.96 } }),
      opts: base,
    },
    {
      id: 'summer-other-pack-ref',
      input: summer(),
      opts: { ...base, chart_pack: 'my-vedic@2.0.0' },
    },
  ];
};

describe('every block off: the payload, the Markdown and the variables are the ones written before the blocks existed', () => {
  for (const id of cases().map((c) => c.id))
    it(id, async () => {
      const c = cases().find((x) => x.id === id) as Case;
      setEphemerisBackend(probeBackend());
      const p = vedicFacts(c.input, c.opts);
      // SPEC 12.13 (R-5a2): `labels.nakshatra` now holds all 27 names, where the files, recorded before, hold the 7 or 8 the
      // payload used. The files stay as recorded (never `-u`): this test takes that one key out of the live payload and out of
      // the recorded text and holds every other byte of the payload to the file; the key itself is held just below.
      const recorded = readFileSync(join(dir, `${c.id}.payload.txt`), 'utf8');
      const old = JSON.parse(recorded) as { labels: { nakshatra: Record<string, string> } };
      expect(JSON.stringify(old, null, 2), 'the recorded file is its own JSON text').toBe(recorded);
      const { nakshatra: liveNakshatra, ...liveLabels } = p.labels;
      const { nakshatra: oldNakshatra, ...oldLabels } = old.labels;
      expect(JSON.stringify({ ...p, labels: liveLabels }, null, 2)).toBe(
        JSON.stringify({ ...old, labels: oldLabels }, null, 2),
      );
      // the 27 names of the pack in the order of the circle, which hold every key and name the recorded payload used
      const table = parseVedicData(files).data?.nakshatras.nakshatras ?? [];
      expect(Object.entries(liveNakshatra)).toEqual(table.map((x) => [x.id, x.latin]));
      expect(Object.keys(liveNakshatra)).toHaveLength(27);
      for (const [k, v] of Object.entries(oldNakshatra)) expect(liveNakshatra[k], k).toBe(v);
      const md = ['en', 'zh-CN', 'zh-TW'].map((l) =>
        [
          `=== render ${l} ===`,
          vedicProvider.render(p, l),
          `=== variables ${l} ===`,
          JSON.stringify(vedicVariables(p, l), null, 2),
        ].join('\n'),
      );
      await expect(md.join('\n\n')).toMatchFileSnapshot(join(dir, `${c.id}.md`));
    });
});

describe('the cache key of an option set that predates the blocks is unchanged', () => {
  it('is pinned for every case', async () => {
    const keys: Record<string, string> = {};
    for (const c of cases()) {
      setEphemerisBackend(probeBackend());
      keys[c.id] = vedicProvider.cacheKey(c.input, c.opts);
    }
    await expect(JSON.stringify(keys, null, 2)).toMatchFileSnapshot(
      join(dir, 'cache-keys.payload.txt'),
    );
  });
});

describe('the recorded files are the ones that were recorded', () => {
  it('match the sha256 manifest written with them (a snapshot refreshed with -u fails here)', () => {
    const lines = readFileSync(join(dir, 'SHA256SUMS'), 'utf8').trim().split('\n');
    expect(lines).toHaveLength(23);
    for (const line of lines) {
      const [sum, name] = line.split('  ') as [string, string];
      expect(
        createHash('sha256')
          .update(readFileSync(join(dir, name)))
          .digest('hex'),
        name,
      ).toBe(sum);
    }
  });
});

describe('the pack with its three block files, every block off', () => {
  it('gives the payload, the Markdown, the variables and the cache key of the seven-file pack, option unset or false', () => {
    const three = {
      './vargas.yaml': parse(VARGAS_YAML),
      './ashtakavarga.yaml': parse(ASHTAKAVARGA_YAML),
      './rules.yaml': parse(RULES_YAML),
    };
    for (const c of cases())
      for (const off of [{}, { vargas: false, ashtakavarga: false, rule_held: false }]) {
        setEphemerisBackend(probeBackend());
        const a = { ...c.opts, ...off };
        const b = { ...a, chart_data: { ...files, ...three } };
        const pa = vedicFacts(c.input, a);
        const pb = vedicFacts(c.input, b);
        expect(JSON.stringify(pb), c.id).toBe(JSON.stringify(pa));
        expect(vedicProvider.cacheKey(c.input, b), c.id).toBe(vedicProvider.cacheKey(c.input, a));
        for (const l of ['en', 'zh-CN', 'zh-TW']) {
          expect(vedicProvider.render(pb, l)).toBe(vedicProvider.render(pa, l));
          expect(vedicVariables(pb, l)).toEqual(vedicVariables(pa, l));
        }
      }
  });
});
