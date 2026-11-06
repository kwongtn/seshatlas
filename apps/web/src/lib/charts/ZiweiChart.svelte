<script lang="ts">
  // 紫微斗数 (SPEC §12.4): the summary, the twelve palaces as a table (the accessible source of truth) or as
  // the classic 4x4 grid (same text), and the periods read at the as-of date. Star, palace and stem-branch
  // names are the calculation's own (its language, `lang` below); the labels follow the interface.
  import type { ZiweiPayload } from '@seshatlas/core';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { chartT } from './language.js';
  import { neighbour, PALACE_CELL, palacesFromSoul, ziweiText } from './payload.js';
  import StackedRows from './StackedRows.svelte';

  let {
    payload,
    asOf,
    schoolLabel,
  }: {
    payload: ZiweiPayload;
    asOf: string;
    /** The name of a school of a pack (id@version); the id when it is not known. */
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
  } = $props();
  const t = chartT();

  const KEY = 'seshatlas.charts.ziwei.view';
  type View = 'table' | 'grid';
  let view = $state<View>('table');
  try {
    if (globalThis.localStorage?.getItem(KEY) === 'grid') view = 'grid';
  } catch {
    // Storage can be blocked; the table is the default.
  }
  function remember(v: View) {
    try {
      globalThis.localStorage?.setItem(KEY, v);
    } catch {
      // Not remembered; nothing else depends on it.
    }
  }

  const a = $derived(payload.astrolabe);
  const h = $derived(payload.horoscope);
  const rows = $derived(palacesFromSoul(payload));
  const tx = $derived(ziweiText(payload));
  const lang = $derived(payload.options.language);
  const english = $derived(lang === 'en');
  const palaceName = (i: number) => {
    const p = a.palaces[i];
    return p ? `${p.name} ${p.heavenlyStem}${p.earthlyBranch}` : '';
  };
  const label = (p: (typeof rows)[number]) =>
    p.isBodyPalace ? t('charts.zw.bodyMark', { name: p.name }) : p.name;
  // "Options used": the labels and words of the Charts settings; a key or value this version does not know stays raw.
  const OPTION_LABEL: Record<string, MessageKey> = {
    fix_leap: 'charts.set.fixLeap',
    algorithm: 'charts.set.algorithm',
    true_solar_time: 'charts.set.trueSolar',
    language: 'charts.set.language',
    year_divide: 'charts.set.yearDivide',
    horoscope_divide: 'charts.set.horoscopeDivide',
    age_divide: 'charts.set.ageDivide',
    late_zi_next_day: 'charts.opt.lateZi',
    gender_other_as: 'charts.set.genderOther',
  };
  const OPTION_VALUE: Record<string, string> = {
    algorithm: 'charts.set.algorithm.',
    language: 'charts.set.language.',
    year_divide: 'charts.set.divide.',
    horoscope_divide: 'charts.set.divide.',
    age_divide: 'charts.set.age.',
    gender_other_as: 'charts.set.genderOther.',
  };
  const optionValue = (k: string, v: unknown): string => {
    if (typeof v === 'boolean') return t(v ? 'charts.yes' : 'charts.no');
    const prefix = OPTION_VALUE[k];
    if (!prefix) return String(v ?? t('charts.zw.none'));
    const key = `${prefix}${v ?? 'none'}` as MessageKey;
    const text = t(key);
    return text === key ? String(v) : text;
  };
  const cd = $derived(payload.chart_data);
  const options = $derived(
    [
      ...Object.entries(payload.options).map(([k, v]) => {
        const label = OPTION_LABEL[k];
        return `${label ? t(label) : k}: ${optionValue(k, v)}`;
      }),
      // The pack and school the chart was made with, as recorded in it (a pack that is gone still shows here).
      ...(cd
        ? [
            ...(cd.school
              ? [`${t('charts.zw.school')}: ${schoolLabel?.(cd.pack, cd.school) ?? cd.school}`]
              : []),
            `${t('charts.zw.pack')}: ${cd.pack ?? t('charts.we.packBuiltIn')}`,
          ]
        : []),
    ].join('; '),
  );
  const moved = $derived(
    (cd?.changes ?? [])
      .map((c) => `${c.star} ${c.from ?? '–'}→${c.to}`)
      .join(english ? ', ' : '、'),
  );
  const periods = $derived([
    {
      key: 'decadal',
      period: h.decadal,
      ages: `${a.palaces[h.decadal.index]?.decadal.range.join('–') ?? ''}`,
    },
    {
      key: 'minor',
      period: h.age,
      ages: h.age.nominalAge === undefined ? '' : t('charts.zw.nominal', { age: h.age.nominalAge }),
    },
    { key: 'yearly', period: h.yearly, ages: '' },
    { key: 'monthly', period: h.monthly, ages: '' },
    { key: 'daily', period: h.daily, ages: '' },
  ] as const);

  // The phone layout: one block per palace and per period (StackedRows), the same words as the tables.
  const palaceCards = $derived(
    rows.map((p) => {
      const all = [...p.majorStars, ...p.minorStars, ...p.adjectiveStars];
      const lines: [string, string][] = [
        [t('charts.col.major'), tx.names(p.majorStars) || t('charts.zw.none')],
        [t('charts.col.minor'), tx.names(p.minorStars)],
        [t('charts.col.adjective'), tx.names(p.adjectiveStars)],
        [t('charts.col.mutagen'), tx.mutagens(all)],
        [t('charts.col.bright'), tx.brightness([...p.majorStars, ...p.minorStars])],
      ];
      return {
        key: String(p.index),
        title: label(p),
        side: `${p.heavenlyStem}${p.earthlyBranch}`,
        rows: lines.filter(([, value]) => value),
      };
    }),
  );
  const periodCards = $derived(
    periods.map((r) => {
      const lines: [string, string, boolean?][] = [
        [t('charts.zw.landsIn'), palaceName(r.period.index)],
        [t('charts.zw.ages'), r.ages, true],
        [t('charts.col.mutagen'), tx.periodMutagens(r.period)],
      ];
      return {
        key: r.key,
        title: t(`charts.zw.${r.key}` as MessageKey),
        plainTitle: true,
        side: `${r.period.heavenlyStem}${r.period.earthlyBranch}`,
        rows: lines.filter(([, value]) => value),
      };
    }),
  );

  // The grid: one tab stop, arrow keys move over the palaces the way they sit on the page.
  let active = $state<number | undefined>();
  const current = $derived(active ?? rows[0]?.index ?? 0);
  let cells: Record<number, HTMLElement | undefined> = {};
  function keydown(e: KeyboardEvent, index: number) {
    const move: Record<string, [number, number]> = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    const step = move[e.key];
    const to = step
      ? neighbour(index, step[0], step[1])
      : e.key === 'Home'
        ? (rows[0]?.index ?? index)
        : -1;
    if (to < 0) return;
    e.preventDefault();
    active = to;
    cells[to]?.focus();
  }
</script>

<div class="chart">
  <div class="summary">
    <h4>{t('charts.zw.summary')}</h4>
    <dl>
      <div><dt>{t('charts.zw.soul')}</dt><dd {lang}>{a.soul}</dd></div>
      <div><dt>{t('charts.zw.body')}</dt><dd {lang}>{a.body}</dd></div>
      <div><dt>{t('charts.zw.five')}</dt><dd {lang}>{a.fiveElementsClass}</dd></div>
      <div><dt>{t('charts.zw.lunar')}</dt><dd {lang}>{a.lunarDate}</dd></div>
      <div><dt>{t('charts.zw.ganzhi')}</dt><dd {lang}>{a.chineseDate}</dd></div>
    </dl>
  </div>

  <div class="calc-wide view">
    <Segmented
      size="sm"
      label={t('charts.zw.view')}
      options={[
        { value: 'table', label: t('charts.zw.viewTable') },
        { value: 'grid', label: t('charts.zw.viewGrid') },
      ]}
      bind:value={view}
      onchange={remember}
    />
  </div>

  <StackedRows caption={t('charts.zw.palaces')} cards={palaceCards} {lang} />

  <div class="calc-wide">
    {#if view === 'table'}
      <ScrollRegion label={t('charts.zw.palaces')} hint={t('charts.scroll')}>
        <table class="calc">
          <caption>{t('charts.zw.palaces')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('charts.col.palace')}</th>
              <th scope="col">{t('charts.col.ganzhi')}</th>
              <th scope="col">{t('charts.col.major')}</th>
              <th scope="col">{t('charts.col.minor')}</th>
              <th scope="col">{t('charts.col.adjective')}</th>
              <th scope="col">{t('charts.col.mutagen')}</th>
              <th scope="col">{t('charts.col.bright')}</th>
            </tr>
          </thead>
          <tbody {lang}>
            {#each rows as p (p.index)}
              {@const all = [...p.majorStars, ...p.minorStars, ...p.adjectiveStars]}
              <tr>
                <th scope="row">{label(p)}</th>
                <td>{p.heavenlyStem}{p.earthlyBranch}</td>
                <td>{tx.names(p.majorStars)}</td>
                <td>{tx.names(p.minorStars)}</td>
                <td>{tx.names(p.adjectiveStars)}</td>
                <td>{tx.mutagens(all)}</td>
                <td>{tx.brightness([...p.majorStars, ...p.minorStars])}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    {:else}
      <ScrollRegion label={t('charts.zw.palaces')} hint={t('charts.scroll')}>
        <div class="grid" role="group" aria-label={t('charts.zw.gridLabel')}>
          {#each rows as p (p.index)}
            {@const all = [...p.majorStars, ...p.minorStars, ...p.adjectiveStars]}
            {@const at = PALACE_CELL[p.index] ?? [1, 1]}
            <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions (one tab stop; the arrow keys move over the palaces, as the group's label says) -->
            <div
              class="cell"
              role="group"
              aria-labelledby="pal-{p.index}"
              style="grid-row: {at[0]}; grid-column: {at[1]}"
              tabindex={p.index === current ? 0 : -1}
              bind:this={cells[p.index]}
              onfocus={() => (active = p.index)}
              onkeydown={(e) => keydown(e, p.index)}
            >
              <p class="pname" {lang}><strong id="pal-{p.index}">{label(p)}</strong> <span>{p.heavenlyStem}{p.earthlyBranch}</span></p>
              <dl>
                {#each [[t('charts.col.major'), tx.names(p.majorStars)], [t('charts.col.minor'), tx.names(p.minorStars)], [t('charts.col.adjective'), tx.names(p.adjectiveStars)], [t('charts.col.mutagen'), tx.mutagens(all)], [t('charts.col.bright'), tx.brightness([...p.majorStars, ...p.minorStars])]] as [name, value] (name)}
                  {#if value}<div><dt>{name}</dt><dd {lang}>{value}</dd></div>{/if}
                {/each}
              </dl>
            </div>
          {/each}
          <div class="centre">
            <p><strong>{t('charts.zw.summary')}</strong></p>
            <p>{t('charts.zw.soul')}: <span {lang}>{a.soul}</span></p>
            <p>{t('charts.zw.body')}: <span {lang}>{a.body}</span></p>
            <p>{t('charts.zw.five')}: <span {lang}>{a.fiveElementsClass}</span></p>
            <p>{t('charts.zw.lunar')}: <span {lang}>{a.lunarDate}</span></p>
            <p>{t('charts.zw.ganzhi')}: <span {lang}>{a.chineseDate}</span></p>
          </div>
        </div>
      </ScrollRegion>
    {/if}
  </div>

  <StackedRows caption={t('charts.zw.periods', { date: asOf })} cards={periodCards} {lang} />

  <div class="calc-wide">
    <ScrollRegion label={t('charts.zw.periods', { date: asOf })} hint={t('charts.scroll')}>
      <table class="calc periods">
        <caption>{t('charts.zw.periods', { date: asOf })}</caption>
        <thead>
          <tr>
            <th scope="col">{t('charts.col.period')}</th>
            <th scope="col">{t('charts.col.ganzhi')}</th>
            <th scope="col">{t('charts.zw.landsIn')}</th>
            <th scope="col">{t('charts.zw.ages')}</th>
            <th scope="col">{t('charts.col.mutagen')}</th>
          </tr>
        </thead>
        <tbody>
          {#each periods as r (r.key)}
            <tr>
              <th scope="row">{t(`charts.zw.${r.key}` as MessageKey)}</th>
              <td {lang}>{r.period.heavenlyStem}{r.period.earthlyBranch}</td>
              <td {lang}>{palaceName(r.period.index)}</td>
              <td>{r.ages}</td>
              <td {lang}>{tx.periodMutagens(r.period)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
  </div>
  {#if english}<p class="meta">{t('charts.zw.legend')}</p>{/if}

  <p class="meta">{t('charts.options')}: {options}</p>
  {#if moved}<p class="meta" {lang}>{t('charts.zw.changed')}: {moved}</p>{/if}
</div>

<style>
  .chart {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h4 {
    font-size: var(--fs-md);
    margin-bottom: var(--sp-2);
  }
  dl {
    display: grid;
    gap: var(--sp-1);
    margin: 0;
  }
  .summary dl div {
    display: grid;
    grid-template-columns: minmax(7rem, auto) 1fr;
    gap: var(--sp-3);
  }
  dt {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  dd {
    margin: 0;
  }
  .grid {
    display: grid;
    grid-template-columns: repeat(4, minmax(9rem, 1fr));
    grid-template-rows: repeat(4, auto);
    gap: 1px;
    min-width: 38rem;
    border: 1px solid var(--c-line);
    background: var(--c-line);
  }
  .cell,
  .centre {
    padding: var(--sp-2);
    background: var(--c-paper-raised);
    font-size: var(--fs-sm);
    min-width: 0;
  }
  .cell:focus-visible {
    outline: 2px solid var(--c-accent);
    outline-offset: -2px;
  }
  .centre {
    grid-row: 2 / 4;
    grid-column: 2 / 4;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    justify-content: center;
  }
  .pname {
    display: flex;
    justify-content: space-between;
    gap: var(--sp-2);
    margin-bottom: var(--sp-1);
  }
  .pname span {
    color: var(--c-ink-muted);
    white-space: nowrap;
  }
  /* The periods table wraps its headings and its 四化 words instead of running off the column. */
  .periods thead th,
  .periods td:last-child {
    white-space: normal;
  }
  .periods td:last-child {
    min-width: 12rem;
  }
  @media (pointer: coarse) {
    .view :global(label) {
      min-height: var(--tap);
    }
  }
  .cell dl div {
    display: flex;
    gap: var(--sp-1);
    flex-wrap: wrap;
  }
  .cell dt::after {
    content: ':';
  }
</style>
