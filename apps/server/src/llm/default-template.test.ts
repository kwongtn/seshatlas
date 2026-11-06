// The starting template follows the reading's method (ADR-0041): tarot keeps `tpl.standard-tarot`, every other method
// starts from its own standard template, so the bundle carries that method's notes and its "## Method facts".
// An explicit template id and the template in Settings still win. Nothing draws or casts: every test types it in.
import type { BundleRender, PromptCatalog, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ALL_GRANTABLE, tokenWith } from '../mcp/fixtures-a.js';
import { callTool } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
let token: string;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
  token = (await tokenWith(c, ALL_GRANTABLE)).token;
}, 60_000);
afterAll(() => s.close());

const rune = (key: string, position: string, sequence: number) => ({
  role: 'position',
  position_key: position,
  card_ref: `elder-futhark/${key}`,
  rotation_deg: 0,
  sequence,
});
const make = async (over: Record<string, unknown>) =>
  (await c.ok<ReadingDetail>(c.post('/api/readings', threeCard({ tags: [], ...over })), 201))
    .reading.id;
const preview = (id: string, extra: Record<string, unknown> = {}) =>
  c.ok<BundleRender>(c.post(`/api/readings/${id}/bundle-preview`, extra));

const CASES = [
  {
    method: 'tarot',
    template: 'tpl.standard-tarot',
    text: 'Method: tarot.',
    facts: false,
    reading: () => make({}),
  },
  {
    method: 'lenormand',
    template: 'tpl.standard-lenormand',
    text: 'Method: Lenormand, a combination-based system',
    facts: true,
    reading: () =>
      make({
        method: 'lenormand',
        deck_ref: 'petit-lenormand-36@1.0.0',
        spread_ref: 'lenormand-box-9@1.0.0',
        placements: Array.from({ length: 9 }, (_, i) => ({
          role: 'position',
          position_key: `r${Math.floor(i / 3) + 1}c${(i % 3) + 1}`,
          card_ref: `petit-lenormand-36/${String(i + 1).padStart(2, '0')}`,
          sequence: i + 1,
        })),
      }),
  },
  {
    method: 'runes',
    template: 'tpl.standard-runes',
    text: 'Method: runes (Elder Futhark',
    facts: true,
    reading: () =>
      make({
        method: 'runes',
        deck_ref: 'elder-futhark@1.0.0',
        placements: [rune('fehu', 'p1', 1), rune('gebo', 'p2', 2), rune('othala', 'p3', 3)],
      }),
  },
  {
    method: 'playing-cards',
    template: 'tpl.standard-playing-cards',
    text: 'Method: cartomancy with a standard 52-card deck',
    facts: true,
    reading: () =>
      make({
        method: 'playing-cards',
        deck_ref: 'playing-cards-52@1.0.0',
        placements: ['hearts-a', 'spades-k', 'hearts-9'].map((key, i) => ({
          role: 'position',
          position_key: `p${i + 1}`,
          card_ref: `playing-cards-52/${key}`,
          sequence: i + 1,
        })),
      }),
  },
  {
    method: 'iching',
    template: 'tpl.standard-iching',
    text: 'Method: I Ching (Book of Changes)',
    facts: true,
    reading: () =>
      make({
        method: 'iching',
        deck_ref: null,
        spread_ref: 'iching-cast@1.0.0',
        placements: [],
        question: 'Should I wait?',
        cast: { technique: 'three-coin', lines: [9, 7, 7, 7, 7, 7] },
      }),
  },
] as const;

describe('the starting template follows the method', () => {
  for (const k of CASES)
    it(`${k.method}: ${k.template}, its method notes${k.facts ? ' and the Method facts' : ''}`, async () => {
      const id = await k.reading();
      const r = await preview(id);
      expect(r.prompt_ref.template_id).toBe(k.template);
      expect(r.markdown).toContain(k.text);
      if (k.facts) expect(r.markdown).toContain('## Method facts');
      // Another method's notes are not in it.
      for (const other of CASES.filter((o) => o.method !== k.method))
        expect(r.markdown).not.toContain(other.text);
      // A connected app that names no template starts the same way.
      const viaMcp = await callTool(s.app, token, 'get_context_bundle', { reading_id: id });
      expect(viaMcp.text).toContain(k.text);
    });

  it('lists a standard template for every method, plus the neutral persona and the cast guardrail', async () => {
    const cat = await c.ok<PromptCatalog>(c.get('/api/prompts'));
    const ids = cat.templates.map((t) => t.id);
    for (const k of [...CASES, { template: 'tpl.standard-oracle' }])
      expect(ids).toContain(k.template);
    expect(cat.blocks.map((b) => b.id)).toEqual(
      expect.arrayContaining(['persona.reflective-guide', 'guardrail.no-invented-casts']),
    );
  });

  it('lets the template in Settings and an explicit template id win', async () => {
    const id = await CASES[1].reading();
    const explicit = await preview(id, { template_id: 'tpl.standard-tarot' });
    expect(explicit.prompt_ref.template_id).toBe('tpl.standard-tarot');
    const {
      ics_feed_url: _i,
      updated_at: _u,
      providers: _p,
      ...doc
    } = await c.ok<Record<string, unknown>>(c.get('/api/settings'));
    await c.ok(
      c.put('/api/settings', {
        ...doc,
        bundle_defaults: { template_id: 'tpl.concise-tarot', max_tokens: 8000 },
      }),
    );
    expect((await preview(id)).prompt_ref.template_id).toBe('tpl.concise-tarot');
  });
});
