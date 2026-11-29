<script lang="ts">
  // One picture of an imported diagram pack (CP phase 3, ADR-0134 item 5): the pack's own scene drawn by the SAME engine the server uses
  // (`evaluateDiagram`, from the pack's files and the chart's payload) inside SceneFigure (theme, keyboard, pin, zoom and the (i) of a
  // term that an installed guide defines come with it), its table twin from the rows the engine returns, and under it the credit line and
  // the credits of the pack, always, with a plain label that the picture is the pack's and not the app's. The pack's declared options and
  // the detail are controls here and what "Save as a picture" sends. A pack that is gone, that this build cannot read or that cannot draw
  // this chart is a calm note: nothing else is drawn in its place and the built-in picture of the tab is untouched. Names and numbers
  // only: nothing here says what a position means (P2); the words of the picture are the pack's own and the payload's.
  import type { EntityConsentState, EntityView } from '@seshatlas/core';
  import {
    type Density,
    DiagramError,
    diagramCreditLine,
    diagramNameText,
    evaluateDiagram,
    type PackKindId,
  } from '@seshatlas/core/chartviz';
  import Segmented from '../components/Segmented.svelte';
  import Select from '../components/Select.svelte';
  import type { MessageKey } from '../i18n/index.svelte.js';
  import ChartExportButton from './ChartExportButton.svelte';
  import { diagramNavigate, markSpecs } from './diagram-figure.js';
  import { diagramPacks } from './diagram-packs.svelte.js';
  import { chartLang, chartT } from './language.js';
  import { packPrintHref } from './print.js';
  import SceneFigure from './SceneFigure.svelte';
  import { chartStyle } from './style.svelte.js';

  let {
    kind,
    payload,
    providerVersion,
    asOf,
    print = false,
    initial,
    entity,
    consent,
    onsaved,
  }: {
    kind: PackKindId;
    /** The chart's payload as the server sent it. */
    payload: unknown;
    /** The version of the provider that wrote it; the pack is drawn only for the version it was written for. */
    providerVersion: string | null;
    asOf: string;
    /** The print view: no controls, no Save, and the choices of the address. */
    print?: boolean;
    /** The choices of the print address; a word the pack does not declare is ignored. */
    initial?: { density?: string | null | undefined; options?: Readonly<Record<string, string>> };
    /** The page's person, for Save and Print. Absent in the print view. */
    entity?: EntityView | undefined;
    consent?: EntityConsentState | undefined;
    onsaved?: (() => void) | undefined;
  } = $props();
  const t = chartT();
  const lang = chartLang();
  const uid = $props.id();
  const tableId = `${uid}-twin`;

  const found = $derived(diagramPacks.kindOf(kind));
  const packState = $derived(found ? diagramPacks.stateOf(found.summary) : undefined);
  const ready = $derived(packState?.status === 'ready' ? packState : undefined);
  const summary = $derived(found?.summary);
  const label = $derived(
    found ? (diagramNameText(found.kind.label, lang()) ?? found.summary.id) : kind,
  );

  // ---- the choices: the person's, else the address's, else the pack's default ----
  const DENSITY_LABEL = {
    glyphs: 'charts.dp.detail.glyphs',
    labelled: 'charts.dp.detail.labelled',
    full: 'charts.dp.detail.full',
  } as const satisfies Record<Density, MessageKey>;
  let densityPick = $state<Density | null>(null);
  let optionPick = $state<Record<string, string>>({});
  const densities = $derived(found?.kind.densities ?? []);
  const density = $derived<Density>(
    [densityPick, initial?.density].find((d): d is Density => densities.some((x) => x === d)) ??
      'labelled',
  );
  const declared = $derived(found?.kind.options ?? []);
  /** Every declared option with the word it has now; a word the pack does not declare is never passed on. */
  const values = $derived(
    Object.fromEntries(
      declared.map((o) => {
        const word = [optionPick[o.name], initial?.options?.[o.name]].find(
          (w) => w !== undefined && o.values.includes(w),
        );
        return [o.name, word ?? o.default];
      }),
    ) as Record<string, string>,
  );

  // ---- the picture: the engine's own scene, marks and table twin ----
  const drawn = $derived.by(() => {
    if (!ready) return null;
    try {
      return {
        ok: true as const,
        r: evaluateDiagram(ready.pack, payload, {
          language: lang(),
          density,
          options: values,
          ...(providerVersion === null ? {} : { providerVersion }),
        }),
      };
    } catch (e) {
      return {
        ok: false as const,
        why: e instanceof DiagramError && e.code === 'incompatible' ? 'incompatible' : 'draw',
      };
    }
  });
  const style = $derived(ready ? chartStyle(ready.pack.family, lang()) : undefined);
  const specs = $derived(drawn?.ok ? markSpecs(drawn.r.scene, drawn.r.marks) : []);
  const navigate = $derived(diagramNavigate(specs));
  let pinned = $state<string | null>(null);

  const creditLine = $derived(
    summary ? diagramCreditLine({ id: summary.id, version: summary.version }, summary.credits) : '',
  );
  const printTo = $derived(
    entity && summary ? packPrintHref(entity.id, kind, asOf, { density, options: values }) : null,
  );
</script>

<section class="dp" data-kind={kind} aria-labelledby="{uid}-h">
  <h4 id="{uid}-h">{label}</h4>
  {#if summary}
    <p class="meta" data-drawn-by>{t('charts.dp.drawnBy', { id: summary.id, version: summary.version })}</p>
  {/if}

  {#if !found}
    <!-- The list is still coming, could not come, or no installed pack draws this picture. -->
    <p class="note" role="note">
      {t(
        diagramPacks.list === 'loading'
          ? 'charts.dp.loading'
          : diagramPacks.list === 'failed'
            ? 'charts.dp.listFailed'
            : 'charts.dp.gone',
      )}
    </p>
  {:else if packState?.status === 'gone'}
    <p class="note" role="note">{t('charts.dp.gone')}</p>
  {:else if packState?.status === 'invalid'}
    <p class="note" role="note">{t('charts.dp.invalid')}</p>
  {:else if packState?.status === 'failed'}
    <p class="note" role="note">{t('charts.dp.failed')}</p>
  {:else if !drawn}
    <p class="note" role="status">{t('charts.dp.loading')}</p>
  {:else}
    {#if !print && (densities.length > 1 || declared.length > 0)}
      <div class="controls">
        {#if densities.length > 1}
          <Segmented
            size="sm"
            label={t('charts.dp.detail')}
            options={densities.map((value) => ({ value, label: t(DENSITY_LABEL[value]) }))}
            value={density}
            onchange={(v) => (densityPick = v)}
          />
        {/if}
        {#each declared as o (o.name)}
          <Select
            label={o.name}
            value={values[o.name]}
            options={o.values.map((v) => ({ value: v, label: v }))}
            onchange={(e) => (optionPick = { ...optionPick, [o.name]: e.currentTarget.value })}
          />
        {/each}
      </div>
    {/if}
    {#if drawn.ok}
      <SceneFigure
        scene={drawn.r.scene}
        palette={style?.palette ?? null}
        caption={drawn.r.scene.desc}
        {tableId}
        marks={specs}
        {navigate}
        storageKey={kind}
        bind:pinned
      />
      <!-- The table twin of the picture, one row for each mark; the skip link leads here. -->
      <div class="twin" id={tableId}>
        <table class="calc">
          <caption>{drawn.r.table.caption}</caption>
          <thead>
            <tr>{#each drawn.r.table.columns as c (c)}<th scope="col">{c}</th>{/each}</tr>
          </thead>
          <tbody>
            {#each drawn.r.table.rows as row (row.key)}
              <tr data-key={row.key}>
                {#each row.cells as cell, i (i)}
                  {#if i === 0}<th scope="row">{cell}</th>{:else}<td>{cell}</td>{/if}
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="note" role="note">{t(drawn.why === 'incompatible' ? 'charts.dp.incompatible' : 'charts.dp.cannotDraw')}</p>
    {/if}
  {/if}

  <!-- The credits travel with every picture of the pack, whatever the pack could draw (SPEC 12.18). -->
  {#if summary}
    <div class="credits">
      <p class="line" data-credit-line>{creditLine}</p>
      <ul>
        {#each summary.credits as c, i (i)}
          <li>
            {t('charts.dp.credit', { what: c.what, licence: c.licence, author: c.author, use: c.use })}
            {#if c.source}{t('charts.dp.source', { source: c.source })}{/if}
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if !print && summary && drawn?.ok}
    <div class="actions">
      {#if entity && consent}
        <ChartExportButton
          {entity}
          {consent}
          provider={summary.provider}
          {asOf}
          language={lang()}
          pack={{ kind, label, density, options: values, creditLine, readsPlace: summary.reads_place }}
          {onsaved}
        />
      {/if}
      {#if printTo}<a href={printTo}>{t('charts.print.link')}</a>{/if}
    </div>
  {/if}
</section>

<style>
  .dp,
  .twin {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  h4 {
    margin: 0;
    font-size: var(--fs-base);
  }
  .meta,
  .credits {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .controls {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-3) var(--sp-5);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3) var(--sp-5);
  }
  .note {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .credits {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .line {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .credits ul {
    margin: 0;
    padding-left: var(--sp-5);
  }
  table.calc th,
  table.calc td {
    white-space: normal;
    overflow-wrap: anywhere;
  }
</style>
