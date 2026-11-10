<script lang="ts">
  // The 紫微 time stack (M8.5 L6a, ADR-0097): a sandbox person, the layer bar, one scrubber per unit, the palace picture with the 四化
  // arrows, and the layer table that says the same in words. It opens at day granularity and goes live when 时辰 or finer is chosen, until
  // a control is taken hold of. Everything shown is mechanics: names, indexes, 干支, which star flies where. Nothing says what a palace, a
  // star or a layer means for a person (P2). The `learn` and `charts` catalog areas are loaded by the route before this is mounted.
  import { onDestroy, untrack } from 'svelte';
  import { chartT } from '../../charts/language.js';
  import { ZIWEI_OPTION_LABEL, ziweiOptionValue } from '../../charts/scene-words.js';
  import Button from '../../components/Button.svelte';
  import Page from '../../components/Page.svelte';
  import Segmented from '../../components/Segmented.svelte';
  import Titled from '../../components/Titled.svelte';
  import Hint from '../../help/Hint.svelte';
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import ClockReadout from '../ClockReadout.svelte';
  import { type Clock, realClock } from '../clock.js';
  import type { FrameHost } from '../frame-loop.js';
  import GranularitySelector from '../GranularitySelector.svelte';
  import LiveControls from '../LiveControls.svelte';
  import LiveRegion from '../LiveRegion.svelte';
  import ReduceMotionSwitch from '../ReduceMotionSwitch.svelte';
  import type { ZiweiBirth } from '../sandbox.js';
  import type { Visibility } from '../visibility.js';
  import BirthForm from './BirthForm.svelte';
  import { type FetchError, type FlowFetcher, fetchFlow } from './flow-client.js';
  import LayerBar from './LayerBar.svelte';
  import LayerTable from './LayerTable.svelte';
  import { ZiweiLab } from './lab.svelte.js';
  import { layersShown } from './layers.js';
  import Scrubbers from './Scrubbers.svelte';
  import StackPicture from './StackPicture.svelte';

  interface Props {
    /** The fragment as the page opened. */
    hash?: string;
    /** Writes the fragment without a navigation (the route passes SvelteKit's `replaceState`). */
    writeFragment?: (hash: string) => void;
    /** Tests: another clock, fetcher, frame host and visibility. */
    clock?: Clock;
    fetcher?: FlowFetcher;
    frameHost?: FrameHost;
    visibility?: Visibility;
    viewerZone?: string | undefined;
    /** A loaded person's birth in place of the sandbox person (the shell reads it into memory); read once, at open. */
    birth?: ZiweiBirth | undefined;
    /** The tab title when it is not the stack's name (the shell names a loaded person there unless the name is hidden). */
    docTitle?: string | undefined;
  }
  let {
    hash = '',
    writeFragment,
    clock = realClock,
    fetcher = fetchFlow,
    frameHost,
    visibility,
    viewerZone: viewer,
    birth,
    docTitle,
  }: Props = $props();

  const uid = $props.id();
  const tc = chartT();
  const tableId = `${uid}-layer`;
  const keysId = `${uid}-keys`;

  const lab = untrack(
    () =>
      new ZiweiLab({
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
  // Pause, Follow now and Freeze belong to the kit's LiveControls, which talk to the scene; the lab learns of the mode from here.
  $effect(() => {
    void lab.scene.mode;
    untrack(() => lab.modeChanged());
  });

  const errorText = (e: FetchError): string => {
    if (e.kind === 'offline') return t('learn.zw.err.offline');
    if (e.kind === 'rate_limited') return t('learn.zw.err.rate', { seconds: e.retryAfterS });
    const key = `learn.zw.err.${e.kind === 'typed' ? e.code : 'other'}` as MessageKey;
    const text = t(key);
    return text === key
      ? t('learn.zw.err.other', { code: e.kind === 'typed' ? e.code : e.status })
      : text;
  };
  const options = $derived(lab.optionsInUse);
  const optionLine = (k: string, v: unknown) =>
    `${ZIWEI_OPTION_LABEL[k] ? tc(ZIWEI_OPTION_LABEL[k]) : k}: ${ziweiOptionValue(tc, k, v)}`;
  const CHOSEN = [
    'year_divide',
    'horoscope_divide',
    'age_divide',
    'late_zi_next_day',
    'fix_leap',
  ] as const;
  const speeds = [
    { value: '1', label: '1×' },
    { value: '2', label: '2×' },
    { value: '4', label: '4×' },
  ] as const;
  let speed = $state<'1' | '2' | '4'>('1');
</script>

<Page title={t('learn.zw.title')} {docTitle} lead={t('learn.zw.lead')} width="wide">
  <p class="sandbox" role="note">
    {birth ? t('learn.shell.person.labNote') : t('learn.zw.sandbox', { place: t('learn.zw.sample.place') })}
  </p>

  <section class="block" aria-labelledby="{uid}-birth">
    <h2 id="{uid}-birth">{t('learn.zw.h.birth')}</h2>
    <BirthForm {lab} loaded={birth !== undefined} />
  </section>

  <section class="block" aria-labelledby="{uid}-clock">
    <h2 id="{uid}-clock">{t('learn.zw.h.clock')}</h2>
    <ClockReadout text={lab.clockText} mode={lab.scene.mode} />
    <LiveControls
      scene={lab.scene}
      onfreeze={() => lab.froze()}
      onread={() => lab.announcer.read(lab.summary())}
    />
    <p class="line">{t('learn.zw.live.note')} <Hint term="app:learn-live" subject="chart" /></p>
    <ReduceMotionSwitch motion={lab.motion} />
  </section>

  <section class="block" aria-labelledby="{uid}-step">
    <h2 id="{uid}-step">{t('learn.zw.h.step')}</h2>
    <GranularitySelector
      plan={lab.plan}
      value={lab.unit}
      extension={lab.extension}
      extensionHelp="app:learn-extension-layers"
      onchange={(u) => lab.setUnit(u)}
      onextensionchange={(on) => lab.setExtension(on)}
    />
    {#if lab.extension}
      <p class="line" role="note">{t('learn.zw.fine.clockOnly')}</p>
      <p class="line" role="note">{t('learn.zw.fine.finer')}</p>
    {/if}
  </section>

  {#if lab.blocked}
    <p class="blocked" role="status" data-testid="blocked">{lab.blockedText()}</p>
  {:else}
    <section class="block" aria-labelledby="{uid}-layers">
      <Titled term="app:learn-ziwei-layers" subject="chart"><h2 id="{uid}-layers">{t('learn.zw.h.layers')}</h2></Titled>
      <LayerBar
        layers={layersShown(lab.extension)}
        value={lab.layerId}
        onchange={(l) => lab.setLayer(l)}
      />
    </section>

    <div class="layout">
      <section class="block scrub" aria-labelledby="{uid}-units">
        <h2 id="{uid}-units">{t('learn.zw.h.units')}</h2>
        <p class="line" id={keysId}>{t('learn.zw.keys')}</p>
        <Segmented
          size="lg"
          label={t('learn.zw.speed')}
          options={speeds}
          bind:value={speed}
          onchange={(v) => (lab.speed = Number(v) as 1 | 2 | 4)}
        />
        <Scrubbers {lab} helpId={keysId} />
      </section>

      <section class="block chart" aria-labelledby="{uid}-chart">
        <h2 id="{uid}-chart">{t('learn.zw.h.chart')}</h2>
        <StackPicture {lab} {tableId} {...frameHost ? { frameHost } : {}} {...visibility ? { visibility } : {}} />
      </section>

      <section class="block twin" aria-labelledby="{uid}-table-h">
        <h2 id="{uid}-table-h">{t('learn.zw.h.table')}</h2>
        <LayerTable {lab} id={tableId} />
      </section>
    </div>
  {/if}

  <section class="block" aria-labelledby="{uid}-notes" data-testid="notes">
    <h2 id="{uid}-notes">{t('learn.zw.h.notes')}</h2>
    <ul>
      {#if lab.error}
        <li data-testid="error"><span role="status">
          {errorText(lab.error)}
          {#if lab.error.kind !== 'rate_limited'}
            <Button size="sm" variant="secondary" onclick={() => lab.retry()}>{t('learn.zw.err.retry')}</Button>
          {/if}</span>
        </li>
      {/if}
      {#if lab.outside}
        <li><span role="status">{t(lab.outside === 'before' ? 'learn.zw.outside.before' : 'learn.zw.outside.after')}</span></li>
      {/if}
      {#if lab.stale || (lab.busy && !lab.view)}<li><span role="status">{t('learn.zw.loading')}</span></li>{/if}
    </ul>
    {#if options}
      <p class="line" data-testid="options-in-use">
        <strong>{t('learn.zw.options.label')}:</strong>
        {t('learn.zw.options.line', {
          school: options.school ?? t('learn.zw.options.builtIn'),
          table: options.table ?? t('learn.zw.options.libraryTable'),
          brightness: options.brightness ?? t('learn.zw.options.libraryBrightness'),
          pack: options.pack ?? t('learn.zw.options.builtIn'),
          zone: options.options.as_of_tz,
        })}
        ; {CHOSEN.map((k) => optionLine(k, options.options[k])).join('; ')}.
        {t('learn.zw.options.fixLeap')}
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
