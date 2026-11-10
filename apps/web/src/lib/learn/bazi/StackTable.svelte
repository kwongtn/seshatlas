<script lang="ts">
  // The text twin of the pictures (plan 5.2, 7): every fact they show, as tables, and the accessible alternative to them. The natal pillars,
  // the 大运 with the 起运 and the cycle holding the instant, and the flowing pillars of the layer chosen with their 十神 (of the stem and of
  // the hidden stems), their 五行, their 纳音 and 十二长生 when the person's options show them, and the span of each to the second. Built from
  // the same data as the pictures (`facts.ts`). Names, 干支, numbers and dates only: no row says what a pillar, a 十神 or a cycle means (P2).
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import ScrollRegion from '../../methods/ScrollRegion.svelte';
  import { edge, type PillarFact } from './facts.js';
  import type { BaziLab } from './lab.svelte.js';
  import { COLUMN_LABEL, type FlowColumn } from './layers.js';
  import type { StackView } from './view.svelte.js';

  let { lab, view, id }: { lab: BaziLab; view: StackView; id: string } = $props();
  const tw = $derived(view.w.t);
  const lang = $derived(view.w.lang());
  const facts = $derived(view.facts);
  const hidden = (p: PillarFact) =>
    p.hidden.map((h) => `${h.stem}${h.god ? ` ${h.god}` : ''}`).join('、');
  const POS: Record<string, MessageKey> = {
    year: 'charts.bz.year',
    month: 'charts.bz.month',
    day: 'charts.bz.day',
    hour: 'charts.bz.hour',
  };
  const colName = (p: PillarFact) =>
    POS[p.id] ? tw(POS[p.id] as MessageKey) : t(COLUMN_LABEL[p.id as FlowColumn]);
  const extras = (rows: PillarFact[]) => ({
    nayin: rows.some((p) => p.nayin),
    stage: rows.some((p) => p.stage),
  });
</script>

<div class="twin" {id} tabindex="-1">
  {#if facts}
    {@const natalExtras = extras(facts.natal)}
    <ScrollRegion label={tw('charts.bz.pillars')} hint={tw('charts.scroll')}>
      <table class="calc" data-testid="natal-table">
        <caption>{tw('charts.bz.pillars')}</caption>
        <thead>
          <tr>
            <td></td>
            {#each facts.natal as p (p.id)}<th scope="col">{colName(p)}</th>{/each}
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">{tw('charts.bz.ganzhi')}</th>
            {#each facts.natal as p (p.id)}<td {lang}>{p.ganzhi}</td>{/each}
          </tr>
          <tr>
            <th scope="row">{tw('charts.bz.tenGod')}</th>
            {#each facts.natal as p (p.id)}<td {lang}>{p.god}</td>{/each}
          </tr>
          <tr>
            <th scope="row">{tw('charts.bz.hidden')}</th>
            {#each facts.natal as p (p.id)}<td {lang}>{hidden(p)}</td>{/each}
          </tr>
          <tr>
            <th scope="row">{tw('charts.bz.element')}</th>
            {#each facts.natal as p (p.id)}<td {lang}>{p.elements}</td>{/each}
          </tr>
          {#if natalExtras.nayin}
            <tr>
              <th scope="row">{tw('charts.bz.nayin')}</th>
              {#each facts.natal as p (p.id)}<td {lang}>{p.nayin}</td>{/each}
            </tr>
          {/if}
          {#if natalExtras.stage}
            <tr>
              <th scope="row">{tw('charts.bz.stage')}</th>
              {#each facts.natal as p (p.id)}<td {lang}>{p.stage}</td>{/each}
            </tr>
          {/if}
        </tbody>
      </table>
    </ScrollRegion>
    {#if facts.hourMissing}
      <p class="note" role="note" data-testid="no-hour">
        {t('learn.bz.noTime')}
        {#if facts.vary.length}{t('learn.bz.vary', { pillars: facts.vary.map((k) => tw(POS[k] as MessageKey)).join('、') })}{/if}
      </p>
    {/if}

    <section aria-labelledby="{id}-luck">
      <h3 id="{id}-luck">{tw('charts.bz.luck')}</h3>
      <p class="meta" data-testid="yun-line">
        {t('learn.bz.yun', {
          direction: t(facts.forward ? 'learn.bz.yun.forward' : 'learn.bz.yun.backward'),
          age: facts.startAge,
          years: facts.start.years,
          months: facts.start.months,
          days: facts.start.days,
          hours: facts.start.hours,
          date: facts.startDate,
        })}
        {#if facts.approximate}{t('learn.bz.yun.approximate')}{/if}
      </p>
      <p class="meta">{t('learn.bz.yun.run')}</p>
      <ScrollRegion label={tw('charts.bz.luck')} hint={tw('charts.scroll')}>
        <table class="calc" data-testid="cycle-table">
          <caption class="visually-hidden">{tw('charts.bz.luck')}</caption>
          <thead>
            <tr>
              <th scope="col">{tw('charts.bz.cycle')}</th>
              <th scope="col">{tw('charts.bz.tenGod')}</th>
              <th scope="col">{tw('charts.bz.ages')}</th>
              <th scope="col">{tw('charts.bz.years')}</th>
            </tr>
          </thead>
          <tbody>
            {#each facts.cycles as c (c.index)}
              <tr aria-current={c.current ? 'true' : undefined} data-cycle={c.index}>
                <th scope="row" {lang}>{c.ganzhi}{#if c.current}{' '}<span class="now">({tw('charts.bz.current')})</span>{/if}</th>
                <td {lang}>{c.god}</td>
                <td>{c.ages}</td>
                <td>{c.years}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </ScrollRegion>
      <p class="meta" data-testid="cycle-span">
        {#if facts.cycleSpan}
          {t('learn.bz.cycleSpan', { from: edge(facts.cycleSpan.from), to: edge(facts.cycleSpan.to) })}
        {:else}
          {t(facts.phase === 'after_last' ? 'learn.bz.outside.after' : 'learn.bz.outside.before')}
        {/if}
      </p>
    </section>

    {#if facts.flow.length > 0}
      {@const flowExtras = extras(facts.flow)}
      <ScrollRegion label={t('learn.bz.table.flow')} hint={tw('charts.scroll')}>
        <table class="calc" data-testid="flow-table">
          <caption>{t('learn.bz.table.flow')}</caption>
          <thead>
            <tr>
              <td></td>
              {#each facts.flow as p (p.id)}<th scope="col" data-column={p.id}>{colName(p)}</th>{/each}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th scope="row">{tw('charts.bz.ganzhi')}</th>
              {#each facts.flow as p (p.id)}<td {lang}>{p.ganzhi}</td>{/each}
            </tr>
            <tr>
              <th scope="row">{tw('charts.bz.tenGod')}</th>
              {#each facts.flow as p (p.id)}<td {lang}>{p.god}</td>{/each}
            </tr>
            <tr>
              <th scope="row">{tw('charts.bz.hidden')}</th>
              {#each facts.flow as p (p.id)}<td {lang}>{hidden(p)}</td>{/each}
            </tr>
            <tr>
              <th scope="row">{tw('charts.bz.element')}</th>
              {#each facts.flow as p (p.id)}<td {lang}>{p.elements}</td>{/each}
            </tr>
            {#if flowExtras.nayin}
              <tr>
                <th scope="row">{tw('charts.bz.nayin')}</th>
                {#each facts.flow as p (p.id)}<td {lang}>{p.nayin}</td>{/each}
              </tr>
            {/if}
            {#if flowExtras.stage}
              <tr>
                <th scope="row">{tw('charts.bz.stage')}</th>
                {#each facts.flow as p (p.id)}<td {lang}>{p.stage}</td>{/each}
              </tr>
            {/if}
            <tr data-row="from">
              <th scope="row">{t('learn.bz.row.from')}</th>
              {#each facts.flow as p (p.id)}<td class="when">{edge(p.from)}</td>{/each}
            </tr>
            <tr data-row="to">
              <th scope="row">{t('learn.bz.row.to')}</th>
              {#each facts.flow as p (p.id)}<td class="when">{edge(p.to)}</td>{/each}
            </tr>
          </tbody>
        </table>
      </ScrollRegion>
      <p class="meta">{t('learn.bz.table.spans')}</p>
    {:else if lab.layerId === 'xiaoyun'}
      <p class="note" role="status">{t('learn.bz.noXiaoyun')}</p>
    {:else if lab.layerId === 'dayun'}
      <p class="meta">{t('learn.bz.table.dayunOnly')}</p>
    {/if}
  {:else}
    <p class="meta" role="status">{lab.blockedText() ?? t('learn.bz.loading')}</p>
  {/if}
</div>

<style>
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  h3 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-md);
  }
  .meta,
  .note {
    margin: 0;
    font-size: var(--fs-sm);
  }
  .note {
    border-inline-start: 3px solid var(--c-line-strong);
    padding-inline-start: var(--sp-2);
    color: var(--c-ink-muted);
  }
  .when {
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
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
