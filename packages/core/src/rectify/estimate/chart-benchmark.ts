// MRE estimate/ (R3): the one benchmark that touches iztro. Its own file, so a bundle that never calls it drops iztro and ziwei.ts.
/**
 * Milliseconds per 紫微 chart on this device: `ziweiFacts` on fixed fictional births, `iztro` imported on first use (that import
 * is excluded from the figure). Async because of the import; call it only when a 紫微 technique is chosen. `runs` charts, default 5.
 */
export async function measureChartMs(a: { now: () => number; runs?: number }): Promise<number> {
  const { ziweiFacts } = await import('../../providers/ziwei.js');
  const runs = a.runs ?? 5;
  const chart = (day: number) =>
    ziweiFacts({
      occurred_at: '2024-06-15T10:00:00+08:00',
      tz: 'Asia/Shanghai',
      gender: 'female',
      birth: {
        datetime: `1990-05-${String(day).padStart(2, '0')}T10:00:00+08:00`,
        tz: 'Asia/Shanghai',
        time_known: 'exact',
      },
    });
  await chart(1); // loads iztro and warms it
  const t0 = a.now();
  for (let i = 0; i < runs; i++) await chart(2 + i);
  return (a.now() - t0) / runs;
}
