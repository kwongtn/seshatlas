// MM.5b and MM.5d byte identity at the server layer (SPEC 12.13, the central rule, held to the line of `western-blocks-identity.test.ts`): with no
// block option on, the Vedic payload, its Markdown, the options passed to the provider, the cache key, the prompt variables, the stored
// snapshot and the text for a tool are what they were before the blocks existed. The core proves the payload and the Markdown against files
// recorded before the blocks were built (`vedic-blocks-off.test.ts`); here the server's own parts are held to the same line, and the existing
// `vedic-*.test.ts` files must pass with no expected value changed (one enumerating key list of the picker data gained four keys by design).
// The options and the file hashes enter the cache key only while a block is on. A variable of a block that is off is a missing variable with
// the reason `block_off`; `VEDIC_VARIABLE_KEYS` is still exactly the five of 5a. Sky values are computed on the Swiss backend, not published.
import type { BundleRender, VedicPayload } from '@seshatlas/core';
import {
  getProvider,
  inputHash,
  renderVedicBody,
  VEDIC_BLOCK_VARIABLES,
  VEDIC_VARIABLE_KEYS,
} from '@seshatlas/core';
import { and, eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { contextSnapshots } from '../db/schema.js';
import { chartOptionsFor } from './chart-options.js';
import { CHART_VARIABLES, chartText, chartVariables } from './charts.js';
import {
  ALL_ON,
  BLOCK_KEYS,
  BLOCK_VARIABLES,
  blocksOff,
  blocksOn,
  type Fixture,
  FOOTER,
  openFixture,
  PAYLOAD_KEYS,
  SUBJECT,
  setVedic,
  source,
  vedicEntry,
  WHEN,
} from './vedic-blocks-fixture.js';

let f: Fixture;
beforeAll(async () => {
  f = await openFixture();
}, 90_000);
afterAll(() => f.close());

const vedic = () => {
  const p = getProvider('vedic');
  if (!p) throw new Error('vedic provider');
  return p;
};
const INPUT = { occurred_at: WHEN.at, tz: WHEN.tz, birth: SUBJECT.birth, gender: null };
const opts = (v?: Parameters<typeof source>[0]) => chartOptionsFor(f.s.ctx, 'vedic', source(v));
const key = (v?: Parameters<typeof source>[0]) => inputHash(vedic(), INPUT, opts(v));
const stored = async () =>
  await f.s.ctx.db.rows(
    f.s.ctx.db
      .select()
      .from(contextSnapshots)
      .where(
        and(
          eq(contextSnapshots.owner_type, 'entity'),
          eq(contextSnapshots.owner_id, f.entityId),
          eq(contextSnapshots.provider_id, 'vedic'),
        ),
      ),
  );
const HEADINGS = ['### Divisional charts', '### Ashtakavarga', '### Rule held'];
const BLOCK_OPTION_KEYS = [...BLOCK_KEYS];
const text = (p: unknown) => chartText('vedic', p, 'en', []);

describe('the variables of the provider', () => {
  it('VEDIC_VARIABLE_KEYS is the five of 5a and the blocks are a second list', () => {
    expect([...VEDIC_VARIABLE_KEYS]).toEqual(['grahas', 'lagna', 'houses', 'dasha', 'panchang']);
    expect([...VEDIC_BLOCK_VARIABLES]).toEqual(['vargas', 'ashtakavarga', 'rule_held']);
    expect(CHART_VARIABLES.vedic).toEqual([
      'grahas',
      'lagna',
      'houses',
      'dasha',
      'panchang',
      'vargas',
      'ashtakavarga',
      'rule_held',
      'footer',
    ]);
    // the Western list keeps its own blocks, per group
    expect(CHART_VARIABLES.western).toEqual(
      expect.arrayContaining(['lots', 'patterns', 'parallels', 'fixed_stars']),
    );
    expect(CHART_VARIABLES.western).not.toContain('vargas');
  });
});

describe('with every block off', () => {
  let before: { payload: VedicPayload; text: string; json: string; hash: string | null };
  beforeAll(async () => {
    const e = await vedicEntry(f.c, f.entityId);
    expect(e?.status).toBe('ok');
    const rows = await stored();
    expect(rows).toHaveLength(1);
    before = {
      payload: e?.payload as VedicPayload,
      text: e?.rendered_text?.en ?? '',
      json: JSON.stringify(rows[0]?.payload),
      hash: e?.input_hash ?? null,
    };
  });

  it('the payload has none of the three keys, and `options` and `labels` carry nothing of the blocks', () => {
    const p = before.payload as unknown as Record<string, unknown>;
    for (const k of PAYLOAD_KEYS) expect(p, k).not.toHaveProperty(k);
    expect(Object.keys(p)).toEqual([
      'grahas',
      'lagna',
      'houses',
      'dasha',
      'panchang',
      'library',
      'options',
      'pack',
      'approximate_time',
      'labels',
    ]);
    for (const k of BLOCK_KEYS) expect(before.payload.options, k).not.toHaveProperty(k);
    expect(before.payload.labels).not.toHaveProperty('vargas');
    expect(before.payload.labels).not.toHaveProperty('rule_held');
    expect(before.json).not.toMatch(/"(vargas|ashtakavarga|rule_held)"/);
  });

  it('the Markdown has no section of a block, in any language, and ends with the footer of 5a', () => {
    expect(before.text.trim().endsWith(FOOTER)).toBe(true);
    for (const h of HEADINGS) expect(before.text).not.toContain(h);
    expect(before.text).not.toMatch(/Divisional|Ashtakavarga|Rule held|Navamsa/);
    expect(text(before.payload)).toBe(`${renderVedicBody(before.payload, 'en')}\n\n${FOOTER}`);
    for (const lang of ['zh-CN', 'zh-TW'])
      expect(text0(before.payload, lang), lang).not.toMatch(/分盘|Ashtakavarga|成立的规则/);
  });

  it('the options passed to the provider carry no block key; null, absent and `false` with ids of a set pick all key the same', () => {
    const plain = opts();
    for (const k of BLOCK_OPTION_KEYS) expect(plain, k).not.toHaveProperty(k);
    const off = key({
      vargas: false,
      varga_set: 'dashavarga',
      varga_rules: 'd60-from-aries',
      ashtakavarga: false,
      ashtakavarga_table: 'libraries-form',
      rule_held: false,
      rule_set: 'core',
    });
    expect(off, 'ids saved beside a switch that is off do not move the key').toBe(key());
    expect(key({ varga_set: 'dashavarga' })).toBe(key());
    expect(key({ vargas: undefined, rule_set: null } as never)).toBe(key());
  });

  it('a block that is switched on and off again leaves the stored snapshot, the payload and the text exactly as they were', async () => {
    const page = () => f.c.ok(f.c.get(`/api/entities/${f.entityId}`)); // the owner page (re)writes the stored snapshot
    try {
      await blocksOn(f.c);
      const on = await vedicEntry(f.c, f.entityId);
      expect(on?.input_hash).not.toBe(before.hash);
      for (const h of HEADINGS) expect(on?.rendered_text?.en, h).toContain(h);
      await page();
      expect(JSON.stringify((await stored()).map((r) => r.payload))).toContain('"vargas"');
    } finally {
      await blocksOff(f.c);
    }
    const back = await vedicEntry(f.c, f.entityId);
    expect(back?.input_hash).toBe(before.hash);
    expect(back?.rendered_text?.en).toBe(before.text);
    expect(JSON.stringify(back?.payload)).toBe(JSON.stringify(before.payload));
    await page();
    const rows = await stored();
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows[0]?.payload)).toBe(before.json);
  });

  it('the chart variables of the blocks are missing with the reason `block_off`; the five old ones and the footer are filled', async () => {
    const r = await chartVariables(f.s.ctx, source(), SUBJECT, WHEN, 'en');
    const vars = (r.values.vedic ?? {}) as Record<string, string>;
    for (const k of VEDIC_VARIABLE_KEYS) expect(vars[k], k).toBeTruthy();
    expect(vars.footer).toBe(FOOTER);
    for (const n of BLOCK_VARIABLES) {
      const k = n.replace('vedic.', '');
      expect(vars, n).not.toHaveProperty(k);
      expect(r.reasons[n], n).toBe('block_off');
    }
    // and through the real route, the way the Composer fills a template
    const prev = await f.c.ok<BundleRender>(
      f.c.post(`/api/readings/${f.readingId}/bundle-preview`, {
        template_draft: { blocks: [f.blockId] },
      }),
    );
    for (const n of BLOCK_VARIABLES)
      expect(
        prev.variables.find((x) => x.name === n),
        n,
      ).toMatchObject({
        missing: true,
        reason: 'block_off',
      });
    for (const k of VEDIC_VARIABLE_KEYS)
      expect(prev.variables.find((x) => x.name === `vedic.${k}`)?.missing, k).toBe(false);
  });
});

/** The text in another language (the footer is English in the English render only; this holds the body). */
const text0 = (p: unknown, lang: string) => renderVedicBody(p as never, lang);

describe('with a block on', () => {
  it('each block is its own switch: its section, its variable and its option keys appear alone, in the order of the payload', async () => {
    const want = [
      ['vargas', '### Divisional charts'],
      ['ashtakavarga', '### Ashtakavarga'],
      ['rule_held', '### Rule held'],
    ] as const;
    for (const [on] of want) {
      await setVedic(f.c, { vargas: null, ashtakavarga: null, rule_held: null, [on]: true });
      const e = await vedicEntry(f.c, f.entityId);
      const p = e?.payload as unknown as Record<string, unknown>;
      const t = e?.rendered_text?.en ?? '';
      for (const [k, h] of want) {
        expect(k in p, `${on}: ${k} in the payload`).toBe(k === on);
        expect(t.includes(h), `${on}: ${h} in the text`).toBe(k === on);
      }
      expect(Object.keys(p).slice(0, 7), on).toEqual([
        'grahas',
        'lagna',
        'houses',
        'dasha',
        'panchang',
        on,
        'library',
      ]);
      expect(t.trim().endsWith(FOOTER)).toBe(true);
      // the variable of this block is filled and the others say `block_off`
      const r = await chartVariables(f.s.ctx, source({ [on]: true } as never), SUBJECT, WHEN, 'en');
      for (const n of BLOCK_VARIABLES) {
        const k = n.replace('vedic.', '');
        expect(k in ((r.values.vedic ?? {}) as object), `${on}: ${n} filled`).toBe(k === on);
        expect(r.reasons[n], `${on}: ${n}`).toBe(k === on ? undefined : 'block_off');
      }
    }
    await blocksOff(f.c);
  });

  it('all three on: the order of the sections is the order of the payload, between the panchang and the pack line, and the text for a tool carries them', async () => {
    await blocksOn(f.c);
    const e = await vedicEntry(f.c, f.entityId);
    const p = e?.payload as unknown as Record<string, unknown>;
    expect(Object.keys(p).slice(5, 9)).toEqual(['vargas', 'ashtakavarga', 'rule_held', 'library']);
    const t = e?.rendered_text?.en ?? '';
    const at = [...HEADINGS, '### Panchang', 'Pack:'].map((h) => t.indexOf(h));
    expect(
      at.every((i) => i >= 0),
      JSON.stringify(at),
    ).toBe(true);
    expect(at[3]).toBeLessThan(at[0] as number); // the panchang comes first
    expect([at[0], at[1], at[2]]).toEqual([...(at.slice(0, 3) as number[])].sort((a, b) => a - b));
    expect(at[2]).toBeLessThan(at[4] as number); // then the pack line
    expect(text(e?.payload)).toBe(`${renderVedicBody(e?.payload as never, 'en')}\n\n${FOOTER}`);
    await blocksOff(f.c);
  });
});

describe('the cache key', () => {
  const ON = { vargas: true, ashtakavarga: true, rule_held: true } as const;

  it('moves with each switch, each id and each file hash only while its block is on', () => {
    const off = key();
    for (const k of ['vargas', 'ashtakavarga', 'rule_held'] as const)
      expect(key({ [k]: true }), k).not.toBe(off);
    expect(
      new Set(['vargas', 'ashtakavarga', 'rule_held'].map((k) => key({ [k]: true } as never))).size,
    ).toBe(3);
    // an id changes the key of its own block and of no other
    expect(key({ vargas: true, varga_set: 'dashavarga' })).not.toBe(key({ vargas: true }));
    expect(key({ vargas: true, varga_rules: 'd60-from-aries' })).not.toBe(key({ vargas: true }));
    expect(key({ ashtakavarga: true, ashtakavarga_table: 'libraries-form' })).not.toBe(
      key({ ashtakavarga: true }),
    );
    expect(key({ rule_held: true, rule_set: 'wide' })).not.toBe(key({ rule_held: true }));
    expect(key({ ashtakavarga: true, varga_set: 'dashavarga', rule_set: 'wide' })).toBe(
      key({ ashtakavarga: true }),
    );
    expect(key({ vargas: true, ashtakavarga_table: 'libraries-form', rule_set: 'wide' })).toBe(
      key({ vargas: true }),
    );
    // an id the pack names as its default is the same chart as no id, and not a reason for another key
    expect(key({ ...ON, varga_set: 'shodasavarga', varga_rules: 'bphs' })).toBe(key(ON));
    expect(key({ ...ON, ashtakavarga_table: 'pvr-form', rule_set: 'with-2' })).toBe(key(ON));
  });

  it('moves with the hash of a file only while its block is on', () => {
    const base = opts({ ...ON });
    const data = structuredClone(base.chart_data) as Record<string, Record<string, unknown>>;
    const change = (file: string, edit: (d: Record<string, unknown>) => void) => {
      const k = Object.keys(data).find((x) => x.endsWith(file));
      if (!k) throw new Error(file);
      edit(data[k] as Record<string, unknown>);
    };
    change('vargas.yaml', (d) => {
      const [first] = d.sets as { source: string }[];
      if (first) first.source += ' (edited)';
    });
    const hash = (o: object) => inputHash(vedic(), INPUT, { ...base, chart_data: data, ...o });
    const same = (o: object) => inputHash(vedic(), INPUT, { ...base, ...o });
    // switched off, a changed vargas file moves nothing (the seven files are the pack hash and are untouched)
    expect(hash({ vargas: false, ashtakavarga: false, rule_held: false })).toBe(
      same({ vargas: false, ashtakavarga: false, rule_held: false }),
    );
    expect(hash({ vargas: false })).toBe(same({ vargas: false }));
    // switched on, it moves the key; the Ashtakavarga block alone does not read the vargas file
    expect(hash({})).not.toBe(same({}));
    expect(hash({ vargas: false })).toBe(same({ vargas: false }));
  });

  it('`withhold_place` is in the key only when true, with the blocks on as with them off', () => {
    const o = opts(ON);
    const k = (x: object) => inputHash(vedic(), INPUT, { ...o, ...x });
    expect(k({ withhold_place: false })).toBe(k({}));
    expect(k({ withhold_place: true })).not.toBe(k({}));
  });
});

describe('the settings keys the web reads', () => {
  it('ALL_ON names exactly the three switches', () => {
    expect(Object.keys(ALL_ON)).toEqual(['vargas', 'ashtakavarga', 'rule_held']);
    expect(BLOCK_KEYS).toHaveLength(7);
  });
});
