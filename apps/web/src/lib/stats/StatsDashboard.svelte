<script lang="ts">
  // The statistics dashboard (SPEC §5.14, §8.5): every section of a `GET /api/stats` result, in reading
  // order. Purely descriptive (P1/P2/P10): counts of what was recorded, nothing suggested or predicted.
  // The recurring-card list is labelled a heuristic; ratings and outcomes are the person's judgement.
  import type { StatsResult } from '@seshatlas/core';
  import Icon from '../components/Icon.svelte';
  import Tabs from '../components/Tabs.svelte';
  import Hint from '../help/Hint.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import BarList from './BarList.svelte';
  import ColumnChart from './ColumnChart.svelte';
  import DataTable from './DataTable.svelte';
  import {
    count,
    decimal,
    fillMonths,
    fillWeeks,
    lunarMonthName,
    monthLabel,
    monthTick,
    type Names,
    percent,
    pValue,
    weekdayName,
  } from './format.js';
  import { roleList } from './query.js';
  import Section from './Section.svelte';
  import TrendTable from './TrendTable.svelte';

  interface Props {
    result: StatsResult;
    names: Names;
    /** Context providers the server runs (`settings.providers`); hides the 农历 and moon views. */
    providers: readonly string[];
  }
  let { result: r, names, providers }: Props = $props();

  const SMALL = 10;
  const TOP = 10;

  type Group = StatsResult['card_frequency']['groups'][number];
  type Quality = StatsResult['interpretation_quality']['by_author'][number];
  type View = 'month' | 'iso_week' | 'lunar' | 'moon' | 'weekday';

  const list = (xs: string[]) => new Intl.ListFormat(i18n.locale).format(xs);
  const share = (s: number, n: number) => `${percent(s)} · ${count(n)}`;
  const poolName = (g: Group) =>
    t('stats.freq.pool', {
      method: t('stats.method', { method: g.method }),
      decks: list(g.deck_ids.map(names.deck)),
      size: g.deck_size,
    });
  const poolKey = (g: Group) => `${g.method}:${g.key_space}:${g.deck_size}:${g.deck_ids.join(',')}`;

  // Overview
  const span = $derived.by(() => {
    const first = r.time_series.month[0]?.key;
    const last = r.time_series.month.at(-1)?.key;
    if (!first || !last) return '–';
    return first === last
      ? monthLabel(first)
      : t('browse.chip.range', { from: monthLabel(first), to: monthLabel(last) });
  });
  const groups = $derived(r.card_frequency.groups);

  // Balance
  const b = $derived(r.tarot_balance);
  const classified = $derived(b.majors + b.minors);
  const row = (key: string, label: string, value: number, s: number) => ({
    key,
    label,
    value,
    pct: percent(s),
    text: share(s, value),
  });
  const arcana = $derived([
    row('majors', t('stats.balance.majors'), b.majors, b.majors_ratio),
    row('minors', t('stats.balance.minors'), b.minors, classified ? 1 - b.majors_ratio : 0),
    row('courts', t('stats.balance.courts'), b.courts, b.court_ratio),
  ]);
  const suits = $derived(b.suits.map((s) => row(s.key, names.suit(s.key), s.count, s.share)));
  const elements = $derived(
    b.elements.map((e) => row(e.key, t('stats.element', { element: e.key }), e.count, e.share)),
  );

  // Time
  const ts = $derived(r.time_series);
  const views = $derived<View[]>([
    'month',
    'iso_week',
    ...(providers.includes('lunar') ? (['lunar'] as const) : []),
    ...(providers.includes('moon') ? (['moon'] as const) : []),
    'weekday',
  ]);
  let chosen = $state<View>('month');
  const view = $derived(views.includes(chosen) ? chosen : 'month');
  const columns = $derived.by(() => {
    if (view === 'month')
      return fillMonths(ts.month).map((p) => ({
        key: p.key,
        label: monthLabel(p.key),
        tick: monthTick(p.key),
        value: p.count,
      }));
    if (view === 'iso_week')
      return fillWeeks(ts.iso_week).map((p) => ({
        key: p.key,
        label: t('stats.time.week', { week: Number(p.key.slice(6)), year: p.key.slice(0, 4) }),
        tick: p.key.slice(2),
        value: p.count,
      }));
    if (view === 'lunar')
      return ts.lunar_month.map((m, i, all) => {
        const name = lunarMonthName(m.month, m.leap);
        const label = t('stats.time.lunarLabel', { year: String(m.lunar_year), name });
        const newYear = i === 0 || all[i - 1]?.lunar_year !== m.lunar_year;
        return { key: m.key, label, tick: newYear ? label : name, value: m.count };
      });
    return [];
  });
  const bars = $derived(
    view === 'moon'
      ? ts.moon_phase.map((m) => ({
          key: m.phase,
          label: t('stats.moon', { phase: m.phase }),
          value: m.count,
          text: count(m.count),
        }))
      : ts.weekday.map((d, i) => ({
          key: d.weekday,
          label: weekdayName(i),
          value: d.count,
          text: count(d.count),
        })),
  );

  // Categories and tags
  const c = $derived(r.categories);
  const periodLabel = (key: string) => (c.granularity === 'month' ? monthTick(key) : key);

  // Quality
  const q = $derived(r.interpretation_quality);
  const authorLabel = (key: string) => (key === 'human' ? t('stats.quality.human') : key);
  const promptLabel = (key: string) => (key === 'none' ? t('stats.quality.noTemplate') : key);
  const qualityRows = (gs: readonly Quality[], label: (k: string) => string) =>
    gs.map((g) => [
      label(g.key),
      count(g.interpretations),
      count(g.rated),
      ...g.ratings.map((x) => count(x.count)),
      count(g.followups),
      ...g.outcomes.map((o) => count(o.count)),
    ]);
  const qualityHead = $derived([
    t('stats.col.group'),
    t('stats.col.interpretations'),
    t('stats.col.rated'),
    ...[1, 2, 3, 4, 5].map((rating) => t('stats.quality.rating', { rating })),
    t('stats.col.followups'),
    ...(['happened', 'partly', 'did_not', 'unclear'] as const).map((outcome) =>
      t('browse.outcome', { outcome }),
    ),
  ]);

  // Lenormand
  const len = $derived(r.lenormand);
  const lenParts = $derived([
    {
      id: 'pairs',
      rows: len.adjacent_pairs.map((p) => ({
        key: `${p.a}+${p.b}`,
        label: t('stats.len.pair', { a: names.card(p.a), b: names.card(p.b) }),
        value: p.count,
        text: count(p.count),
      })),
    },
    {
      id: 'houses',
      rows: len.houses.map((h) => ({
        key: `${h.key}@${h.house}`,
        label: t('stats.len.house', { card: names.card(h.key), house: h.house }),
        value: h.count,
        text: count(h.count),
      })),
    },
  ]);
</script>

<div class="dash">
  <Section
    title={t('stats.overview.title')}
    lead={t('stats.overview.lead')}
    sample={t('stats.overview.sample', { roles: roleList(r.filter.include_roles) })}
  >
    <dl class="tiles">
      <div class="tile">
        <dt>{t('stats.overview.readings')}</dt>
        <dd>{count(r.readings)}</dd>
      </div>
      <div class="tile">
        <dt>{t('stats.overview.placements')}</dt>
        <dd>{count(r.placements)}</dd>
      </div>
      <div class="tile">
        <dt>{t('stats.overview.span')}</dt>
        <dd class="span">{span}</dd>
      </div>
      <div class="tile">
        <dt>{t('stats.overview.accepted')}</dt>
        <dd>{count(q.accepted)}</dd>
      </div>
    </dl>
    {#if r.readings < SMALL}
      <p class="note"><Icon name="info" size={18} />{t('stats.small', { count: r.readings })}</p>
    {/if}
  </Section>

  <Section
    title={t('stats.freq.title')}
    lead={t('stats.freq.lead')}
    sample={t('stats.freq.sample', { n: r.placements, pools: groups.length })}
  >
    {#each groups as g, gi (poolKey(g))}
      {@const expected = decimal(g.expected)}
      <div class="block">
        <h3>{poolName(g)}</h3>
        <p class="meta">
          {t('stats.freq.poolSample', { n: g.n, seen: g.cards.length, size: g.deck_size, expected })}{#if gi === 0} <Hint term="app:stats-pool" />{/if}
        </p>
        <BarList
          title={t('stats.freq.chart', { pool: poolName(g) })}
          rows={g.cards.map((x) => ({ key: x.key, label: names.card(x.key), value: x.count, text: count(x.count) }))}
          expected={g.expected}
          expectedLabel={t('stats.freq.expected', { expected })}
          limit={TOP}
        />
        <DataTable
          caption={t('stats.freq.chart', { pool: poolName(g) })}
          head={[t('stats.col.card'), t('stats.col.count'), t('stats.col.share'), t('stats.col.expected'), t('stats.col.ratio')]}
          rows={g.cards.map((x) => [names.card(x.key), count(x.count), percent(x.share), decimal(x.expected), decimal(x.ratio)])}
        />
      </div>
    {:else}
      <p>{t('stats.freq.none')}</p>
    {/each}
  </Section>

  <Section
    title={t('stats.recurring.title')}
    lead={t('stats.recurring.lead')}
    sample={t('stats.freq.sample', { n: r.placements, pools: groups.length })}
  >
    <p class="rule"><strong>{t('stats.recurring.ruleLabel')}</strong> {t('stats.recurring.rule')}</p>
    {#each groups as g (poolKey(g))}
      {@const recurring = g.cards.filter((x) => x.recurring)}
      <div class="block">
        <h3>{poolName(g)}</h3>
        <p class="meta">{t('stats.recurring.poolSample', { n: g.n, expected: decimal(g.expected) })}</p>
        {#if recurring.length}
          <DataTable
            collapsible={false}
            caption={t('stats.recurring.table', { pool: poolName(g) })}
            head={[t('stats.col.card'), t('stats.col.count'), { label: t('stats.col.expected'), help: 'app:stats-expected' }, { label: t('stats.col.ratio'), help: 'app:stats-ratio' }, { label: t('stats.col.p'), help: 'app:stats-p-value' }, { label: t('stats.col.n'), help: 'app:stats-n' }]}
            rows={recurring.map((x) => [names.card(x.key), count(x.count), decimal(x.expected), decimal(x.ratio), pValue(x.p_value), count(g.n)])}
          />
        {:else}
          <p>{t('stats.recurring.none')}</p>
        {/if}
        <ul class="caveats">
          {#each g.caveats as caveat (caveat)}
            <li><Icon name="alert" size={16} /><span>{t('stats.caveat', { caveat, n: g.n, size: g.deck_size })}</span></li>
          {/each}
        </ul>
      </div>
    {:else}
      <p>{t('stats.freq.none')}</p>
    {/each}
  </Section>

  <Section
    title={t('stats.orient.title')}
    lead={t('stats.orient.lead')}
    sample={t('stats.orient.sample', { n: r.orientation.reduce((a, o) => a + o.n, 0) })}
  >
    <div class="grid">
      {#each r.orientation as o (o.deck_id)}
        {@const rows = o.orientations.map((x) => ({
          key: x.key,
          label: names.orientation(o.deck_id, x.key),
          value: x.count,
          text: share(x.share, x.count),
        }))}
        <div class="block">
          <h3>{names.deck(o.deck_id)}</h3>
          <p class="meta">{t('stats.orient.sample', { n: o.n })}</p>
          <BarList title={t('stats.orient.chart', { deck: names.deck(o.deck_id) })} {rows} />
          <DataTable
            caption={t('stats.orient.chart', { deck: names.deck(o.deck_id) })}
            head={[t('stats.col.orientation'), t('stats.col.count'), t('stats.col.share')]}
            rows={o.orientations.map((x) => [names.orientation(o.deck_id, x.key), count(x.count), percent(x.share)])}
          />
        </div>
      {:else}
        <p>{t('stats.freq.none')}</p>
      {/each}
    </div>
  </Section>

  <Section
    title={t('stats.balance.title')}
    lead={t('stats.balance.lead')}
    sample={t('stats.balance.sample', { n: b.n, minors: b.minors })}
  >
    {#if b.n === 0}
      <p>{t('stats.balance.none')}</p>
    {:else}
      {#if b.unknown}<p class="meta">{t('stats.balance.unknown', { count: b.unknown })}</p>{/if}
      <div class="grid">
        {#each [{ id: 'arcana', rows: arcana }, { id: 'suits', rows: suits }, { id: 'elements', rows: elements }] as part (part.id)}
          {@const title = t('stats.balance.part', { part: part.id })}
          <div class="block">
            <h3>{title}</h3>
            <BarList {title} rows={part.rows} />
            <DataTable
              caption={title}
              head={[t('stats.col.group'), t('stats.col.count'), t('stats.col.share')]}
              rows={part.rows.map((x) => [x.label, count(x.value), x.pct])}
            />
          </div>
        {/each}
      </div>
    {/if}
  </Section>

  <Section title={t('stats.time.title')} lead={t('stats.time.lead')} sample={t('stats.time.sample', { n: ts.readings })}>
    <Tabs
      label={t('stats.time.views')}
      tabs={views.map((id) => ({ id, label: t('stats.time.view', { view: id }) }))}
      selected={view}
      onchange={(id) => (chosen = id)}
    >
      {#snippet panel(id)}
        {@const title = t('stats.time.chart', { view: id })}
        <div class="panel">
          {#if id === 'lunar'}<p class="meta">{t('stats.time.lunarNote')}</p>{/if}
          {#if id === 'month' || id === 'iso_week'}<p class="meta">{t('stats.time.gaps')}</p>{/if}
          {#if id === 'moon' || id === 'weekday'}
            <BarList {title} rows={bars} />
            <DataTable caption={title} head={[t('stats.time.view', { view: id }), t('stats.col.readings')]} rows={bars.map((x) => [x.label, x.text])} />
          {:else if columns.length}
            <ColumnChart {title} {columns} />
            <DataTable caption={title} head={[t('stats.col.period'), t('stats.col.readings')]} rows={columns.map((x) => [x.label, count(x.value)])} />
          {:else}
            <p>{t('stats.chart.empty')}</p>
          {/if}
        </div>
      {/snippet}
    </Tabs>
  </Section>

  <Section
    title={t('stats.trends.title')}
    lead={t('stats.trends.lead', { granularity: c.granularity })}
    sample={t('stats.time.sample', { n: c.readings })}
  >
    {#each [{ id: 'categories', rows: c.categories }, { id: 'tags', rows: c.tags }] as part (part.id)}
      {@const title = t('stats.trends.part', { part: part.id })}
      <div class="block">
        <h3>{title}</h3>
        {#if part.rows.length && c.periods.length}
          <TrendTable
            caption={t('stats.trends.table', { part: part.id, granularity: c.granularity })}
            rowHead={title}
            rows={part.rows}
            periods={c.periods}
            rowLabel={(key) => key ?? t('stats.trends.noCategory')}
            {periodLabel}
          />
        {:else}
          <p>{t('stats.trends.none')}</p>
        {/if}
      </div>
    {/each}
  </Section>

  <Section title={t('stats.quality.title')} lead={t('stats.quality.lead')} sample={t('stats.quality.sample', { count: q.accepted })}>
    <p class="judgement"><Icon name="info" size={18} /><strong>{t('stats.quality.judgement')}</strong></p>
    {#each [{ id: 'author', groups: q.by_author, label: authorLabel }, { id: 'prompt', groups: q.by_prompt, label: promptLabel }] as dim, di (dim.id)}
      {@const title = t('stats.quality.by', { by: dim.id })}
      <div class="block">
        <h3>{title}</h3>
        {#if dim.groups.length}
          <div class="grid">
            {#each dim.groups as g, gi (g.key)}
              <article class="group">
                <h4>{dim.label(g.key)}</h4>
                <p class="meta">
                  {t('stats.quality.groupSample', { interpretations: g.interpretations, rated: g.rated, followups: g.followups })}
                </p>
                <p class="sub">{t('stats.quality.ratings')}</p>
                {#if g.rated}
                  <BarList
                    title={t('stats.quality.ratingsOf', { group: dim.label(g.key) })}
                    rows={g.ratings.map((x) => ({
                      key: String(x.rating),
                      label: t('stats.quality.rating', { rating: x.rating }),
                      value: x.count,
                      text: count(x.count),
                    }))}
                  />
                {:else}
                  <p class="meta">{t('stats.quality.noRatings')}</p>
                {/if}
                <p class="sub">{t('stats.quality.outcomes')}{#if di === 0 && gi === 0} <Hint term="app:follow-up" />{/if}</p>
                {#if g.followups}
                  <BarList
                    title={t('stats.quality.outcomesOf', { group: dim.label(g.key) })}
                    rows={g.outcomes.map((o) => ({
                      key: o.outcome,
                      label: t('browse.outcome', { outcome: o.outcome }),
                      value: o.count,
                      text: count(o.count),
                    }))}
                  />
                {:else}
                  <p class="meta">{t('stats.quality.noOutcomes')}</p>
                {/if}
              </article>
            {/each}
          </div>
          <DataTable caption={title} head={qualityHead} rows={qualityRows(dim.groups, dim.label)} />
        {:else}
          <p>{t('stats.quality.none')}</p>
        {/if}
      </div>
    {/each}
  </Section>

  {#if len.grid_readings > 0}
    <Section title={t('stats.len.title')} lead={t('stats.len.lead')} sample={t('stats.len.sample', { count: len.grid_readings })}>
      <div class="grid">
        {#each lenParts as part (part.id)}
          {@const title = t('stats.len.part', { part: part.id })}
          <div class="block">
            <h3>{title}</h3>
            <BarList {title} rows={part.rows} limit={TOP} />
            <DataTable caption={title} head={[title, t('stats.col.count')]} rows={part.rows.map((x) => [x.label, x.text])} />
          </div>
        {/each}
      </div>
    </Section>
  {/if}
</div>

<style>
  .dash {
    display: flex;
    flex-direction: column;
    gap: var(--sp-6);
  }
  .tiles {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 9rem), 1fr));
    gap: var(--sp-3);
    margin: 0;
  }
  .tile {
    display: flex;
    flex-direction: column-reverse;
    justify-content: flex-end;
    gap: var(--sp-1);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper);
  }
  .tile dt {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .tile dd {
    margin: 0;
    font-size: var(--fs-xl);
    font-weight: var(--fw-semibold);
    line-height: var(--lh-tight);
  }
  .tile .span {
    font-size: var(--fs-md);
  }
  .note,
  .judgement {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border-inline-start: 3px solid var(--c-accent);
    border-radius: var(--r-sm);
    background: var(--c-accent-soft);
  }
  .judgement strong {
    font-weight: var(--fw-semibold);
  }
  .rule {
    max-inline-size: var(--measure);
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-inline-size: 0;
  }
  .block + .block {
    padding-block-start: var(--sp-5);
    border-block-start: 1px solid var(--c-line);
  }
  .grid > .block + .block {
    padding-block-start: 0;
    border-block-start: 0;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
    gap: var(--sp-5) var(--sp-6);
  }
  h3 {
    font-size: var(--fs-lg);
  }
  .caveats {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .caveats li {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
  }
  .caveats :global(svg) {
    flex: none;
    margin-block-start: 0.15em;
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding-block-start: var(--sp-4);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    min-inline-size: 0;
  }
  .sub {
    margin-block-start: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
