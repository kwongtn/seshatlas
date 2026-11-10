<script lang="ts">
  // The Western lab (M8.5 L5, ADR-0095): a sandbox chart with a fictional place, the controls, the wheel and the readout. It opens
  // LIVE (the chart follows the clock on the minute) until a control is taken hold of. Everything shown is mechanics: positions,
  // how the numbers were read, what moved. Nothing says what a position means (P2). The `learn` and `charts` catalog areas are loaded
  // by the route before this is mounted.
  import { flushSync, onDestroy, onMount, untrack } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { bodyName } from '../../charts/labels.js';
  import { chartLang, chartT } from '../../charts/language.js';
  import Button from '../../components/Button.svelte';
  import Page from '../../components/Page.svelte';
  import Hint from '../../help/Hint.svelte';
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import ClockReadout from '../ClockReadout.svelte';
  import { type Clock, realClock } from '../clock.js';
  import type { FrameHost } from '../frame-loop.js';
  import LiveControls from '../LiveControls.svelte';
  import LiveRegion from '../LiveRegion.svelte';
  import ReduceMotionSwitch from '../ReduceMotionSwitch.svelte';
  import { SAMPLE_PLACE } from '../sandbox.js';
  import type { WesternBirth } from '../shell/person.js';
  import type { Visibility } from '../visibility.js';
  import LabControls from './LabControls.svelte';
  import LabWheel from './LabWheel.svelte';
  import { type ChartSettings, WesternLab } from './lab.svelte.js';
  import ReadoutTables from './ReadoutTables.svelte';
  import ViewTabs from './ViewTabs.svelte';
  import { type FetchError, fetchWindow, type WindowFetcher } from './window-client.js';
  import { clockText, offsetAt, offsetText } from './zone.js';

  interface Props {
    /** The fragment as the page opened. */
    hash?: string;
    /** Writes the fragment without a navigation (the route passes SvelteKit's `replaceState`). */
    writeFragment?: (hash: string) => void;
    /** Tests: another clock, fetcher, frame host and visibility. */
    clock?: Clock;
    fetcher?: WindowFetcher;
    frameHost?: FrameHost;
    visibility?: Visibility;
    viewerZone?: string | undefined;
    chartSettings?: () => ChartSettings | undefined;
    /** A loaded person's birth in place of the sandbox (the shell reads it into memory); the lab reads it once, at open. */
    birth?: WesternBirth | undefined;
    /** The tab title when it is not the lab's name (the shell names a loaded person there unless the name is hidden). */
    docTitle?: string | undefined;
  }
  let {
    hash = '',
    writeFragment,
    clock = realClock,
    fetcher = fetchWindow,
    frameHost,
    visibility,
    viewerZone: viewer,
    chartSettings,
    birth,
    docTitle,
  }: Props = $props();

  const uid = $props.id();
  const tc = chartT();
  const lang = chartLang();
  const tableId = `${uid}-readout`;

  // On a phone (under 40rem) the readout is the second tab: the chart with its controls first, the tables second (plan 7). Both panels stay in
  // the page, the one not chosen is hidden, so the figure's description and its "Skip to the table" link still lead to the tables; the skip
  // link opens the readout tab first (below). From 40rem up there are no tabs and no roles: the sections are as they always were.
  type View = 'chart' | 'readout';
  const narrow = new MediaQuery('(max-width: 39.99rem)', false);
  let view = $state<View>('chart');
  const tabId = (id: View) => `${uid}-tab-${id}`;
  const panelId = (id: View) => `${uid}-panel-${id}`;
  const panelProps = (id: View) =>
    narrow.current ? { role: 'tabpanel', 'aria-labelledby': tabId(id), hidden: view !== id } : {};
  function openReadoutForSkip(e: MouseEvent) {
    if (!narrow.current || view === 'readout') return;
    if (!(e.target instanceof Element) || !e.target.closest('a.skip-link')) return;
    view = 'readout';
    flushSync(); // the figure's own handler runs next and moves the focus to the tables: they must be shown by then
  }

  // The inputs of the lab are read once, at open: the lab owns its state from then on.
  const lab = untrack(
    () =>
      new WesternLab({
        clock,
        fetch: fetcher,
        hash,
        ...(writeFragment ? { writeFragment } : {}),
        ...(frameHost ? { frameHost } : {}),
        ...(visibility ? { visibility } : {}),
        ...(viewer !== undefined ? { viewerZone: viewer } : {}),
        ...(chartSettings ? { chartSettings } : {}),
        ...(birth ? { birth } : {}),
      }),
  );

  // The sentence of a stop, from the catalog's templates: the Ascendant, the bodies that changed house or sign, the aspects formed and lost.
  lab.say = (c) => {
    const labels = lab.view?.payload.labels;
    const name = (id: string) => bodyName(labels, id, lang());
    const parts: string[] = [];
    if (c.asc)
      parts.push(
        t('learn.west.say.asc', {
          degrees: c.asc.degrees,
          sign: tc(`sky.sign.${c.asc.sign}` as MessageKey),
          minutes: c.asc.minutes,
        }),
      );
    const moves = [
      ...c.houses.map((h) => t('learn.west.say.house', { body: name(h.body), house: h.to })),
      ...c.signs.map((s) =>
        t('learn.west.say.sign', {
          body: name(s.body),
          sign: tc(`sky.sign.${s.to}` as MessageKey),
        }),
      ),
    ];
    parts.push(...moves.slice(0, 3));
    if (moves.length > 3) parts.push(t('learn.west.say.more', { count: moves.length - 3 }));
    if (c.formed.length || c.lost.length)
      parts.push(t('learn.west.say.aspects', { formed: c.formed.length, lost: c.lost.length }));
    return parts.join('; ');
  };

  onMount(() => {
    lab.start();
  });
  onDestroy(() => lab.destroy());
  // Pause, Follow now and Freeze belong to the kit's LiveControls, which talk to the scene; the lab learns of the mode from here.
  $effect(() => {
    const mode = lab.scene.mode;
    untrack(() => lab.modeChanged(mode));
  });

  // ---- clocks
  const placeName = $derived(birth ? t('learn.shell.person.placeLabel') : SAMPLE_PLACE.name);
  const placeClock = $derived(
    t(lab.whatIf ? 'learn.west.clock.placeWhatIf' : 'learn.west.clock.place', {
      time: clockText(lab.rule, lab.scene.value),
      place: placeName,
      zone: lab.rule.kind === 'iana' ? lab.rule.id : '',
      offset: offsetText(offsetAt(lab.rule, lab.scene.value)),
    }),
  );
  const viewerClock = $derived.by(() => {
    if (!lab.viewer) return undefined;
    const rule = { kind: 'iana', id: lab.viewer } as const;
    return t('learn.west.clock.viewer', {
      time: clockText(rule, lab.scene.value),
      zone: lab.viewer,
      offset: offsetText(offsetAt(rule, lab.scene.value)),
    });
  });
  const utc = $derived(clockText({ kind: 'fixed', seconds: 0 }, lab.instant));

  // ---- notes: what the chart shows and why, in words
  const labels = $derived(lab.view?.payload.labels);
  const errorText = (e: FetchError): string => {
    if (e.kind === 'offline') return t('learn.west.err.offline');
    if (e.kind === 'rate_limited') return t('learn.west.err.rate', { seconds: e.retryAfterS });
    const key = `learn.west.err.${e.kind === 'typed' ? e.code : 'other'}` as MessageKey;
    const text = t(key);
    return text === key
      ? t('learn.west.err.other', { code: e.kind === 'typed' ? e.code : e.status })
      : text;
  };
  const system = (s: string) => t(`charts.house.${s}` as MessageKey);
  const reasonText = (reason: string) => {
    const key = `learn.west.reason.${reason}` as MessageKey;
    const text = t(key);
    return text === key ? reason : text;
  };
  const options = $derived(lab.optionsInUse);
  const strip = $derived(lab.changes && lab.view ? lab.say?.(lab.changes) : undefined);
  const unavailable = $derived(lab.view?.unavailable ?? []);
</script>

<Page title={t('learn.west.title')} {docTitle} lead={t('learn.west.lead')} width="wide">
  <p class="sandbox" role="note">
    {birth ? t('learn.shell.person.labNote') : t('learn.west.sandbox', { place: placeName })}
  </p>

  <section class="block" aria-labelledby="{uid}-clocks">
    <h2 id="{uid}-clocks">{t('learn.west.h.clocks')}</h2>
    <ClockReadout text={placeClock} mode={lab.scene.mode} />
    {#if viewerClock}<p class="line">{viewerClock}</p>{/if}
    <p class="line">{t('learn.west.clock.utc', { utc })}</p>
    {#if lab.clockIssue}
      <p class="line" role="status">
        {t(lab.clockIssue === 'gap' ? 'learn.west.clock.gap' : 'learn.west.clock.overlap')}
      </p>
    {/if}
    <LiveControls
      scene={lab.scene}
      onfreeze={() => undefined /* the page learns of the mode from the scene (below) and writes the fragment */}
      onread={() => { const s = lab.summary(); if (s) lab.announcer.read(s); }} />
    <p class="line">{t('learn.west.live.note')} <Hint term="app:learn-live" subject="chart" /></p>
    <ReduceMotionSwitch motion={lab.motion} />
  </section>

  {#if narrow.current}
    <ViewTabs
      label={t('learn.west.tabs.label')}
      tabs={[
        { id: 'chart', label: t('learn.west.tabs.chart') },
        { id: 'readout', label: t('learn.west.tabs.readout') },
      ]}
      selected={view}
      {tabId}
      {panelId}
      onselect={(id) => (view = id)} />
  {/if}

  <div class="layout">
    <!-- svelte-ignore a11y_no_static_element_interactions (a capture listener: it only opens the readout tab before the figure's own skip link runs) -->
    <div class="view" id={panelId('chart')} {...panelProps('chart')} onclickcapture={openReadoutForSkip}>
      <section class="block chart" aria-labelledby="{uid}-chart">
        <h2 id="{uid}-chart">{t('learn.west.h.chart')}</h2>
        <LabWheel {lab} {tableId} />
        {#if lab.changes && lab.view}
          <p class="line strip" data-testid="strip">
            {strip ? t('learn.west.strip', { text: strip }) : t('learn.west.strip.none')}
          </p>
        {/if}
        <div class="notes" aria-labelledby="{uid}-notes-h">
          <h3 id="{uid}-notes-h">{t('learn.west.h.notes')}</h3>
          <ul>
            {#if lab.error}
              <li><span role="status">
                {errorText(lab.error)}
                {#if lab.error.kind !== 'rate_limited'}
                  <Button size="sm" variant="secondary" onclick={() => lab.retry()}>{t('learn.west.err.retry')}</Button>
                {/if}</span>
              </li>
            {/if}
            {#if lab.failure}<li>{t('learn.west.failure', { name: lab.failure })}</li>{/if}
            {#if lab.loading && lab.wheel}<li><span role="status">{t('learn.west.loading')}</span></li>{/if}
            {#if lab.view?.polar}
              <li>
                {t('learn.west.note.polar', { asked: system(lab.view.polar.asked), used: system(lab.view.polar.used) })}
              </li>
            {/if}
            {#if lab.view?.houseBreak}<li>{t('learn.west.note.houseBreak')}</li>{/if}
            {#if lab.zoneClash}
              <li>
                {t('learn.west.note.zoneClash', {
                  zone: lab.zoneId,
                  browser: offsetText(lab.zoneClash.browser),
                  server: offsetText(lab.zoneClash.server),
                })}
              </li>
            {/if}
            {#each unavailable as u (u.id)}
              <li>
                {u.reason === 'break'
                  ? t('learn.west.note.break', { name: bodyName(labels, u.id, lang()) })
                  : t('learn.west.note.unavailable', { name: bodyName(labels, u.id, lang()), reason: reasonText(u.reason) })}
              </li>
            {/each}
          </ul>
          {#if options}
            <p class="line" data-testid="options-in-use">
              <strong>{t('learn.west.options.label')}:</strong>
              {t('learn.west.options.line', {
                system: system(lab.system),
                zodiac: options.zodiac + (options.ayanamsa ? ` (${options.ayanamsa})` : ''),
                node: options.node,
                lilith: options.lilith,
                extra: options.extra_bodies.length ? options.extra_bodies.join(', ') : t('learn.west.options.none'),
                pack: options.pack ?? t('learn.west.options.builtIn'),
                backend: options.backend,
                data: options.data,
              })}
              {#if options.pack && !options.pack.startsWith('western-astrology@')}{t('learn.west.options.packNote')}{/if}
              {#if options.dropped.length}{t('learn.west.options.dropped', { ids: options.dropped.join(', ') })}{/if}
            </p>
          {/if}
        </div>
      </section>

      <section class="block" aria-labelledby="{uid}-controls">
        <h2 id="{uid}-controls">{t('learn.west.h.controls')}</h2>
        <LabControls {lab} />
      </section>
    </div>

    <div class="view" id={panelId('readout')} {...panelProps('readout')}>
      <section class="block readout" aria-labelledby="{uid}-readout-h">
        <h2 id="{uid}-readout-h">{t('learn.west.h.readout')}</h2>
        <ReadoutTables {lab} id={tableId} />
      </section>
    </div>
  </div>

  <LiveRegion announcer={lab.announcer} />
</Page>

<style>
  .sandbox {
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
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--sp-4);
  }
  /* From 40rem the two panels of the phone's tabs are not boxes: their sections lie in the grid as if they stood in it. */
  @media (min-width: 40rem) {
    .view {
      display: contents;
    }
  }
  /* Wide: the chart on the left, the controls and the readout stacked on the right. Narrow: one column, chart first. */
  @media (min-width: 62rem) {
    .layout {
      grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
      align-items: start;
    }
    .chart {
      grid-row: span 2;
    }
  }
  h2 {
    font-size: var(--fs-lg);
    margin: 0;
  }
  h3 {
    font-size: var(--fs-md);
    margin: 0;
  }
  .notes ul {
    margin: 0;
    padding-inline-start: 1.4em;
    font-size: var(--fs-sm);
  }
</style>
