<script lang="ts">
  // 八字 (SPEC §12.5): the four pillars with their ten gods and hidden stems, the day master, the element
  // counts, the luck cycles (大运) and the year read at the as-of date. Characters are the calculation's.
  import type { BaziPayload, WesternPayload } from '@seshatlas/core';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import BaziPillars from './BaziPillars.svelte';
  import BaziSky from './BaziSky.svelte';
  import { type Position, rowText } from './bazi-figure.js';
  import { baziWords } from './bazi-words.js';
  import StackedRows from './StackedRows.svelte';

  let {
    payload,
    western,
    schoolLabel,
  }: {
    payload: BaziPayload;
    /** The western chart of the same person, when it can be had: the sky at birth is drawn from its positions. */
    western?: WesternPayload | null | undefined;
    schoolLabel?: ((pack: string | null, school: string | null) => string) | undefined;
  } = $props();
  const { t, lang: langOf, zh, god, elem } = baziWords();
  const lang = $derived(langOf());
  const uid = $props.id();

  const POSITIONS = ['year', 'month', 'day', 'hour'] as const;
  const pillars = $derived(POSITIONS.map((k) => ({ k, p: payload.pillars[k] })));
  const dm = $derived(payload.day_master);
  const luck = $derived(payload.da_yun);
  const ly = $derived(payload.liu_nian);
  const elements = $derived(
    Object.keys(payload.element_counts.visible) as (keyof typeof payload.element_counts.visible)[],
  );
  const hidden = (p: BaziPayload['pillars']['year']) =>
    p.hidden_stems
      .map((s, i) => `${zh(s)}${p.ten_gods_hidden[i] ? ` ${god(p.ten_gods_hidden[i] ?? '')}` : ''}`)
      .join('、');
  // "Options used": the settings' own labels; the pack and school the chart was made with are those recorded in it.
  const options = $derived.by(() => {
    const o = payload.options;
    const cd = payload.chart_data;
    const yn = (v: boolean) => t(v ? 'charts.yes' : 'charts.no');
    const out = [
      `${t('charts.opt.lateZi')}: ${yn(o.late_zi_next_day)}`,
      `${t('charts.set.yunMethod')}: ${t(o.yun_method === 'minute' ? 'charts.set.yun.minute' : 'charts.set.yun.three_days')}`,
      `${t('charts.set.jieBoundary')}: ${t(o.jie_boundary === 'day' ? 'charts.set.jie.day' : 'charts.set.jie.exact')}`,
      `${t('charts.set.baziTrueSolar')}: ${yn(o.true_solar_time === true)}`,
      `${t('charts.set.showNayin')}: ${yn(o.show_nayin === true)}`,
      `${t('charts.set.showStages')}: ${yn(o.show_twelve_stages === true)}`,
    ];
    if (cd) {
      if (cd.school)
        out.push(`${t('charts.zw.school')}: ${schoolLabel?.(cd.pack, cd.school) ?? cd.school}`);
      out.push(`${t('charts.zw.pack')}: ${cd.pack ?? t('charts.we.packBuiltIn')}`);
    }
    return out.join('; ');
  });
  const extras = $derived(
    [
      payload.options.show_nayin ? (['nayin', 'charts.bz.nayin'] as const) : null,
      payload.options.show_twelve_stages ? (['twelve_stage', 'charts.bz.stage'] as const) : null,
    ].filter((x) => x !== null),
  );
  // The phone layout of the pillars table: one block per pillar.
  const pillarCards = $derived(
    pillars.map(({ k, p }) => ({
      key: k,
      title: t(`charts.bz.${k}` as MessageKey),
      plainTitle: true,
      side: zh(p.ganzhi),
      rows: [
        [t('charts.bz.tenGod'), god(p.ten_god_stem)],
        [t('charts.bz.hidden'), hidden(p)],
        [t('charts.bz.element'), `${elem(p.stem_element)} / ${elem(p.branch_element)}`],
        ...extras.map(([field, label]) => [t(label), zh(p[field] ?? '')] as [string, string]),
      ].filter(([, value]) => value) as [string, string][],
    })),
  );
  const luckCards = $derived(
    luck.cycles.map((c, i) => ({
      key: String(i),
      title: zh(c.ganzhi),
      side: ly.da_yun_index === i ? `(${t('charts.bz.current')})` : undefined,
      current: ly.da_yun_index === i,
      rows: [
        [t('charts.bz.tenGod'), god(c.ten_god_stem)],
        [t('charts.bz.ages'), `${c.start_age}–${c.end_age}`, true],
        [t('charts.bz.years'), `${c.start_year}–${c.end_year}`, true],
      ] as [string, string, boolean?][],
    })),
  );
  // The marks of the pillars picture carry the words of these rows (the blocks on a phone, the table on a wide screen).
  const pillarLabels = $derived(
    Object.fromEntries(pillarCards.map((c) => [c.key, rowText(c)])) as Record<Position, string>,
  );
  const cycleLabels = $derived(luckCards.map(rowText));
</script>

<div class="chart">
  <BaziPillars {payload} {pillarLabels} {cycleLabels} tableId="{uid}-twin" />
  <BaziSky {payload} {western} />

  <dl>
    <div>
      <dt>{t('charts.bz.dayMaster')}</dt>
      <dd {lang}>{t('charts.bz.dayMasterValue', { stem: zh(dm.stem), element: elem(dm.element), yinyang: zh(dm.yin_yang) })}</dd>
    </div>
    <div>
      <dt>{t('charts.bz.yearly')}</dt>
      <dd {lang}>{t('charts.bz.yearlyValue', { year: String(ly.year), ganzhi: zh(ly.ganzhi), tenGod: god(ly.ten_god_stem), age: ly.age })}</dd>
    </div>
  </dl>

  <!-- The text twin of the pillars picture (pillars, counts, cycles): the skip link leads here. -->
  <div class="twin" id="{uid}-twin">
    <StackedRows caption={t('charts.bz.pillars')} cards={pillarCards} {lang} />

    <div class="calc-wide">
      <ScrollRegion label={t('charts.bz.pillars')} hint={t('charts.scroll')}>
        <table class="calc">
          <caption>{t('charts.bz.pillars')}</caption>
          <thead>
            <tr>
              <td></td>
              {#each pillars as { k } (k)}<th scope="col">{t(`charts.bz.${k}` as MessageKey)}</th>{/each}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{t('charts.bz.ganzhi')}</th>
              {#each pillars as { k, p } (k)}<td {lang}>{zh(p.ganzhi)}</td>{/each}
            </tr>
            <tr>
              <th scope="row">{t('charts.bz.tenGod')}</th>
              {#each pillars as { k, p } (k)}<td {lang}>{god(p.ten_god_stem)}</td>{/each}
            </tr>
            <tr>
              <th scope="row">{t('charts.bz.hidden')}</th>
              {#each pillars as { k, p } (k)}<td {lang}>{hidden(p)}</td>{/each}
            </tr>
            <tr>
              <th scope="row">{t('charts.bz.element')}</th>
              {#each pillars as { k, p } (k)}<td {lang}>{elem(p.stem_element)} / {elem(p.branch_element)}</td>{/each}
            </tr>
            {#each extras as [field, label] (field)}
              <tr>
                <th scope="row">{t(label)}</th>
                {#each pillars as { k, p } (k)}<td {lang}>{zh(p[field] ?? '')}</td>{/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
    </div>

    <ScrollRegion label={t('charts.bz.counts')} hint={t('charts.scroll')}>
      <table class="calc">
        <caption>{t('charts.bz.counts')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('charts.bz.element1')}</th>
            <th scope="col">{t('charts.bz.visible')}</th>
            <th scope="col">{t('charts.bz.withHidden')}</th>
          </tr>
        </thead>
        <tbody>
          {#each elements as e (e)}
            <tr>
              <th scope="row" {lang}>{elem(e)}</th>
              <td>{payload.element_counts.visible[e]}</td>
              <td>{payload.element_counts.with_hidden_stems[e]}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>

    <section aria-labelledby="bz-luck">
      <h4 id="bz-luck">{t('charts.bz.luck')}</h4>
      <p class="meta">{t('charts.bz.direction', { forward: String(luck.forward), age: luck.start_age, date: luck.start_date })}</p>
      <StackedRows caption={t('charts.bz.luck')} cards={luckCards} {lang} hideCaption />
      <div class="calc-wide">
        <ScrollRegion label={t('charts.bz.luck')} hint={t('charts.scroll')}>
          <table class="calc">
            <caption class="visually-hidden">{t('charts.bz.luck')}</caption>
            <thead>
              <tr>
                <th scope="col">{t('charts.bz.cycle')}</th>
                <th scope="col">{t('charts.bz.tenGod')}</th>
                <th scope="col">{t('charts.bz.ages')}</th>
                <th scope="col">{t('charts.bz.years')}</th>
              </tr>
            </thead>
            <tbody>
              {#each luck.cycles as c, i (i)}
                {@const now = ly.da_yun_index === i}
                <tr aria-current={now ? 'true' : undefined}>
                  <th scope="row" {lang}>{zh(c.ganzhi)}{#if now}{' '}<span class="now">({t('charts.bz.current')})</span>{/if}</th>
                  <td {lang}>{god(c.ten_god_stem)}</td>
                  <td>{c.start_age}–{c.end_age}</td>
                  <td>{c.start_year}–{c.end_year}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </ScrollRegion>
      </div>
      {#if ly.da_yun_index === null}<p class="meta">{t('charts.bz.before')}</p>{/if}
    </section>
  </div>
  <p class="meta">{t('charts.options')}: {options}</p>
</div>

<style>
  .chart {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  h4 {
    font-size: var(--fs-md);
    margin-bottom: var(--sp-1);
  }
  dl {
    display: grid;
    gap: var(--sp-1);
    margin: 0;
  }
  dl div {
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
  tr[aria-current='true'] th,
  tr[aria-current='true'] td {
    font-weight: var(--fw-medium);
    background: var(--c-paper-sunken);
  }
  .now {
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
  }
</style>
