// The `pace` argument of ziweiFlow (M8.5 L1): awaited once per item, and it changes nothing in the result.
import { describe, expect, it } from 'vitest';
import { ziweiFlow } from './ziwei-flow.js';

const chart = {
  tz: 'Asia/Kuala_Lumpur',
  gender: 'female' as const,
  birth: {
    datetime: '1990-05-17T09:30:00+08:00',
    tz: 'Asia/Kuala_Lumpur',
    time_known: 'exact' as const,
    calendar: 'solar' as const,
  },
};

describe('ziweiFlow pace', () => {
  it('is awaited after every item and the result is the same with or without it', async () => {
    const at = [
      '2024-02-10T20:15:00+08:00',
      '2025-03-01T00:30:00+08:00',
      '2031-11-23T23:40:00+08:00',
    ];
    let turns = 0;
    const paced = await ziweiFlow(chart, at, {}, async () => {
      turns++;
      await new Promise((r) => setImmediate(r));
    });
    expect(turns).toBe(3);
    expect(paced).toEqual(await ziweiFlow(chart, at, {}));
  }, 30_000);
});
