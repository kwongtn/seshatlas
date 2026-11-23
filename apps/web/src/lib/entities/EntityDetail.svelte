<script lang="ts">
  // The entity page (SPEC §9, §10.5): who or what it is, one card for how it appears in exports and its consent
  // (Change, History), its stories, the readings that name it, derived charts, related entries and what has left
  // the system about it. A trashed entity opens here too, read only, to be restored or deleted
  // forever. Renaming never rewrites old text, so names in readings show as the server returns them.
  import type { EntityDetail } from '@seshatlas/core';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { apiUrl, call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import ChartCard from '../charts/ChartCard.svelte';
  import EntityCharts from '../charts/EntityCharts.svelte';
  import { chartRecordWords } from '../charts/records.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Icon from '../components/Icon.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import Titled from '../components/Titled.svelte';
  import SkyPanel from '../context/SkyPanel.svelte';
  import { errorCode, errorMessage } from '../errors.js';
  import { formatWhen, i18n, t } from '../i18n/index.svelte.js';
  import { destinationLabel, isToolCall } from '../llm/labels.js';
  import Markdown from '../llm/Markdown.svelte';
  import ClientAuditCard from '../professional/lifecycle/ClientAuditCard.svelte';
  import SubjectAccessCard from '../professional/lifecycle/SubjectAccessCard.svelte';
  import ReadingRow from '../reading/ReadingRow.svelte';
  import Provenance from '../rectify/adopt/Provenance.svelte';
  import { settings } from '../settings.svelte.js';
  import { toasts, toastUndo } from '../toast.svelte.js';
  import BirthDates from './BirthDates.svelte';
  import ClientFacts from './ClientFacts.svelte';
  import ConsentBadge from './ConsentBadge.svelte';
  import EntityPurgeDialog from './EntityPurgeDialog.svelte';
  import EntityTransferExportDialog from './EntityTransferExportDialog.svelte';
  import ExportsCard from './ExportsCard.svelte';
  import { formatBytes, professionalOn } from './entity.js';
  import RelatedLinks from './RelatedLinks.svelte';
  import StoryList from './StoryList.svelte';

  let { id }: { id: string } = $props();

  void settings.load().catch(() => {});
  const tz = $derived(settings.current?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone);
  const detail = resource((signal) => call('GET /api/entities/:id', { params: { id }, signal }));
  const d = $derived(detail.data);
  const entity = $derived(d?.entity);
  const trashed = $derived(!!entity?.deleted_at);
  // The calendar and the moon fill "Derived charts"; 紫微, 八字 and the western chart have their own section.
  const calendar = $derived(
    (d?.derived_charts ?? []).filter((s) => s.provider_id === 'lunar' || s.provider_id === 'moon'),
  );

  type EntityReading = EntityDetail['readings']['items'][number];
  // A reload (after any write) starts the readings over from its first page.
  let extra = $derived.by<EntityReading[]>(() => {
    void detail.data;
    return [];
  });
  let cursor = $derived(detail.data?.readings.next_cursor ?? null);
  let moreBusy = $state(false);
  let moreError = $state.raw<unknown>(null);
  let announce = $state('');
  const readings = $derived([...(d?.readings.items ?? []), ...extra]);

  async function loadMore() {
    if (!cursor || moreBusy) return;
    const base = detail.data;
    moreBusy = true;
    moreError = null;
    try {
      const next = await call('GET /api/entities/:id', { params: { id }, query: { cursor } });
      if (base !== detail.data) return;
      const seen = new Set(readings.map((r) => r.id));
      extra = [...extra, ...next.readings.items.filter((r) => !seen.has(r.id))];
      cursor = next.readings.next_cursor;
      announce = t('browse.list.loaded', { count: next.readings.items.length });
    } catch (e) {
      moreError = e;
    } finally {
      moreBusy = false;
    }
  }

  let recomputing = $state(false);
  let chartError = $state.raw<unknown>(null);
  async function recompute() {
    recomputing = true;
    chartError = null;
    try {
      const res = await call('POST /api/entities/:id/charts/recompute', { params: { id } });
      if (detail.data)
        detail.set({
          ...detail.data,
          derived_charts: res.derived_charts,
          chart_states: res.chart_states,
        });
      announce = t('entities.charts.recomputed');
    } catch (e) {
      chartError = e;
    } finally {
      recomputing = false;
    }
  }
  // For the shared panel, which shows its own status and error.
  async function recomputeCharts() {
    const res = await call('POST /api/entities/:id/charts/recompute', { params: { id } });
    if (detail.data)
      detail.set({
        ...detail.data,
        derived_charts: res.derived_charts,
        chart_states: res.chart_states,
      });
  }

  let busy = $state(false);
  async function trash() {
    if (!entity || busy) return;
    const name = entity.name;
    busy = true;
    try {
      await call('DELETE /api/entities/:id', { params: { id } });
      toastUndo(
        t('entities.page.trashed', { name }),
        async () => {
          await call('POST /api/entities/:id/restore', { params: { id } });
          detail.retry();
        },
        t('entities.page.restored', { name }),
      );
      detail.retry();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy = false;
    }
  }

  async function restore() {
    if (!entity) return;
    try {
      await call('POST /api/entities/:id/restore', { params: { id } });
      toasts.show(t('entities.page.restored', { name: entity.name }), { tone: 'success' });
      detail.retry();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    }
  }

  let purgeOpen = $state(false);
  let transferOpen = $state(false);
  let gone = false;
</script>

<svelte:head><title>{entity?.name ?? t('entities.title')} · Seshatlas</title></svelte:head>

<div class="page">
  {#if detail.error && !d}
    <ErrorState
      error={detail.error}
      onretry={detail.retry}
      title={errorCode(detail.error) === 'NOT_FOUND' ? t('entities.page.notFound') : undefined}
    />
  {:else if !d || !entity}
    <div class="stack" aria-busy="true">
      <Skeleton lines={2} width="50%" />
      <Skeleton height="8rem" radius="var(--r-lg)" />
      <Skeleton lines={6} />
    </div>
  {:else}
    <header class="head">
      <p class="eyebrow">
        <a href={resolve('/entities')}>{t('entities.title')}</a>
        <span aria-hidden="true">/</span>
        <span>{t('entities.type', { type: entity.type })}{#if entity.relationship}{' '}<span aria-hidden="true">·</span> {entity.relationship}{/if}</span>
      </p>
      <h1 class="serif">{entity.name}</h1>
      {#if entity.aliases.length}
        <p class="aliases">{t('entities.page.aliases', { aliases: entity.aliases.join(', ') })}</p>
      {/if}
      <div class="badges">
        <a class="badge-link" href="#consent"><ConsentBadge status={d.consent.status} /></a>
        {#if entity.is_client}<Badge icon="users">{t('entities.page.client')}</Badge>{/if}
        <Badge>{t('entities.privacy', { p: entity.privacy_class })}</Badge>
      </div>
      <p class="pseudo meta">
        <Icon name="shield" size={16} />
        <span>{t('entities.page.pseudonym', { pseudonym: entity.pseudonym })}</span>
      </p>
      {#if !trashed}
        <div class="actions">
          <Button size="sm" icon="edit" href={resolve('/entities/[id]/edit', { id })}>{t('common.edit')}</Button>
          <Button size="sm" icon="trash" variant="ghost" loading={busy} onclick={trash}>{t('entities.page.moveToTrash')}</Button>
        </div>
      {/if}
    </header>

    {#if trashed}
      <div class="trashed" role="status">
        <Icon name="trash" size={18} />
        <p>{t('entities.page.inTrash')}</p>
        <Button size="sm" icon="undo" onclick={restore}>{t('common.restore')}</Button>
        <Button size="sm" variant="danger" icon="trash" onclick={() => (purgeOpen = true)}>{t('entities.page.purge')}</Button>
      </div>
    {/if}

    <section aria-labelledby="h-about">
      <h2 id="h-about">{t('entities.page.about')}</h2>
      {#if entity.summary.trim()}
        <div class="prose"><Markdown source={entity.summary} headingOffset={2} /></div>
      {:else}
        <p class="meta">{t('entities.page.noSummary')}</p>
      {/if}
      <dl class="facts">
        {#if entity.birth}
          <div class="wide">
            <dt>{t('entities.page.birth')}</dt>
            <dd><BirthDates birth={entity.birth} lunar={entity.birth_lunar} /></dd>
          </div>
          {#if entity.birth.location}
            <div>
              <dt>{t('entities.birth.place')}</dt>
              <dd>
                {entity.birth.location.name ?? ''}
                {#if entity.birth.location.lat !== undefined && entity.birth.location.lon !== undefined}
                  <span class="meta">{entity.birth.location.lat}, {entity.birth.location.lon}</span>
                {/if}
              </dd>
            </div>
          {/if}
          {#if entity.birth.source}
            <div><dt>{t('entities.birth.source')}</dt><dd>{entity.birth.source}</dd></div>
          {/if}
          <Provenance reliability={entity.birth.reliability} source={entity.birth.source} />
        {/if}
        {#if entity.gender}
          <div><dt>{t('entities.form.gender')}</dt><dd>{t('entities.gender', { gender: entity.gender })}</dd></div>
        {/if}
      </dl>
      {#if !entity.birth}<p class="meta">{t('entities.page.noBirth')}</p>{/if}
    </section>

    <ClientFacts {entity} />

    {#if d.chart_states.length}<ChartCard {entity} states={d.chart_states} readonly={trashed} />{/if}

    <ExportsCard {entity} consent={d.consent} {tz} readonly={trashed} onrecorded={detail.retry} />

    {#if entity.is_client && professionalOn()}
      <ClientAuditCard {id} {tz} />
      <SubjectAccessCard {id} name={entity.name} {trashed} ontrash={trash} onpurge={() => (purgeOpen = true)} />
    {/if}

    <StoryList entityId={id} stories={d.stories} {tz} readonly={trashed} onchange={detail.retry} />

    <section aria-labelledby="h-readings">
      <Titled term="app:reading-roles">
        <h2 id="h-readings">{t('entities.readings.title', { count: d.reading_count })}</h2>
      </Titled>
      {#if readings.length === 0}
        <EmptyState compact icon="card" title={t('entities.readings.emptyTitle')} body={t('entities.readings.emptyBody', { name: entity.name })} />
      {:else}
        <ul class="readings">
          {#each readings as r (r.id)}
            <li>
              <ReadingRow reading={r} level={3} />
              <p class="roles">
                <span class="visually-hidden">{t('entities.readings.roles')}</span>
                {#each r.entity_roles as role (role)}<Badge tone="accent">{t('entities.role', { role })}</Badge>{/each}
              </p>
            </li>
          {/each}
        </ul>
        {#if cursor}
          <div><Button loading={moreBusy} onclick={loadMore}>{t('common.loadMore')}</Button></div>
        {/if}
        {#if moreError}<ErrorState error={moreError} onretry={loadMore} compact />{/if}
      {/if}
    </section>

    {#if calendar.length}
      <SkyPanel
        id="charts"
        title={t('entities.charts.title')}
        snapshots={calendar}
        tz={entity.birth?.tz ?? tz}
        onrecompute={!trashed && entity.birth ? recomputeCharts : undefined}
      />
    {:else}
    <section id="charts" class="charts" aria-labelledby="h-charts">
      <div class="section-head">
        <h2 id="h-charts">{t('entities.charts.title')}</h2>
        {#if !trashed && entity.birth}
          <Button size="sm" icon="loop" loading={recomputing} onclick={recompute}>{t('entities.charts.recompute')}</Button>
        {/if}
      </div>
      {#if chartError}<ErrorState error={chartError} onretry={recompute} compact />{/if}
      <p class="meta">{entity.birth ? t('entities.charts.emptyTimed') : t('entities.charts.emptyNoBirth')}</p>
    </section>
    {/if}

    {#if d.chart_states.length}
      <EntityCharts {entity} consent={d.consent} states={d.chart_states} readonly={trashed} onrecorded={detail.retry} />
    {/if}

    <RelatedLinks {entity} related={d.related} readonly={trashed} onsaved={detail.retry} />

    <section class="left" aria-labelledby="h-left">
      <h2 id="h-left">{t('entities.left.title')}</h2>
      {#if d.left_system.exports.length === 0 && d.left_system.entity_exports.length === 0}
        <EmptyState compact icon="lock" title={t('entities.left.emptyTitle', { name: entity.name })} body={t('entities.left.emptyBody')} />
      {/if}
      {#if d.left_system.exports.length}
        <h3>{t('entities.left.exports')}</h3>
        <ul class="log">
          {#each d.left_system.exports as rec (rec.id)}
            {@const words = rec.chart_ref ? chartRecordWords(rec, rec.chart_ref) : null}
            <li>
              <time datetime={rec.created_at}>{formatWhen(rec.created_at, tz)}</time>
              <span>{words ? words.where : destinationLabel(rec)}</span>
              {#if words}<span>{words.what}</span>{/if}
              <span class="meta">{t('entities.left.redaction', { profile: t('llm.redaction', { profile: rec.redaction_profile }) })}</span>
              {#if !isToolCall(rec) && !rec.chart_ref}<span class="meta">{t('llm.variant', { variant: rec.variant })}</span>{/if}
              {#if rec.reading_id}
                <a href={resolve('/readings/[id]', { id: rec.reading_id })}>{t('entities.left.openReading')}</a>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
      {#if d.left_system.entity_exports.length}
        <h3>{t('entities.left.downloads')}</h3>
        <ul class="log">
          {#each d.left_system.entity_exports as ex (ex.id)}
            <li>
              <time datetime={ex.created_at}>{formatWhen(ex.created_at, tz)}</time>
              <span>{t(ex.kind === 'transfer' ? 'entities.left.downloadTransfer' : 'entities.left.download', { readings: ex.readings, attachments: ex.attachments, size: formatBytes(ex.bytes, i18n.locale) })}</span>
            </li>
          {/each}
        </ul>
      {/if}
      <div class="export">
        <a class="download" href={apiUrl('GET /api/entities/:id/export', { params: { id } })} download>
          <Icon name="download" size={18} />
          <span>{t('entities.left.exportLink', { name: entity.name })}</span>
        </a>
        <p class="meta">{t('entities.left.exportHint')}</p>
      </div>
      <div class="export">
        <Button icon="upload" onclick={() => (transferOpen = true)}>{t('entities.transfer.export.button')}</Button>
        <p class="meta">{t('entities.transfer.export.buttonHint')}</p>
      </div>
    </section>

    <EntityTransferExportDialog bind:open={transferOpen} {id} name={entity.name} client={entity.is_client} />

    <EntityPurgeDialog
      bind:open={purgeOpen}
      {id}
      name={entity.name}
      client={entity.is_client}
      ongone={() => (gone = true)}
      onrestored={detail.retry}
      onclose={() => {
        if (gone) void goto(resolve('/entities'));
      }}
    />
  {/if}
  <span class="visually-hidden" role="status">{announce}</span>
</div>

<style>
  .page {
    max-width: 78rem;
    margin: 0 auto;
    padding: var(--sp-5) var(--gutter) var(--sp-7);
    display: flex;
    flex-direction: column;
    gap: var(--sp-6);
  }
  @media (min-width: 64rem) {
    .page {
      padding: var(--sp-6) var(--sp-6) var(--sp-7);
    }
  }
  .head {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .eyebrow {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  .eyebrow a {
    color: inherit;
  }
  h1 {
    font-size: var(--fs-xl);
    line-height: var(--lh-snug);
    overflow-wrap: anywhere;
  }
  @media (min-width: 40rem) {
    h1 {
      font-size: var(--fs-2xl);
    }
  }
  h2 {
    font-size: var(--fs-lg);
    margin-bottom: var(--sp-3);
  }
  h3 {
    font-size: var(--fs-md);
    margin: var(--sp-3) 0 var(--sp-2);
  }
  .aliases {
    font-family: var(--font-serif);
    color: var(--c-ink-muted);
  }
  .badges,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    align-items: center;
  }
  .actions {
    margin-top: var(--sp-2);
  }
  .badge-link {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
    text-decoration: none;
  }
  .pseudo {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .trashed {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
  }
  .trashed p {
    flex: 1 1 14rem;
  }
  .prose {
    max-width: var(--measure);
  }
  .facts {
    display: grid;
    gap: var(--sp-3);
    margin: var(--sp-4) 0 0;
  }
  @media (min-width: 40rem) {
    .facts {
      grid-template-columns: 1fr 1fr;
    }
    .facts .wide {
      grid-column: 1 / -1;
    }
  }
  .facts dt {
    margin-bottom: var(--sp-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .facts dd {
    margin: 0;
  }
  .readings {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .roles {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
    margin: calc(-1 * var(--sp-2)) 0 var(--sp-3);
  }
  .section-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2);
    margin-bottom: var(--sp-3);
  }
  .section-head h2 {
    margin: 0;
  }
  .charts {
    scroll-margin-top: var(--sp-6);
  }
  .log {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .log li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-3);
    padding: var(--sp-2) 0;
    border-bottom: 1px solid var(--c-line);
  }
  .export {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-2);
    margin-top: var(--sp-4);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .download {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    font-weight: var(--fw-medium);
  }
</style>
