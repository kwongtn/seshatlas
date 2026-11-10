// M8.5 A1 (ADR-0093): the reference ("ghost") layer of the Western wheel never reaches a file. No export, print or PNG path has a reference
// input: the request schema refuses one, the scene input of the server has no such field (and a stray one is ignored), and the entry
// points of the web (export, print, the card) never mention it. A ghost needs a caller who passes `reference` to `buildWesternScene`; the
// learners' lab is the only caller.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  CHART_EXPORT_OPTION_KEYS,
  ChartExportBody,
  ChartExportOptions,
  westernAstrologyProvider,
} from '@seshatlas/core';
import { exportStrings, sceneKeys, sceneToSvg } from '@seshatlas/core/chartviz';
import { beforeAll, describe, expect, it } from 'vitest';
import { chartScene, type ExportSceneInput } from './charts-export-scene.js';

const REPO = join(import.meta.dirname, '../../../..');
const read = (path: string) => readFileSync(join(REPO, path), 'utf8');

/** What would carry a reference: a field named so, the ghost helpers, or a ghost key. */
const MENTIONS =
  /\bghost:|GHOST_PREFIX|ghostNodes|ghostDisplacements|\breference\s*[:?=]|\bshowGhost\b/;

// Every file between a request for a picture and the bytes that leave: the route, the scene input, the style sample, the web's export
// dialog and its client, the print view and the person-page card.
const ENTRY_POINTS = [
  'apps/server/src/context/charts-export.ts',
  'apps/server/src/context/charts-export-scene.ts',
  'apps/server/src/context/chart-style-routes.ts',
  'apps/web/src/lib/charts/export.ts',
  'apps/web/src/lib/charts/ChartExportButton.svelte',
  'apps/web/src/lib/charts/print.ts',
  'apps/web/src/lib/charts/print-view.ts',
  'apps/web/src/lib/charts/ChartPrint.svelte',
  'apps/web/src/lib/charts/ChartCard.svelte',
  'apps/web/src/lib/api/binary.ts',
];

let western: Awaited<ReturnType<typeof westernAstrologyProvider.compute>>;
beforeAll(async () => {
  western = await westernAstrologyProvider.compute(
    {
      occurred_at: '2026-11-05T12:00:00+08:00',
      tz: 'Asia/Kuala_Lumpur',
      birth: {
        datetime: '1990-03-15T08:30:00+08:00',
        tz: 'Asia/Shanghai',
        time_known: 'exact',
        calendar: 'solar',
      },
      gender: 'female',
    },
    {},
  );
});

describe('no export, print or PNG path has a reference input', () => {
  it('the request schema refuses a reference, in the body and in the options (both are strict)', () => {
    const body = { chart: 'western', format: 'svg', theme: 'light', header: 'minimal' };
    expect(ChartExportBody.safeParse(body).success).toBe(true);
    expect(ChartExportBody.safeParse({ ...body, reference: { natal: null } }).success).toBe(false);
    expect(ChartExportBody.safeParse({ ...body, options: { reference: {} } }).success).toBe(false);
    expect(ChartExportBody.safeParse({ ...body, options: { ghost: true } }).success).toBe(false);
    expect(ChartExportBody.safeParse({ ...body, format: 'png', reference: {} }).success).toBe(
      false,
    );
    expect(Object.keys(ChartExportOptions.shape)).not.toContain('reference');
    for (const keys of Object.values(CHART_EXPORT_OPTION_KEYS))
      expect(keys.map(String)).not.toContain('reference');
  });

  it('the scene input of the server has no reference, and a stray one changes nothing', () => {
    const input: ExportSceneInput = {
      kind: 'western',
      language: 'en',
      options: {},
      as_of: '2026-11-05',
    };
    const S = exportStrings('en');
    const plain = chartScene(input, { western }, S);
    const stray = chartScene({ ...input, reference: western } as never, { western }, S);
    expect(plain).not.toBeNull();
    expect(stray).not.toBeNull();
    for (const scene of [plain, stray]) {
      expect(scene?.layers.some((l) => l.name === 'ghost')).toBe(false);
      expect(sceneKeys(scene as never).some((k) => k.startsWith('ghost:'))).toBe(false);
    }
    expect(sceneToSvg(stray as never, { mode: 'file', theme: 'light' })).toBe(
      sceneToSvg(plain as never, { mode: 'file', theme: 'light' }),
    );
  });

  it('the files between a request and the bytes never name a reference, a ghost helper or a ghost key', () => {
    for (const file of ENTRY_POINTS) expect(read(file), file).not.toMatch(MENTIONS);
  });

  it('the files are there (a renamed file would make the check above pass for nothing)', () => {
    for (const file of ENTRY_POINTS) expect(read(file).length, file).toBeGreaterThan(200);
  });
});
