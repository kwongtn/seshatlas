// Test fixtures of the cycles family (MM.D): a real core payload of the Mesoamerican chart (the built-in pack, computed here, not a
// published value; the Long Count 13.0.0.0.0 of 2012-12-21 is the SMITHSONIAN NMAI fixture of SPEC 12.9) as the server sends it. The Feng
// Shui payloads are the static fixtures of `test-fixtures.ts`.
import { join } from 'node:path';
import {
  type MesoamericanPayload,
  mesoamericanProvider,
  type ProviderOptions,
  parsePack,
} from '@seshatlas/core';
import { readPackDir } from '@seshatlas/core/node';
import { ASOF, ok } from './test-fixtures.js';

const PACK = join(
  import.meta.dirname,
  '../../../../../packages/packs/methods/mesoamerican-default',
);

let loaded: { chartData: ProviderOptions['chart_data']; chartPack: string } | undefined;
async function pack() {
  if (loaded) return loaded;
  const parsed = parsePack(await readPackDir(PACK));
  if (!parsed.ok) throw new Error('the built-in Mesoamerican pack did not load');
  const m = parsed.packs.find((p) => p.kind === 'method');
  if (m?.kind !== 'method') throw new Error('no method pack');
  loaded = { chartData: m.data, chartPack: `${m.manifest.id}@${m.manifest.version}` };
  return loaded;
}

/** The stored payload (JSON) of a birth on `day`, as the server sends it. */
export async function mesoamericanPayloadOf(
  day: string,
  opts: ProviderOptions = {},
): Promise<MesoamericanPayload> {
  const { chartData, chartPack } = await pack();
  const p = await mesoamericanProvider.compute(
    {
      occurred_at: `${ASOF}T12:00:00+08:00`,
      tz: 'Asia/Kuala_Lumpur',
      birth: {
        datetime: `${day}T12:00:00+08:00`,
        tz: 'Asia/Kuala_Lumpur',
        time_known: 'date_only',
        calendar: 'solar',
      },
    },
    { chart_data: chartData, chart_pack: chartPack, ...opts },
  );
  return JSON.parse(JSON.stringify(p));
}

/** The chart entry the server sends for that payload. */
export function mesoamericanEntryOf(payload: MesoamericanPayload) {
  return {
    ...ok('mesoamerican'),
    provider_version: '1',
    input_hash: 'hash',
    payload,
    rendered_text: Object.fromEntries(
      (['zh-CN', 'zh-TW', 'en'] as const).map((l) => [l, mesoamericanProvider.render(payload, l)]),
    ),
  };
}
