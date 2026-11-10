<script lang="ts">
  // The 八字 time stack (M8.5 L6b, ADR-0098): a sandbox person, the layer bar, one scrubber per unit, the natal four pillars with the 大运 strip,
  // the flowing pillars under them, and the tables that say the same in words. It opens at day granularity and goes live when 时辰 is chosen,
  // until a control is taken hold of. Everything shown is mechanics: names, 干支, 十神, spans. Nothing says what a pillar, a 十神 or a cycle
  // means for a person (P2). The `learn` and `charts` catalog areas are loaded by the route before this is mounted.
  import { onDestroy, untrack } from 'svelte';
  import Button from '../../components/Button.svelte';
  import Page from '../../components/Page.svelte';
  import Segmented from '../../components/Segmented.svelte';
  import Titled from '../../components/Titled.svelte';
  import Hint from '../../help/Hint.svelte';
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import ClockReadout from '../ClockReadout.svelte';
  import { type Clock, realClock } from '../clock.js';
  import GranularitySelector from '../GranularitySelector.svelte';
  import LiveControls from '../LiveControls.svelte';
  import LiveRegion from '../LiveRegion.svelte';
  import ReduceMotionSwitch from '../ReduceMotionSwitch.svelte';
  import type { BaziBirth } from '../sandbox.js';
  import type { Visibility } from '../visibility.js';
  import BirthForm from './BirthForm.svelte';
  import { type FetchError, type FlowFetcher, fetchFlow } from './flow-client.js';
  import LayerBar from './LayerBar.svelte';
  import { BaziLab } from './lab.svelte.js';
  import Scrubbers from './Scrubbers.svelte';
  import StackPicture from './StackPicture.svelte';
  import StackTable from './StackTable.svelte';
  import { stackView } from './view.svelte.js';

  interface Props {
    /** The fragment as the page opened. */
    hash?: string;
    /** Writes the fragment without a navigation (the route passes SvelteKit's `replaceState`). */
    writeFragment?: (hash: string) => void;
    /** Tests: another clock, fetcher and visibility. */
    clock?: Clock;
    fetcher?: FlowFetcher;
    visibility?: Visibility;
    viewerZone?: string | undefined;
    /** A loaded person's birth in place of the sandbox person (the shell reads it into memory); read once, at open. */
    birth?: BaziBirth | undefined;
    /** The tab title when it is not the stack's name (the shell names a loaded person there unless the name is hidden). */
    docTitle?: string | undefined;
  }
  let {
    hash = '',
    writeFragment,
    clock = realClock,
    fetcher = fetchFlow,
    visibility,
    viewerZone: viewer,
    birth,
    docTitle,
  }: Props = $props();

  const uid = $props.id();
  const tableId = `${uid}-tables`;
  const keysId = `${uid}-keys`;

  const lab = untrack(
    () =>
      new BaziLab({
        clock,
        send: fetcher,
        hash,
        ...(writeFragment ? { writeFragment } : {}),
        ...(visibility ? { visibility } : {}),
        ...(viewer !== undefined ? { viewerZone: viewer } : {}),
        ...(birth ? { birth } : {}),
      }),
  );
  onDestroy(() => lab.destroy());
  const view = stackView(lab);
  // Pause, Follow now and Freeze belong to the kit's LiveControls, which talk to the scene; the lab learns of the mode from here.
  $effect(() => {
    void lab.scene.mode;
    untrack(() => lab.modeChanged());
  });

  const errorText = (e: FetchError): string => {
    if (e.kind === 'offline') return t('learn.bz.err.offline');
    if (e.kind === 'rate_limited') return t('learn.bz.err.rate', { seconds: e.retryAfterS });
    const key = `learn.bz.err.${e.kind === 'typed' ? e.code : 'other'}` as MessageKey;
    const text = t(key);
    return text === key
      ? t('learn.bz.err.other', { code: e.kind === 'typed' ? e.code : e.status })
      : text;
  };
  const options = $derived(lab.optionsInUse);
  const yn = (v: boolean | undefined) => view.w.t(v ? 'charts.yes' : 'charts.no');
  const speeds = [
    { value: '1', label: '1×' },
    { value: '2', label: '2×' },
    { value: '4', label: '4×' },
  ] as const;
  let speed = $state<'1' | '2' | '4'>('1');
</script>

<Page title={t('learn.bz.title')} {docTitle} lead={t('learn.bz.lead')} width="wide">
  <p class="sandbox" role="note">
    {birth ? t('learn.shell.person.labNote') : t('learn.bz.sandbox', { place: t('learn.bz.sample.place') })}
  </p>

  <section class="block" aria-labelledby="{uid}-birth">
    <h2 id="{uid}-birth">{t('learn.bz.h.birth')}</h2>
    <BirthForm {lab} loaded={birth !== undefined} />
  </section>

  <section class="block" aria-labelledby="{uid}-clock">
    <h2 id="{uid}-clock">{t('learn.bz.h.clock')}</h2>
    <ClockReadout text={lab.clockText} mode={lab.scene.mode} />
    <LiveControls
      scene={lab.scene}
      onfreeze={() => lab.froze()}
      onread={() => lab.announcer.read(lab.summary())}
    />
    <p class="line">{t('learn.bz.live.note')} <Hint term="app:learn-live" subject="chart" /></p>
    <ReduceMotionSwitch motion={lab.motion} />
  </section>

  <section class="block" aria-labelledby="{uid}-step">
    <h2 id="{uid}-step">{t('learn.bz.h.step')}</h2>
    <GranularitySelector
      plan={lab.plan}
      value={lab.unit}
      extension={true}
      onchange={(u) => lab.setUnit(u)}
    />
    <p class="line" role="note" data-testid="ends-at-shichen">{t('learn.bz.fine.none')}</p>
  </section>

  {#if lab.blocked}
    <p class="blocked" role="status" data-testid="blocked">{lab.blockedText()}</p>
  {:else}
    <section class="block" aria-labelledby="{uid}-layers">
      <Titled term="app:learn-bazi-layers" subject="chart"><h2 id="{uid}-layers">{t('learn.bz.h.layers')}</h2></Titled>
      <LayerBar layers={lab.layersShown} value={lab.layerId} onchange={(l) => lab.setLayer(l)} />
    </section>

    <div class="layout">
      <section class="block scrub" aria-labelledby="{uid}-units">
        <h2 id="{uid}-units">{t('learn.bz.h.units')}</h2>
        <p class="line" id={keysId}>{t('learn.bz.keys')}</p>
        <Segmented
          size="lg"
          label={t('learn.bz.speed')}
          options={speeds}
          bind:value={speed}
          onchange={(v) => (lab.speed = Number(v) as 1 | 2 | 4)}
        />
        <Scrubbers {lab} helpId={keysId} />
      </section>

      <section class="block chart" aria-labelledby="{uid}-chart">
        <h2 id="{uid}-chart">{t('learn.bz.h.chart')}</h2>
        <StackPicture {lab} {view} {tableId} />
      </section>

      <section class="block twin" aria-labelledby="{uid}-table-h">
        <h2 id="{uid}-table-h">{t('learn.bz.h.table')}</h2>
        <StackTable {lab} {view} id={tableId} />
      </section>
    </div>
  {/if}

  <section class="block" aria-labelledby="{uid}-notes" data-testid="notes">
    <h2 id="{uid}-notes">{t('learn.bz.h.notes')}</h2>
    <ul>
      {#if lab.error}
        <li data-testid="error"><span role="status">
          {errorText(lab.error)}
          {#if lab.error.kind !== 'rate_limited'}
            <Button size="sm" variant="secondary" onclick={() => lab.retry()}>{t('learn.bz.err.retry')}</Button>
          {/if}</span>
        </li>
      {/if}
      {#if lab.phase}
        <li><span role="status">{t(lab.phase === 'before_first' ? 'learn.bz.outside.before' : 'learn.bz.outside.after')}</span></li>
      {/if}
      {#if lab.stale || (lab.busy && !lab.shown)}<li><span role="status">{t('learn.bz.loading')}</span></li>{/if}
      {#if options?.noTime}<li data-testid="no-time">{t('learn.bz.noTime')}</li>{/if}
    </ul>
    {#if options}
      <p class="line" data-testid="options-in-use">
        <strong>{t('learn.bz.options.label')}:</strong>
        {t('learn.bz.options.line', {
          school: options.school ?? t('learn.bz.options.builtIn'),
          pack: options.pack ?? t('learn.bz.options.builtIn'),
          method: view.w.t(options.options.yun_method === 'minute' ? 'charts.set.yun.minute' : 'charts.set.yun.three_days'),
          jie: view.w.t(options.options.jie_boundary === 'day' ? 'charts.set.jie.day' : 'charts.set.jie.exact'),
          lateZi: yn(options.options.late_zi_next_day),
          nayin: yn(options.options.show_nayin === true),
          stages: yn(options.options.show_twelve_stages === true),
          zone: options.options.as_of_tz,
        })}
        {t('learn.bz.options.solar', { state: yn(options.options.true_solar_time === true), zone: options.options.as_of_tz })}
        {t('learn.bz.options.yunNote')}
      </p>
    {/if}
  </section>

  <LiveRegion announcer={lab.announcer} />
</Page>

<style>
  .sandbox,
  .blocked {
    margin: 0 0 var(--sp-4);
    padding: var(--sp-2) var(--sp-3);
    border-inline-start: 3px solid var(--c-line-strong);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    margin-block-end: var(--sp-5);
  }
  .line {
    margin: 0;
    font-size: var(--fs-sm);
  }
  .layout {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
    font-size: var(--fs-sm);
  }
</style>
