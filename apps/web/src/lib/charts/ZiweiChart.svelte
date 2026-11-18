<script lang="ts">
  // 紫微斗数 (SPEC §12.4): the summary, the twelve palaces as a table (the accessible source of truth, always
  // there), optionally the palace picture above it (a core scene drawn by SceneFigure: period, star layout, 神煞,
  // pin with 三方四正 and 飞化, ADR-0065 and ADR-0068), and the periods read at the as-of date. Star, palace and
  // stem-branch names are the calculation's own (its language, `lang` below); the labels follow the interface.
  import type { ZiweiPayload } from '@seshatlas/core';
  import { palaceBranch, type ZiweiPeriodName } from '@seshatlas/core/chartviz';
  import { untrack } from 'svelte';
  import Segmented from '../components/Segmented.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { userKey } from '../storage.js';
  import { type Direction, readStored, writeStored } from './figure.js';
  import { chartLang, chartT } from './language.js';
  import { neighbour, palacesFromSoul, ziweiText } from './payload.js';
  import { pictureState } from './picture-state.svelte.js';
  import SceneFigure from './SceneFigure.svelte';
  import StackedRows from './StackedRows.svelte';
  import {
    ZIWEI_OPTION_LABEL as OPTION_LABEL,
    ZIWEI_PERIOD_LABEL as PERIOD_LABEL,
    ziweiOptionValue,
    ziweiScene,
  } from './scene-words.js';
  import { chartStyle } from './style.svelte.js';

  let {
    payload,
    asOf,
    schoolLabel,
    print = false,
  }: {
    payload: ZiweiPayload;
    asOf: string;
    /** The print view: the picture is always drawn above the table and the choice is not offered. */
    print?: boolean;
    /** The name of a school of a pack (id@version); the id when it is not known. */
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
  } = $props();
  const t = chartT();
  const chartLanguage = chartLang();
  const uid = $props.id();

  const KEY = 'seshatlas.charts.ziwei.view';
  type View = 'table' | 'grid';
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  let view = $state<View>(print ? 'grid' : 'table');
  // svelte-ignore state_referenced_locally (print is fixed for the life of the chart)
  try {
    if (!print && globalThis.localStorage?.getItem(userKey(KEY)) === 'grid') view = 'grid';
  } catch {
    // Storage can be blocked; the table is the default.
  }
  function remember(v: View) {
    try {
      globalThis.localStorage?.setItem(userKey(KEY), v);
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
  // The picture marks 命宫, 身宫 and 来因宫 in words: the table row says the same (the picture carries no fact the text lacks).
  const label = (p: (typeof rows)[number]) => {
    const body = p.isBodyPalace ? t('charts.zw.bodyMark', { name: p.name }) : p.name;
    return p.isOriginalPalace ? t('charts.zw.originMark', { name: body }) : body;
  };
  const sep = $derived(english ? ', ' : '、');
  // Each palace's 大限 age range, its 长生十二神 stage and its 神煞: drawn in every cell, so they are in the table too.
  const decadal = (p: (typeof rows)[number]) => `${p.decadal.range[0]}–${p.decadal.range[1]}`;
  const godsText = (p: (typeof rows)[number]) =>
    [p.boshi12, p.jiangqian12, p.suiqian12].filter(Boolean).join(sep);
  // "Options used": the labels and words of the Charts settings; a key or value this version does not know stays raw.
  const optionValue = (k: string, v: unknown): string => ziweiOptionValue(t, k, v);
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
        [t('charts.col.decadal'), decadal(p)],
        [t('charts.col.stage'), p.changsheng12],
        [t('charts.col.gods'), godsText(p)],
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

  // ---- the picture: a core scene, drawn and made interactive by SceneFigure (ADR-0068) ----
  const LAYOUT_KEY = 'seshatlas.charts.ziwei.layout';
  const GODS_KEY = 'seshatlas.charts.ziwei.gods';
  type Layout = 'horizontal' | 'vertical';
  let layout = $state<Layout>(readStored(LAYOUT_KEY) === 'vertical' ? 'vertical' : 'horizontal');
  // The chart style (ADR-0075): its look, and its text direction as the starting layout when the person has not chosen one here.
  const style = $derived(chartStyle('ziwei', chartLanguage()));
  const styled = untrack(() => readStored(LAYOUT_KEY) === null);
  $effect(() => {
    const text = style?.layout['ziwei.text'];
    if (styled && (text === 'vertical' || text === 'horizontal')) layout = text;
  });
  let gods = $state(readStored(GODS_KEY) === 'on');
  let period = $state<ZiweiPeriodName>('natal');
  let pinned = $state<string | null>(null);

  const palaceKey = (index: number) => `ziwei.palace.${palaceBranch(index)}`;
  const KEY_INDEX = new Map(Array.from({ length: 12 }, (_, i) => [palaceKey(i), i]));
  const flyFrom = $derived(pinned === null ? undefined : KEY_INDEX.get(pinned));
  // What this picture shows now, for "Save as a picture" (ADR-0073).
  const picture = pictureState();
  $effect(() => {
    if (picture) picture.ziwei = { period, layout, gods, flyFrom };
  });
  $effect(() => () => {
    if (picture) picture.ziwei = null;
  });

  const scene = $derived(
    ziweiScene(payload, t, chartLanguage() === 'en', schoolLabel, {
      layout,
      period,
      showGods: gods,
      ...(flyFrom === undefined ? {} : { flyFrom }),
      style,
    }),
  );

  // A mark's label is its table row; in a period view the period's name for the palace goes first.
  const marks = $derived(
    palaceCards.map((c, n) => {
      const index = rows[n]?.index ?? 0;
      const row = `${c.title} ${c.side}${c.rows.length ? `: ${c.rows.map(([k, v]) => `${k} ${v}`).join('; ')}` : ''}`;
      const role = period === 'natal' ? undefined : h[period]?.palaceNames[index];
      const name = PERIOD_LABEL.find(([k]) => k === period)?.[1];
      return {
        key: palaceKey(index),
        label: role && name ? `${t(name)} ${role}: ${row}` : row,
      };
    }),
  );
  /** Arrow keys follow the grid as the palaces sit on it (the centre is skipped); Home is 命宫, the first row of the table. */
  function navigate(key: string, direction: Direction): string {
    const from = KEY_INDEX.get(key);
    if (from === undefined) return key;
    if (direction === 'Home') return palaceKey(rows[0]?.index ?? from);
    const step: Partial<Record<Direction, readonly [number, number]>> = {
      Up: [-1, 0],
      Down: [1, 0],
      Left: [0, -1],
      Right: [0, 1],
    };
    const [dr, dc] = step[direction] ?? [0, 0]; // End has no meaning on the grid: stay
    return palaceKey(neighbour(from, dr, dc));
  }
  /** The 飞化 lines belong with the palace they fly from. */
  const flyingKeys = $derived(
    scene?.layers.find((l) => l.name === 'flying')?.nodes.map((n) => n.key) ?? [],
  );
  const also = (key: string) => (key === pinned ? flyingKeys : []);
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

  {#if !print}
    <div class="view">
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
  {/if}

  {#if view === 'grid' && scene}
    <SceneFigure
      {scene}
      palette={style?.palette ?? null}
      caption={t('charts.zw.fig.caption')}
      tableId="{uid}-twin"
      {marks}
      {navigate}
      {also}
      layers={[{ name: 'flying', label: t('charts.zw.fly'), on: false }]}
      storageKey="ziwei"
      bind:pinned
      note={t('charts.zw.fig.note')}
    >
      {#snippet toolbar()}
        <Segmented
          size="sm"
          label={t('charts.zw.period')}
          options={PERIOD_LABEL.map(([value, m]) => ({ value, label: t(m) }))}
          bind:value={period}
        />
        <Segmented
          size="sm"
          label={t('charts.zw.layout')}
          options={[
            { value: 'horizontal', label: t('charts.zw.layout.horizontal') },
            { value: 'vertical', label: t('charts.zw.layout.vertical') },
          ]}
          bind:value={layout}
          onchange={(v) => writeStored(LAYOUT_KEY, v)}
        />
        <label class="check">
          <input
            type="checkbox"
            bind:checked={gods}
            onchange={() => writeStored(GODS_KEY, gods ? 'on' : 'off')}
          />
          <span>{t('charts.zw.gods')}</span>
        </label>
      {/snippet}
    </SceneFigure>
  {/if}

  <!-- The text twin of the picture: the skip link leads here (the blocks on a phone, the table on a wide screen). -->
  <div class="twin" id="{uid}-twin">
    <StackedRows caption={t('charts.zw.palaces')} cards={palaceCards} {lang} />

    <div class="calc-wide">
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
              <th scope="col">{t('charts.col.decadal')}</th>
              <th scope="col">{t('charts.col.stage')}</th>
              <th scope="col">{t('charts.col.gods')}</th>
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
                <td>{decadal(p)}</td>
                <td>{p.changsheng12}</td>
                <td>{godsText(p)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    </div>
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
  .check {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 24px;
    font-size: var(--fs-sm);
  }
  @media (pointer: coarse) {
    .check {
      min-height: var(--tap);
    }
  }
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
</style>
