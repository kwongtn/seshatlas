// M6 independent review: the chart egress gates under the profiles and options the matrix of ADR-0047 does not list.
import type { BundleRender, EntityView, ReadingDetail } from '@seshatlas/core';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ALL_SCOPES, callTool, localToken } from '../mcp/testing.js';
import { type TestClient, type TestServer, testServer, threeCard } from '../test/harness.js';

let s: TestServer;
let c: TestClient;
beforeAll(async () => {
  s = await testServer();
  c = s.client;
  await c.setup();
}, 60_000);
afterAll(() => s.close());

const BORN = {
  calendar: 'solar',
  datetime: '2000-08-16T04:00:00+08:00',
  tz: 'Asia/Kuala_Lumpur',
  time_known: 'exact',
};
const FACT = '木三局'; // the 五行局 of that birth: only a chart says it
const READ_DAY = '2026-10-31'; // the reading's own date

async function options(o: Record<string, unknown>) {
  const cur = await c.ok<Record<string, unknown> & { redaction_options: object }>(
    c.get('/api/settings'),
  );
  const { ics_feed_url: _i, updated_at: _u, providers: _p, ...doc } = cur;
  await c.ok(
    c.put('/api/settings', { ...doc, redaction_options: { ...cur.redaction_options, ...o } }),
  );
}
async function readingFor(name: string) {
  const e = await c.ok<EntityView>(
    c.post('/api/entities', { type: 'person', name, gender: 'female', birth: BORN }),
    201,
  );
  const r = await c.ok<ReadingDetail>(
    c.post('/api/readings', threeCard({ tags: [], querent: { type: 'entity', id: e.id } })),
    201,
  );
  return { entity: e, reading: r.reading.id };
}
const preview = (id: string, body: Record<string, unknown>) =>
  c.post(`/api/readings/${id}/bundle-preview`, {
    template_draft: { blocks: ['context.ziwei'] },
    ...body,
  });

describe('keep_birth_data does not apply to strip (the redactor drops birth data there whatever the option says)', () => {
  it('bundle: strip + keep_birth_data shows no chart, no variable', async () => {
    const { reading } = await readingFor('Sera Strip');
    await options({ keep_birth_data: true });
    try {
      const b = await c.ok<BundleRender>(
        preview(reading, { redaction_profile: 'strip', toggles: { charts: true } }),
      );
      expect(b.markdown).not.toContain(FACT);
      expect(b.markdown).not.toContain('庚辰');
      expect(b.markdown).not.toContain('2000-08-16');
      const v = await c.ok<BundleRender>(
        preview(reading, { redaction_profile: 'pseudonymize', toggles: { charts: true } }),
      );
      expect(v.markdown).toContain(FACT); // the option still works where it is defined
    } finally {
      await options({ keep_birth_data: false });
    }
  });

  it('MCP get_entity_chart: strip + keep_birth_data is unavailable', async () => {
    const { entity } = await readingFor('Marta Mcp');
    await options({ keep_birth_data: true });
    try {
      const { token } = await localToken(c, { scopes: ALL_SCOPES, redaction_profile: 'strip' });
      const r = await callTool(s.app, token, 'get_entity_chart', { entity_id: entity.id });
      expect(r.isError).toBe(true);
      expect(r.rpc.raw).not.toContain(FACT);
    } finally {
      await options({ keep_birth_data: false });
    }
  });
});

describe('coarsen_dates: month hides the exact day, so the charts read at that day go too', () => {
  it('no chart (nor the reading day) under pseudonymize + keep_birth_data + coarsen; the chart is there without coarsen', async () => {
    const { reading } = await readingFor('Cora Coarse');
    const ask = () =>
      c.ok<BundleRender>(
        preview(reading, { redaction_profile: 'pseudonymize', toggles: { charts: true } }),
      );
    await options({ keep_birth_data: true });
    try {
      expect((await ask()).markdown).toContain(FACT); // control: the option alone lets the chart out
      await options({ keep_birth_data: true, coarsen_dates: 'month' });
      const b = await ask();
      expect(b.markdown).not.toContain(FACT);
      expect(b.markdown).not.toContain(READ_DAY);
      expect(b.variables.find((v) => v.name === 'ziwei.natal')).toMatchObject({ missing: true });
    } finally {
      await options({ keep_birth_data: false, coarsen_dates: null });
    }
  });
});
