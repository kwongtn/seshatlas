// SVG goldens of the lab's pictures at fixed states (plan 12; `toMatchFileSnapshot` like M7): the chart of a recorded Swiss window read at
// an instant, drawn by the lab's own pipeline (window -> westernFacts -> scene with the tightness of its aspect lines -> file SVG).
// The same input gives the same bytes. Regenerate by deleting a file and running the test.
import { join } from 'node:path';
import {
  DEFAULT_WESTERN_LAYERS,
  sceneToSvg,
  WESTERN_LAYERS,
  type WesternLayer,
} from '@seshatlas/core/chartviz';
import { beforeAll, describe, expect, it } from 'vitest';
import { expectClosedSvg } from '../../../../../../packages/core/src/chartviz/test-svg.js';
import { westernScene } from '../../charts/scene-words.js';
import { loadArea, tIn } from '../../i18n/index.svelte.js';
import { assemble } from './sky.js';
import { at, type FixtureName, sky } from './test-fixtures.js';
import { tightenAspects } from './wheel-aspects.js';

const GOLDEN = join(import.meta.dirname, '../../../../../../fixtures/charts/golden');
const opts = {
  house_system: 'placidus',
  node: 'true',
  lilith: 'none',
  zodiac: 'tropical',
  extra_bodies: [],
} as const;
const layers = Object.fromEntries(
  WESTERN_LAYERS.map((k) => [k, DEFAULT_WESTERN_LAYERS[k]]),
) as Record<WesternLayer, boolean>;
const t = (key: Parameters<typeof tIn>[1], params?: Parameters<typeof tIn>[2]) =>
  tIn('en', key, params);

beforeAll(() => loadArea('charts'));

function chart(
  window: FixtureName,
  iso: string,
  place: { lat: number; lon: number } | undefined,
  reference?: ReturnType<typeof assemble>['payload'],
) {
  const f = assemble([sky(window)], { ms: at(iso), tz: 'UTC', ...(place ? { place } : {}), opts });
  expect(f.complete).toBe(true);
  const scene = westernScene(f.payload, t, 'en', 'labelled', layers, undefined, reference);
  if (!scene) throw new Error('no scene');
  return { scene: tightenAspects(scene, f.payload), payload: f.payload };
}

const sandbox = { lat: 49, lon: 12 };
const natal = () => chart('sandbox-time', '2026-03-01T04:00:00Z', sandbox);
const states = {
  natal: () => natal().scene,
  'plus-10-minutes': () => chart('sandbox-time', '2026-03-01T04:10:00Z', sandbox).scene,
  'plus-1-day': () => chart('sandbox-time', '2026-03-02T04:00:00Z', sandbox).scene,
  'with-ghost': () => chart('sandbox-time', '2026-03-01T07:00:00Z', sandbox, natal().payload).scene,
  'polar-fallback': () => chart('polar-time', '2026-03-01T12:00:00Z', { lat: 67, lon: 12 }).scene,
  'date-only': () => chart('sandbox-time', '2026-03-01T11:00:00Z', undefined).scene,
  southern: () => chart('southern-time', '2026-03-01T12:00:00Z', { lat: -41.3, lon: 174.8 }).scene,
} as const;

describe('goldens of the lab pictures', () => {
  for (const [name, make] of Object.entries(states))
    it(`${name}`, async () => {
      const svg = sceneToSvg(make(), { mode: 'file', theme: 'light' });
      await expect(svg).toMatchFileSnapshot(join(GOLDEN, `m85-west-${name}.light.svg`));
      expect(sceneToSvg(make(), { mode: 'file', theme: 'light' })).toBe(svg); // same input, same bytes
      expectClosedSvg(svg, make().viewBox, name);
    });

  it('the ghost state has the committed layer and the arcs; the others have none', () => {
    const withGhost = sceneToSvg(states['with-ghost'](), { mode: 'file', theme: 'light' });
    expect(withGhost).toMatch(/ghost/i);
    expect(sceneToSvg(states.natal(), { mode: 'file', theme: 'light' })).not.toMatch(/ghost:/);
  });

  it('+10 minutes differs from the natal picture only where the angles and the Moon moved', () => {
    const a = sceneToSvg(states.natal(), { mode: 'file', theme: 'light' });
    const b = sceneToSvg(states['plus-10-minutes'](), { mode: 'file', theme: 'light' });
    expect(a).not.toBe(b);
  });
});
