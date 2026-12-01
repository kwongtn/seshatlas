// The pure parts of the Human Design centres picture (MM.D, wave 4): the marks (nine centres, then 36 channels, the order of the two tables),
// their hit shapes and tooltip boxes, where an arrow key leads, the picture the Save dialog greys out, and the scene the page draws (only the
// drawn state is one). No DOM. The payload is the Brussels 1992 vector of the tab (computed, not a published value).
import {
  HD_CENTRE_COUNT,
  HD_CHANNEL_CENTRES,
  HD_CHANNEL_GAP,
  HD_CHANNEL_IDS,
  HD_FRAME,
  hdCentrePoint,
  hdChannelLine,
  humanDesignCentresOf,
  walkNodes,
} from '@seshatlas/core/chartviz';
import { describe, expect, it } from 'vitest';
import {
  hdCentreKey,
  hdChannelKey,
  hdMarks,
  hdMissing,
  hdNavigate,
} from './human-design-figure.js';
import { humanDesignCentresScene } from './scene-words.js';
import { humanDesignPayloadFixture } from './test-fixtures.js';

const drawn = () => {
  const input = humanDesignCentresOf(humanDesignPayloadFixture(), 'en');
  const scene = humanDesignCentresScene(input, 'en', 'labelled');
  if (!scene) throw new Error('not drawn');
  return scene;
};

describe('the marks', () => {
  it('are the nine centres and then the 36 channels, each labelled with the title of its group', () => {
    const { specs, keys } = hdMarks(drawn());
    expect(keys).toEqual([
      ...Array.from({ length: HD_CENTRE_COUNT }, (_, i) => hdCentreKey(i + 1)),
      ...HD_CHANNEL_IDS.map(hdChannelKey),
    ]);
    expect(keys).toHaveLength(45);
    expect(specs[0]?.label).toBe('Centre 1, Defined');
    expect(specs[3]?.label).toBe('Centre 4, Not defined');
    expect(specs.find((s) => s.key === 'hd.channel.11-56')?.label).toBe('Channel 11-56, Defined');
    expect(specs.find((s) => s.key === 'hd.channel.1-8')?.label).toBe('Channel 1-8, Not defined');
    const titles = new Map<string, string>();
    for (const n of walkNodes(drawn().layers)) if (n.type === 'g') titles.set(n.key, n.title ?? '');
    for (const s of specs) expect(s.label, s.key).toBe(titles.get(s.key));
  });

  it('give a centre the box and the circle of its place on the ring, and a channel its own line and a box at the middle', () => {
    const { specs } = hdMarks(drawn());
    for (let n = 1; n <= HD_CENTRE_COUNT; n++) {
      const spec = specs.find((s) => s.key === hdCentreKey(n));
      const c = hdCentrePoint(n);
      const R = HD_FRAME.centre;
      expect(spec?.box).toEqual({ x: c.x - R, y: c.y - R, w: 2 * R, h: 2 * R });
      expect(spec?.shape?.kind).toBe('path');
      const d = spec?.shape?.kind === 'path' ? spec.shape.d : '';
      expect(d).toMatch(
        /^M [\d.]+ [\d.]+ A 32 32 0 1 0 [\d.]+ [\d.]+ A 32 32 0 1 0 [\d.]+ [\d.]+ Z$/,
      );
      expect(d.startsWith(`M ${Math.round((c.x - R) * 100) / 100} ${c.y} A`)).toBe(true);
    }
    for (const id of HD_CHANNEL_IDS) {
      const spec = specs.find((s) => s.key === hdChannelKey(id));
      const line = hdChannelLine(id);
      if (spec?.shape?.kind !== 'line' || !line) throw new Error(id);
      const [a, b] = line.ends;
      expect([spec.shape.x1, spec.shape.y1, spec.shape.x2, spec.shape.y2]).toEqual([
        a.x,
        a.y,
        b.x,
        b.y,
      ]);
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      expect(spec.box).toEqual({ x: mx - 12, y: my - 12, w: 24, h: 24 });
    }
  });

  it('hit the channels that join the same two centres in lanes of their own: the width of a hit is less than the gap between them', () => {
    const { specs } = hdMarks(drawn());
    const width = (id: string) => {
      const s = specs.find((x) => x.key === hdChannelKey(id));
      return s?.shape?.kind === 'line' ? (s.shape.width ?? 0) : 0;
    };
    const same = HD_CHANNEL_IDS.filter((id) => {
      const [a, b] = HD_CHANNEL_CENTRES[id] ?? [];
      return HD_CHANNEL_IDS.some((o) => {
        const [c, d] = HD_CHANNEL_CENTRES[o] ?? [];
        return (
          o !== id &&
          Math.min(a ?? 0, b ?? 0) === Math.min(c ?? 0, d ?? 0) &&
          Math.max(a ?? 0, b ?? 0) === Math.max(c ?? 0, d ?? 0)
        );
      });
    });
    expect(same.length).toBeGreaterThan(4);
    for (const id of same) expect(width(id), id).toBeLessThan(HD_CHANNEL_GAP);
  });
});

describe('the arrow keys', () => {
  const { keys } = hdMarks(drawn());
  const go = hdNavigate(keys);
  it('lead to the next mark with Right and Down, the one before with Left and Up, and stay at an end', () => {
    expect(go('hd.centre.1', 'Right')).toBe('hd.centre.2');
    expect(go('hd.centre.1', 'Down')).toBe('hd.centre.2');
    expect(go('hd.centre.2', 'Left')).toBe('hd.centre.1');
    expect(go('hd.centre.2', 'Up')).toBe('hd.centre.1');
    expect(go('hd.centre.1', 'Left')).toBe('hd.centre.1');
    expect(go('hd.centre.9', 'Right')).toBe('hd.channel.1-8');
    expect(go('hd.channel.1-8', 'Left')).toBe('hd.centre.9');
    expect(go('hd.channel.47-64', 'Down')).toBe('hd.channel.47-64');
  });
  it('lead to the first mark with Home and the last with End, and keep a key it does not know', () => {
    expect(go('hd.channel.10-20', 'Home')).toBe('hd.centre.1');
    expect(go('hd.centre.5', 'End')).toBe('hd.channel.47-64');
    expect(go('hd.nothing', 'Right')).toBe('hd.nothing');
  });
});

describe('the picture the dialog greys out', () => {
  const p = humanDesignPayloadFixture();
  it('is none for a chart of the standard pack, and the picture for another pack, another hash or an id the standard tables lack', () => {
    expect(hdMissing(p)).toEqual([]);
    expect(hdMissing({ ...p, pack: { ...p.pack, pack: 'mine@1.0.0' } })).toEqual([
      'human-design-centres',
    ]);
    expect(hdMissing({ ...p, pack: { ...p.pack, hash: '0000' } })).toEqual([
      'human-design-centres',
    ]);
    expect(hdMissing({ ...p, channels: [...p.channels, '1-2'] })).toEqual(['human-design-centres']);
    expect(hdMissing({ ...p, centres: [...p.centres, 'centre-10'] })).toEqual([
      'human-design-centres',
    ]);
  });
  it('is none for a value that is not a chart: the server answers it', () => {
    expect(hdMissing(null)).toEqual([]);
  });
});

describe('the scene of the page', () => {
  const input = humanDesignCentresOf(humanDesignPayloadFixture(), 'en');
  it.each(['glyphs', 'labelled', 'full'] as const)('is drawn at the detail %s', (density) => {
    const scene = humanDesignCentresScene(input, 'en', density);
    expect(scene?.density).toBe(density);
    expect(scene?.layers.map((l) => l.name)).toContain('grid');
  });
  it('is not one for the typed state, which the figure shows as a sentence, nor for no input', () => {
    expect(humanDesignCentresScene({ status: 'pack_not_standard' }, 'en', 'labelled')).toBeNull();
    expect(humanDesignCentresScene(null, 'en', 'labelled')).toBeNull();
  });
  it('is null, not a half picture, for an input core refuses', () => {
    expect(
      humanDesignCentresScene({ status: 'ok', centres: [10], channels: [] }, 'en', 'labelled'),
    ).toBeNull();
  });
});
