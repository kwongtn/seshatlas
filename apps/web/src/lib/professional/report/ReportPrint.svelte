<script lang="ts">
  // The print view of one report (M9 W3, docs/handoffs/m9-contracts.md section 5), built like the chart print view (ADR-0072): a bare page
  // (the root layout leaves the shell out), white paper and black ink whatever the theme, a bar with Print and Back that paper does not show.
  // It reads the frozen report with one GET and draws it; the reading, the person and the settings are not asked for again. Printing is not
  // an export: the button only calls the browser's print, so no record is written and nothing is sent. The browser makes the PDF.
  import { resolve } from '$app/paths';
  import { call } from '../../api/client.svelte.js';
  import { resource } from '../../api/resource.svelte.js';
  import Button from '../../components/Button.svelte';
  import ErrorState from '../../components/ErrorState.svelte';
  import Skeleton from '../../components/Skeleton.svelte';
  import { errorCode } from '../../errors.js';
  import { t } from '../../i18n/index.svelte.js';
  import ReportSheet from './ReportSheet.svelte';

  let { readingId, reportId }: { readingId: string; reportId: string } = $props();

  // The tokens are light-dark() on the root: paper is white even when the app is in its dark theme. The theme attribute re-resolves them
  // (a colour-scheme set by hand does not, seen in Chromium); the old value comes back when the page is left.
  $effect(() => {
    const root = document.documentElement;
    const before = root.dataset.theme;
    root.dataset.theme = 'light';
    return () => {
      if (before === undefined) delete root.dataset.theme;
      else root.dataset.theme = before;
    };
  });

  const report = resource((signal) =>
    call('GET /api/reports/:id', { params: { id: reportId }, signal }),
  );
  const back = $derived(resolve('/readings/[id]/report', { id: readingId }));
</script>

<svelte:head>
  <title>{report.data?.content.title ?? t('professionalReport.print.loading')} · Seshatlas</title>
</svelte:head>

<main class="sheet" id="main">
  <div class="bar">
    <a class="back" href={back}>{t('professionalReport.print.back')}</a>
    <Button variant="primary" icon="file" onclick={() => window.print()}>
      {t('professionalReport.print.button')}
    </Button>
    <p class="meta">{t('professionalReport.print.note')}</p>
  </div>

  <div class="paper">
    {#if report.error && !report.data}
      <ErrorState
        error={report.error}
        onretry={report.retry}
        title={errorCode(report.error) === 'NOT_FOUND' ? t('professionalReport.print.notFound') : undefined}
      />
    {:else if !report.data}
      <div aria-busy="true">
        <Skeleton lines={5} />
        <span class="visually-hidden" role="status">{t('professionalReport.print.loading')}</span>
      </div>
    {:else}
      <ReportSheet content={report.data.content} version={report.data.template_version} />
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
    min-width: 0;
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
  .back {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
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
