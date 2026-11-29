// The data layer of the diagram packs on the chart page (CP phase 3): the list, one pack's files compiled once for each checksum, and a pack that
// is gone, unreadable or cannot be fetched as a STATE (never a thrown error), and read once for each page load.
import { AppError, type DiagramPackFiles } from '@seshatlas/core';
import { waitFor } from '@testing-library/svelte';
import { beforeEach, describe, expect, it } from 'vitest';
import { installFakeApi } from '../../test/fake-api.js';
import { settings } from '../../test/fixtures.js';
import { settings as settingsStore } from '../settings.svelte.js';
import { chosenKinds, diagramPacks, refOf } from './diagram-packs.svelte.js';
import { diagramHandlers, exampleText, kindOfPack, packFiles } from './diagram-test-fixtures.js';

const ONE = 'GET /api/chart-diagrams/:ref' as const;
const LIST = 'GET /api/chart-diagrams' as const;

beforeEach(() => {
  settingsStore.reset();
  diagramPacks.reset();
});

/** Reads the state of the pack that draws `p`'s kind, once the list has come. */
async function stateOf(p: DiagramPackFiles) {
  const found = await waitFor(() => {
    const f = diagramPacks.kindOf(kindOfPack(p));
    expect(f).toBeDefined();
    return f as NonNullable<typeof f>;
  });
  return waitFor(() => {
    const s = diagramPacks.stateOf(found.summary);
    expect(s.status).not.toBe('loading');
    return s;
  });
}

describe('the person’s choice', () => {
  it('is the kinds of the settings group, in order, and none when the group is absent', async () => {
    installFakeApi({
      'GET /api/settings': () =>
        settings({ chart_diagrams: { kinds: ['pack:b-pack/one', 'pack:a-pack/two'] } }),
    });
    expect(chosenKinds()).toEqual([]);
    await settingsStore.load(true);
    expect(chosenKinds()).toEqual(['pack:b-pack/one', 'pack:a-pack/two']);
    settingsStore.reset();
    installFakeApi({ 'GET /api/settings': () => settings() });
    await settingsStore.load(true);
    expect(chosenKinds()).toEqual([]);
  });
});

describe('a pack', () => {
  it('is fetched by its ref, compiled and ready; the list is asked once and the pack once however often they are read', async () => {
    const p = packFiles('maya-numerals');
    const api = installFakeApi(diagramHandlers([p]));
    const s = await stateOf(p);
    expect(s.status).toBe('ready');
    if (s.status !== 'ready') throw new Error('not ready');
    expect(s.pack.provider).toBe('mesoamerican');
    expect(s.hash).toBe(p.hash);
    for (let i = 0; i < 5; i++) diagramPacks.stateOf(p.summary);
    expect(api.callsTo(LIST)).toHaveLength(1);
    expect(api.callsTo(ONE)).toHaveLength(1);
    const asked = api.callsTo(ONE)[0]?.input as { params: { ref: string } } | undefined;
    expect(asked?.params.ref).toBe(refOf(p.summary));
  });

  it('is compiled once for each checksum: the same files under another ref give the same compiled pack', async () => {
    const a = packFiles('maya-numerals');
    const b: DiagramPackFiles = { ...a, summary: { ...a.summary, id: 'another-id' } };
    installFakeApi(diagramHandlers([a, b]));
    const sa = await stateOf(a);
    // `kindOfPack(b)` is the kind of the first pack with that id: ask by summary, as a figure does.
    const sb = await waitFor(() => {
      const s = diagramPacks.stateOf(b.summary);
      expect(s.status).toBe('ready');
      return s;
    });
    expect(sa.status === 'ready' && sb.status === 'ready' && sa.pack === sb.pack).toBe(true);
  });

  it('is `gone` for a pack the server no longer has (404), and says so without throwing', async () => {
    const p = packFiles('feng-shui-compass');
    installFakeApi(diagramHandlers([p], [p.summary.id]));
    expect((await stateOf(p)).status).toBe('gone');
  });

  it('is `failed` for an answer that is not a pack (a failure of the server or the network), and is not asked again and again', async () => {
    const p = packFiles('feng-shui-compass');
    const api = installFakeApi({
      [LIST]: () => ({ items: [p.summary] }),
      [ONE]: () => {
        throw new AppError('INTERNAL');
      },
    });
    expect((await stateOf(p)).status).toBe('failed');
    for (let i = 0; i < 5; i++) diagramPacks.stateOf(p.summary);
    await new Promise((r) => setTimeout(r, 20));
    expect(api.callsTo(ONE)).toHaveLength(1);
  });

  it.each([
    [
      'a grammar release this build does not know',
      (t: string) => t.replace('seshatlas/diagram/v1', 'seshatlas/diagram/v9'),
    ],
    ['a key the grammar does not have', (t: string) => `${t}\nunknown_key: 1\n`],
    ['a file that is not YAML', () => 'a: [unclosed'],
  ] as const)('is `invalid` for %s', async (_what, damage) => {
    const good = packFiles('feng-shui-compass');
    const files = { ...exampleText('feng-shui-compass') };
    files['./diagram.yaml'] = damage(files['./diagram.yaml'] as string);
    installFakeApi(diagramHandlers([{ ...good, files }]));
    expect((await stateOf(good)).status).toBe('invalid');
  });

  it('is `invalid` for a file that is neither YAML nor JSON (the reader refuses it)', async () => {
    const good = packFiles('feng-shui-compass');
    const files = { ...exampleText('feng-shui-compass'), './art.svg': '<svg/>' };
    installFakeApi(diagramHandlers([{ ...good, files }]));
    expect((await stateOf(good)).status).toBe('invalid');
  });

  it('has no kind for a list that does not hold it (the list is read, no pack is)', async () => {
    const p = packFiles('maya-numerals');
    const api = installFakeApi(diagramHandlers([]));
    await waitFor(() => expect(diagramPacks.list).toBe('ready'));
    expect(diagramPacks.kindOf(kindOfPack(p))).toBeUndefined();
    expect(api.callsTo(ONE)).toHaveLength(0);
  });

  it('says the list failed when it cannot be had', async () => {
    installFakeApi({
      [LIST]: () => {
        throw new AppError('INTERNAL');
      },
    });
    diagramPacks.kindOf('pack:x-pack/y');
    await waitFor(() => expect(diagramPacks.list).toBe('failed'));
  });
});
