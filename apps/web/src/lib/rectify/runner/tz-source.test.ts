// MRE.2b R1: where the civil-time segments of a browser derive come from.
import { buildTzSegments, type CaseSettings, type Place } from '@seshatlas/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  forgetTzSession,
  resolveTz,
  TZ_PAD_DAYS,
  type TzFetcher,
  type TzView,
} from './tz-source.js';

const DAY = 86_400_000;
const RANGE = { start: Date.UTC(1990, 4, 1), end: Date.UTC(1990, 4, 4) };
const KL: Place = { id: 'p1', lat: 3.14, lon: 101.69, tz: 'Asia/Kuala_Lumpur' };
const NY: Place = { id: 'p2', lat: 40.7, lon: -74, tz: 'America/New_York' };
const settings = (
  places: Place[],
  extra: Partial<Pick<CaseSettings, 'civil' | 'tz_source'>> = {},
): Pick<CaseSettings, 'places' | 'civil' | 'tz_source'> => ({
  places,
  civil: [{ id: 'tz', kind: 'tz_rule' }],
  tz_source: null,
  ...extra,
});

/** A server that answers from this machine's ICU, as the real route does, and counts its requests. */
function server(version: string | null = 'icu-x/tz-y') {
  const calls: { tz: string; from: string; to: string }[] = [];
  const fetchSegments: TzFetcher = async (q) => {
    calls.push(q);
    const view: TzView = {
      segments: buildTzSegments(q.tz, Date.parse(q.from), Date.parse(q.to) + DAY),
      data_version: version,
    };
    return view;
  };
  return { calls, fetchSegments };
}

beforeEach(forgetTzSession);

describe('resolveTz', () => {
  it('asks the server once per distinct zone, over the range plus the pad, and records the source', async () => {
    const s = server();
    const kl2: Place = { ...KL, id: 'p3' };
    const { tz, differs } = await resolveTz({
      settings: settings([KL, NY, kl2]),
      range: RANGE,
      fetchSegments: s.fetchSegments,
    });
    expect(s.calls.map((c) => c.tz).sort()).toEqual(['America/New_York', 'Asia/Kuala_Lumpur']);
    const first = Date.parse(s.calls[0]?.from ?? '');
    expect(first).toBeLessThanOrEqual(RANGE.start - TZ_PAD_DAYS * DAY);
    expect(Date.parse(s.calls[0]?.to ?? '') + DAY).toBeGreaterThanOrEqual(
      RANGE.end + TZ_PAD_DAYS * DAY,
    );
    expect(Object.keys(tz.places)).toEqual(['p1', 'p2', 'p3']);
    expect(tz.places.p1).toEqual(tz.places.p3);
    expect(tz.source).toMatchObject({ kind: 'server' });
    expect(tz.source.hash).toMatch(/^[0-9a-f]{64}$/);
    expect(differs).toBe(false);
    // The segments cover the range with the pad, which is what the engine's coverage check needs.
    for (const segs of Object.values(tz.places)) {
      expect(segs[0]?.from).toBeLessThanOrEqual(RANGE.start - 14 * 3_600_000);
      expect(segs.at(-1)?.to).toBeGreaterThanOrEqual(RANGE.end + 12 * 3_600_000);
    }
  });

  it('records the data version when every answer agrees', async () => {
    const { tz } = await resolveTz({
      settings: settings([KL]),
      range: RANGE,
      fetchSegments: server('icu-1/tz-2').fetchSegments,
    });
    expect(tz.source.data_version).toBe('icu-1/tz-2');
  });

  it('remembers a successful answer for the session, so editing an answer does not ask again', async () => {
    const s = server();
    const a = { settings: settings([KL]), range: RANGE, fetchSegments: s.fetchSegments };
    await resolveTz(a);
    await resolveTz(a);
    expect(s.calls).toHaveLength(1);
    await resolveTz({ ...a, range: { start: RANGE.start, end: RANGE.end + 30 * DAY } });
    expect(s.calls).toHaveLength(2); // another range is another question
  });

  it('offline: builds the segments here, says source browser, and does not remember the failure', async () => {
    const down = vi.fn<TzFetcher>().mockRejectedValue(new Error('offline'));
    const { tz } = await resolveTz({ settings: settings([KL]), range: RANGE, fetchSegments: down });
    expect(tz.source.kind).toBe('browser');
    expect(tz.source.data_version).toBeUndefined();
    const from = Date.parse(down.mock.calls[0]?.[0].from ?? '');
    expect(tz.places.p1).toEqual(
      buildTzSegments(
        'Asia/Kuala_Lumpur',
        from,
        Date.parse(down.mock.calls[0]?.[0].to ?? '') + DAY,
      ),
    );
    await resolveTz({ settings: settings([KL]), range: RANGE, fetchSegments: down });
    expect(down).toHaveBeenCalledTimes(2);
  });

  it('one zone offline makes the whole set browser; the other zone keeps the server data', async () => {
    const s = server();
    const fetchSegments: TzFetcher = (q) =>
      q.tz === 'America/New_York' ? Promise.reject(new Error('refused')) : s.fetchSegments(q);
    const { tz } = await resolveTz({ settings: settings([KL, NY]), range: RANGE, fetchSegments });
    expect(tz.source.kind).toBe('browser');
    expect(tz.places.p2?.length).toBeGreaterThan(0);
  });

  it('the server and the browser agree on this machine, so a data difference needs a different hash to show', async () => {
    const s = server();
    const online = await resolveTz({
      settings: settings([KL]),
      range: RANGE,
      fetchSegments: s.fetchSegments,
    });
    forgetTzSession();
    const down: TzFetcher = () => Promise.reject(new Error('offline'));
    const offline = await resolveTz({
      settings: settings([KL], { tz_source: online.tz.source }),
      range: RANGE,
      fetchSegments: down,
    });
    expect(offline.tz.source.hash).toBe(online.tz.source.hash);
    expect(offline.differs).toBe(false);
  });

  it('differs: another source than the recorded one gave other segments', async () => {
    const s = server();
    const recorded = { kind: 'browser' as const, hash: 'f'.repeat(64) };
    const r = await resolveTz({
      settings: settings([KL], { tz_source: recorded }),
      range: RANGE,
      fetchSegments: s.fetchSegments,
    });
    expect(r.differs).toBe(true);
    // The same source kind with a different hash (a moved range, an added place) is not a data difference.
    const same = await resolveTz({
      settings: settings([KL], { tz_source: { kind: 'server', hash: 'e'.repeat(64) } }),
      range: RANGE,
      fetchSegments: s.fetchSegments,
    });
    expect(same.differs).toBe(false);
  });

  it('asks nothing when there is no range, or no civil variant reads a zone', async () => {
    const s = server();
    const none = await resolveTz({
      settings: settings([KL]),
      range: null,
      fetchSegments: s.fetchSegments,
    });
    const lmt = await resolveTz({
      settings: settings([KL], { civil: [{ id: 'l', kind: 'lmt' }] }),
      range: RANGE,
      fetchSegments: s.fetchSegments,
    });
    expect(s.calls).toHaveLength(0);
    expect(none.tz.places).toEqual({});
    expect(lmt.tz.source.kind).toBe('manual');
  });
});
