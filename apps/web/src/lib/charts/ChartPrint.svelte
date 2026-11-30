<script lang="ts">
  // The print view of one chart (M7.4, ADR-0072): a single page for the browser's Print or Save as PDF. A header (the name, the
  // chart, the date it is read at), the picture in the print palette (black ink on white; patterns and dashes carry what hues
  // do on screen), the tables and the footer "a calculation, not an interpretation". It is the owner's own screen, like the
  // Charts section: not an export, so nothing is recorded and no gate applies. The browser, not the app, makes the PDF.
  // No navigation or other chrome (the root layout leaves the shell out for this page); the bar with Print and Back is hidden
  // on paper.
  import { isPackKind, TONE_PALETTE, TONE_VAR, TONES } from '@seshatlas/core/chartviz';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { errorCode } from '../errors.js';
  import { loadLocale, t } from '../i18n/index.svelte.js';
  import { loadMethods } from '../methods/api.js';
  import { settings } from '../settings.svelte.js';
  import ChartView from './ChartView.svelte';
  import { provideChartLangFromSettings } from './chart-lang.js';
  import { CHART_TAB } from './copy.js';
  import DiagramPackFigure from './DiagramPackFigure.svelte';
  import { diagramPacks } from './diagram-packs.svelte.js';
  import { chartFixes } from './fixes.js';
  import { lastChart, preferredChart, syncLastChart } from './last-chart.svelte.js';
  import { westernPayload } from './payload.js';
  import {
    PRINT_KIND,
    type PrintKind,
    packPrintOptions,
    validAsOf,
    validLayout,
    validOrientation,
    validPlate,
  } from './print.js';
  import { markPrintView } from './print-view.js';
  import { validAshtakavargaTable, validDivision } from './vedic-figure.js';

  let {
    id,
    kind,
    asOf,
    layout = null,
    division = null,
    table = null,
    orientation = null,
    plate = null,
    density = null,
    opts = [],
  }: {
    id: string;
    kind: string | null;
    asOf: string | null;
    layout?: string | null;
    /** The division of the Vedic squares (`d9`); a word that is not one is the birth chart. */
    division?: string | null;
    /** The table of the Vedic Ashtakavarga picture (`sun` ... `sav`); a word that is not one is the seven added. */
    table?: string | null;
    orientation?: string | null;
    plate?: string | null;
    /** A diagram pack's picture (`kind=pack:<id>/<name>`): the detail and the option words (`opt=name:word`) of the address. */
    density?: string | null;
    opts?: readonly string[];
  } = $props();

  void settings.load().catch(() => {});
  const { lang } = provideChartLangFromSettings();
  markPrintView(); // paper: no (i) and no symbol legend, whatever Beginner mode says (ADR-0083)
  $effect(() => {
    if (lang() === 'zh-TW') loadLocale('zh-TW').catch(() => {});
  });

  // ---- the paper: white, black ink, and the print column of core's palette for every tone ----
  let sheet = $state<HTMLElement>();
  $effect(() => {
    const el = sheet;
    if (!el) return;
    // CSSOM, not a style attribute: the CSP allows those by hash only. The first tone of a variable wins.
    const done = new Set<string>();
    for (const tone of TONES) {
      const v = TONE_VAR[tone];
      if (done.has(v)) continue;
      done.add(v);
      el.style.setProperty(v, TONE_PALETTE[tone].print);
    }
    // The tokens are light-dark() on the root: paper is white even when the app is in its dark theme. The theme attribute (what
    // the theme switch sets) re-resolves them; a colour-scheme set on the root by hand does not (seen in Chromium).
    const root = document.documentElement;
    const before = root.dataset.theme;
    root.dataset.theme = 'light';
    return () => {
      if (before === undefined) delete root.dataset.theme;
      else root.dataset.theme = before;
    };
  });

  // ---- the data ----
  const detail = resource((signal) => call('GET /api/entities/:id', { params: { id }, signal }));
  const entity = $derived(detail.data?.entity);
  const states = $derived(detail.data?.chart_states ?? []);
  const trashed = $derived(!!entity?.deleted_at);
  syncLastChart();
  // A diagram pack's picture stands under the provider its pack draws; a pack that is not there has none (the figure says so).
  const packKind = $derived(kind && isPackKind(kind) ? kind : null);
  const packFound = $derived(packKind ? diagramPacks.kindOf(packKind) : undefined);
  const provider = $derived(
    packKind
      ? packFound?.summary.provider
      : kind && Object.hasOwn(PRINT_KIND, kind)
        ? PRINT_KIND[kind as PrintKind]
        : preferredChart(states, lastChart.provider),
  );
  const st = $derived(states.find((s) => s.provider_id === provider));
  const ready = $derived(!!entity && !trashed && st?.status === 'ok');
  const asOfDate = $derived(validAsOf(asOf));
  const charts = resource((signal) =>
    ready
      ? call('GET /api/entities/:id/charts', {
          params: { id },
          query: asOfDate ? { as_of: asOfDate } : {},
          signal,
        })
      : Promise.resolve(null),
  );
  const methods = resource((signal) => (ready ? loadMethods(signal) : Promise.resolve([])));
  const schoolLabel = (pack: string | null, school: string | null): string =>
    school === null
      ? ''
      : (methods.data?.find((m) => m.ref === pack)?.schools?.find((s) => s.id === school)?.name ??
        school);
  const chart = $derived(charts.data?.charts.find((c) => c.provider_id === provider));
  const western = $derived(
    provider === 'bazi' &&
      states.find((s) => s.provider_id === 'western-astrology')?.status === 'ok'
      ? westernPayload(
          charts.data?.charts.find((c) => c.provider_id === 'western-astrology')?.payload,
        )
      : null,
  );
  const tabName = $derived(provider ? t(CHART_TAB[provider]) : '');
  const back = $derived(`${resolve('/entities/[id]', { id })}#birth-charts`);
</script>

<svelte:head><title>{entity ? `${entity.name} · ${tabName}` : t('charts.print.link')} · Seshatlas</title></svelte:head>

<main class="sheet" id="main">
  <div class="bar">
    <a class="back" href={back}>{t('charts.print.back')}</a>
    <Button variant="primary" onclick={() => window.print()}>{t('charts.print.button')}</Button>
    <p class="meta">{t('charts.print.note')}</p>
  </div>

  <div class="paper" bind:this={sheet}>
  {#if detail.error && !detail.data}
    <ErrorState
      error={detail.error}
      onretry={detail.retry}
      title={errorCode(detail.error) === 'NOT_FOUND' ? t('entities.page.notFound') : undefined}
    />
  {:else if !entity}
    <div aria-busy="true"><Skeleton lines={4} /></div>
  {:else}
    <header class="head">
      <h1>{entity.name}</h1>
      <dl>
        {#if tabName}<div><dt>{t('charts.tabs')}</dt><dd>{tabName}</dd></div>{/if}
        {#if charts.data}<div><dt>{t('charts.asOf')}</dt><dd>{charts.data.as_of}</dd></div>{/if}
      </dl>
    </header>

    {#if trashed}
      <p>{t('charts.trashed')}</p>
    {:else if packKind && !packFound}
      <DiagramPackFigure kind={packKind} payload={null} providerVersion={null} asOf={asOfDate ?? ''} print />
    {:else if !st || st.status !== 'ok'}
      <div class="why" role="note">
        <p><strong>{t('charts.notShown')}</strong></p>
        <p>{t('charts.reason', { reason: st?.reason ?? 'other' })}</p>
        <p class="fixes">
          {#each chartFixes(st?.reason ?? null, id) as f (f.href)}<a href={f.href}>{f.label}</a>{/each}
        </p>
      </div>
    {:else if charts.error && !charts.data}
      <ErrorState compact error={charts.error} onretry={charts.retry} title={t('charts.failed')} />
    {:else if !chart?.payload || !provider}
      <div aria-busy="true"><Skeleton lines={5} /><span class="visually-hidden" role="status">{t('charts.working')}</span></div>
    {:else if packKind}
      <DiagramPackFigure
        kind={packKind}
        payload={chart.payload}
        providerVersion={chart.provider_version}
        asOf={charts.data?.as_of ?? ''}
        print
        initial={{ density, options: packPrintOptions(opts) }}
      />
    {:else}
      <ChartView
        id={provider}
        {st}
        {chart}
        {western}
        asOf={charts.data?.as_of ?? ''}
        {schoolLabel}
        birthHref=""
        print
        layout={validLayout(layout)}
        division={validDivision(division)}
        table={validAshtakavargaTable(table)}
        orientation={validOrientation(orientation)}
        plate={validPlate(plate)}
      />
    {/if}
  {/if}
  </div>
</main>

<style>
  @page {
    size: A4;
    margin: 14mm;
  }
  .sheet {
    max-width: 52rem;
    margin: 0 auto;
    padding: var(--sp-5) var(--gutter) var(--sp-7);
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    background: #fff;
    color: #000;
    min-height: 100dvh;
  }
  .paper {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  .bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3) var(--sp-4);
  }
  .bar .meta {
    flex: 1 1 100%;
    max-width: var(--measure);
    color: #3a3a3a;
  }
  .back,
  .fixes a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  h1 {
    font-size: var(--fs-xl);
    overflow-wrap: anywhere;
  }
  .head dl {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-6);
    margin: var(--sp-2) 0 0;
  }
  .head dt {
    font-size: var(--fs-sm);
    color: #3a3a3a;
  }
  .head dd {
    margin: 0;
  }
  .why {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .fixes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
  }
  /* The picture is the printed one: no controls, no zoom, no sideways scrolling, and it fits the paper. */
  .sheet :global(.fig > :is(.controls, .zoom, .layers, .status, .keys, .skip-link)) {
    display: none;
  }
  /* On paper and on a screen as wide as paper the picture fits the sheet; a phone keeps it readable and scrolls it sideways. */
  @media print, (min-width: 40rem) {
    .sheet :global(.fig .stage) {
      width: 100%;
      max-width: 170mm;
      min-width: 0;
    }
    /* A tall picture (the wheel with its aspect grid) is scaled to stay on one sheet under the header. */
    .sheet :global(.fig .stage svg) {
      max-height: 225mm;
    }
    .sheet :global(.scroll) {
      overflow: visible;
    }
  }
  /* Keep a picture or a table row whole, never the whole figure (a wheel with its grid is taller than a page). */
  .sheet :global(.fig .stage),
  .sheet :global(tr) {
    break-inside: avoid;
  }
  .sheet :global(figcaption) {
    break-after: avoid;
  }
  /* The chips are a way to pin on screen; on paper only the picture and the tables count. */
  .sheet :global(.chips) {
    display: none;
  }
  /* A table is as wide as the paper and wraps its cells: a wide one must not run off the edge of the sheet. */
  .sheet :global(table) {
    width: 100%;
    font-size: var(--fs-xs);
  }
  .sheet :global(th),
  .sheet :global(td) {
    white-space: normal;
    overflow-wrap: break-word;
  }
  .sheet :global(:is(h2, h3, h4, caption)) {
    break-after: avoid;
  }
  @media print {
    :global(html),
    :global(body) {
      background: #fff;
    }
    .sheet {
      max-width: none;
      min-height: 0;
      padding: 0;
    }
    .bar {
      display: none;
    }
  }
</style>
