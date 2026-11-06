import { describe, expect, it } from 'vitest';
import { fromDraft, readStatsQuery, statsChips, statsSearch, toDraft } from './query.js';

const TZ = 'Asia/Kuala_Lumpur';
const sp = (s: string) => new URLSearchParams(s);
const names = {
  tz: TZ,
  deck: (id: string) => (id === 'rws-1909' ? 'Rider–Waite–Smith' : id),
  card: (key: string) => (key === 'tarot:major:18' ? 'The Moon' : key),
  entity: (id: string) => (id === '0192f3b2-7c1e-7e00-8000-000000000001' ? 'Alex Tan' : undefined),
};

describe('stats query', () => {
  it('reads the API query from the URL and drops what the API would reject', () => {
    expect(
      readStatsQuery(sp('deck=rws-1909&tags=work&tags=family&bogus=1&granularity=year')),
    ).toEqual({ deck: 'rws-1909', tags: ['work', 'family'], granularity: 'month' });
    // `from` after `to`: keep the start.
    expect(
      readStatsQuery(sp('from=2026-03-01T00:00:00%2B08:00&to=2026-02-01T00:00:00%2B08:00')),
    ).toEqual({ from: '2026-03-01T00:00:00+08:00', granularity: 'month' });
    expect(readStatsQuery(sp('include_roles=jumper&granularity=iso_week'))).toEqual({
      include_roles: ['jumper'],
      granularity: 'iso_week',
    });
  });

  it('writes the default granularity implicitly', () => {
    expect(statsSearch({ granularity: 'month' })).toBe('');
    expect(statsSearch({ tags: ['a', 'b'], granularity: 'iso_week' })).toBe(
      'tags=a&tags=b&granularity=iso_week',
    );
  });

  it('round-trips inclusive local dates and roles through the draft', () => {
    const q = fromDraft(
      {
        ...toDraft({ granularity: 'month' }, TZ),
        from: '2026-02-01',
        to: '2026-06-30',
        roles: ['jumper', 'position'],
      },
      { canonical: ['tarot:major:18'], granularity: 'month' },
      TZ,
    );
    expect(q).toEqual({
      canonical: ['tarot:major:18'],
      from: '2026-02-01T00:00:00+08:00',
      to: '2026-07-01T00:00:00+08:00',
      include_roles: ['position', 'jumper'],
      granularity: 'month',
    });
    expect(toDraft(q, TZ)).toMatchObject({
      from: '2026-02-01',
      to: '2026-06-30',
      roles: ['position', 'jumper'],
    });
    // Positions only is the server default: nothing is written.
    expect(fromDraft(toDraft({ granularity: 'month' }, TZ), { granularity: 'month' }, TZ)).toEqual({
      granularity: 'month',
    });
  });

  it('names each active filter as a removable chip', () => {
    const q = readStatsQuery(
      sp(
        'deck=rws-1909&canonical=tarot:major:18&querent=0192f3b2-7c1e-7e00-8000-000000000001&tags=work&tags=love&from=2026-02-01T00:00:00%2B08:00&to=2026-07-01T00:00:00%2B08:00&include_roles=position&include_roles=jumper&method=tarot',
      ),
    );
    const chips = statsChips(q, names);
    expect(chips.map((c) => c.label)).toEqual([
      'Method: Tarot',
      'Deck: Rider–Waite–Smith',
      'Card: The Moon',
      'Asked for Alex Tan',
      'Tag: work',
      'Tag: love',
      'Feb 1, 2026 – Jun 30, 2026',
      'Counting: Spread positions and Jumpers',
    ]);
    expect(chips.find((c) => c.id === 'tags:work')?.without.tags).toEqual(['love']);
    expect(chips.find((c) => c.id === 'dates')?.without).not.toHaveProperty('from');
    expect(
      statsChips({ querent: 'self', granularity: 'iso_week' }, names).map((c) => c.label),
    ).toEqual(['Asked for myself']);
  });
});
