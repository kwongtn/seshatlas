<script lang="ts">
  // The report builder of a session (M9 W3, docs/handoffs/m9-contracts.md sections 3 and 5): what goes into the frozen copy, then "Create
  // report" and the print view. A report holds only the person's own words (D13): the session summary (read only here), the ACCEPTED
  // interpretations they tick, optional follow-up notes and fee, and the disclaimers they choose. Nothing pending or rejected is ever listed.
  import type { ReportView } from '@seshatlas/core';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { call } from '../../api/client.svelte.js';
  import { resource } from '../../api/resource.svelte.js';
  import Button from '../../components/Button.svelte';
  import Dialog from '../../components/Dialog.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import ErrorState from '../../components/ErrorState.svelte';
  import Page from '../../components/Page.svelte';
  import Skeleton from '../../components/Skeleton.svelte';
  import { errorMessage } from '../../errors.js';
  import { formatWhen, t } from '../../i18n/index.svelte.js';
  import { authorLabel } from '../../llm/labels.js';
  import Markdown from '../../llm/Markdown.svelte';
  import { settings } from '../../settings.svelte.js';
  import { toasts } from '../../toast.svelte.js';
  import { reportErrorMessage } from './report-errors.js';
  import { formatFee } from './report-format.js';

  let { id }: { id: string } = $props();
  const uid = $props.id();

  const detail = resource((signal) => call('GET /api/readings/:id', { params: { id }, signal }));
  const d = $derived(detail.data);
  const reading = $derived(d?.reading);
  const isSession = $derived(reading?.kind === 'session');
  const session = $derived(reading?.session ?? null);
  const tz = $derived(reading?.tz ?? 'UTC');

  // The reports of this session are only asked for once the reading is known to be one.
  const reports = resource((signal) =>
    detail.data?.reading.kind === 'session'
      ? call('GET /api/readings/:id/reports', { params: { id }, signal })
      : Promise.resolve(null),
  );

  void settings.load().catch(() => {});
  const disclaimers = $derived(settings.current?.professional?.disclaimers ?? []);

  // What the detail returns as accepted (the server sends nothing else); the filter is a second lock, not the first.
  const accepted = $derived(
    (d?.interpretations ?? []).filter((i) => i.status === 'accepted' && !i.deleted_at),
  );
  const followupCount = $derived(
    (d?.followups ?? []).filter((f) => !f.deleted_at && f.text.trim() !== '').length,
  );
  const summary = $derived(session?.client_visible_summary?.trim() ?? '');
  const hasFee = $derived(session?.fee !== null && session?.fee !== undefined);

  let picked = $state<string[]>([]);
  let withFollowups = $state(false);
  let withFee = $state(false);
  let pickedDisclaimers = $state<string[]>([]);
  // The disclaimers marked `in_reports` start ticked, once, when the settings arrive; later edits of the person are not overwritten.
  let seeded = false;
  $effect(() => {
    if (seeded || !settings.current) return;
    seeded = true;
    pickedDisclaimers = disclaimers.filter((x) => x.in_reports).map((x) => x.id);
  });

  const canCreate = $derived(isSession && (summary !== '' || picked.length > 0));
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);

  async function create(e?: SubmitEvent) {
    e?.preventDefault();
    if (!canCreate || busy) return;
    busy = true;
    failure = null;
    try {
      const made = await call('POST /api/readings/:id/reports', {
        params: { id },
        body: {
          // In the order they are shown (the report keeps the order sent).
          interpretation_ids: accepted.filter((i) => picked.includes(i.id)).map((i) => i.id),
          include_followups: withFollowups,
          include_fee: withFee && hasFee,
          disclaimer_ids: disclaimers
            .filter((x) => pickedDisclaimers.includes(x.id))
            .map((x) => x.id),
        },
      });
      await goto(resolve('/readings/[id]/report/[rid]', { id, rid: made.id }));
    } catch (error) {
      failure = error;
    } finally {
      busy = false;
    }
  }

  // ---- reports already made ----
  let confirming = $state.raw<ReportView | null>(null);
  let confirmOpen = $state(false);
  let deleting = $state(false);
  let deleteFailure = $state.raw<unknown>(null);
  const when = (iso: string) => formatWhen(iso, tz);

  function askDelete(r: ReportView) {
    confirming = r;
    deleteFailure = null;
    confirmOpen = true;
  }
  async function remove() {
    const r = confirming;
    if (!r || deleting) return;
    deleting = true;
    deleteFailure = null;
    try {
      await call('DELETE /api/reports/:id', { params: { id: r.id } });
      confirmOpen = false;
      toasts.show(t('professionalReport.list.deleted'), { tone: 'success' });
      reports.retry();
    } catch (error) {
      deleteFailure = error;
    } finally {
      deleting = false;
    }
  }
</script>

{#if detail.error && !d}
  <Page title={t('professionalReport.builder.title')}>
    <ErrorState error={detail.error} onretry={detail.retry} />
  </Page>
{:else if !d || !reading}
  <Page title={t('professionalReport.builder.title')}>
    <div aria-busy="true"><Skeleton lines={5} /></div>
  </Page>
{:else if !isSession}
  <Page title={t('professionalReport.builder.title')}>
    <EmptyState
      icon="lock"
      title={t('professionalReport.builder.notSession.title')}
      body={t('professionalReport.builder.notSession.body')}
    >
      {#snippet actions()}
        <Button href={resolve('/readings/[id]', { id })}>{t('professionalReport.builder.back')}</Button>
      {/snippet}
    </EmptyState>
  </Page>
{:else}
  <Page
    title={t('professionalReport.builder.title')}
    eyebrow={d.querent_name ?? undefined}
    lead={t('professionalReport.builder.lead')}
  >
    {#snippet actions()}
      <Button href={resolve('/readings/[id]', { id })}>{t('professionalReport.builder.back')}</Button>
    {/snippet}

    <form class="stack" novalidate onsubmit={create}>
      <section aria-labelledby="{uid}-summary" class="block">
        <h2 id="{uid}-summary">{t('professionalReport.builder.summary.title')}</h2>
        {#if summary}
          <p class="quote">{summary}</p>
          <p class="meta">{t('professionalReport.builder.summary.hint')}</p>
        {:else}
          <p>{t('professionalReport.builder.summary.empty')}</p>
        {/if}
        <p><a href={resolve('/readings/[id]/edit', { id })}>{t('professionalReport.builder.summary.edit')}</a></p>
      </section>

      <fieldset class="block">
        <legend><h2>{t('professionalReport.builder.interp.title')}</h2></legend>
        <p class="meta">{t('professionalReport.builder.interp.lead')}</p>
        {#if accepted.length === 0}
          <p>{t('professionalReport.builder.interp.empty')}</p>
        {:else}
          <ul class="picks">
            {#each accepted as i, n (i.id)}
              <li class="check">
                <input
                  id="{uid}-i-{i.id}"
                  type="checkbox"
                  value={i.id}
                  bind:group={picked}
                  aria-describedby="{uid}-ib-{i.id}"
                />
                <label for="{uid}-i-{i.id}">
                  {t('professionalReport.builder.interp.label', {
                    n: n + 1,
                    author: authorLabel(i.author),
                    date: formatWhen(i.created_at, tz, { dateStyle: 'medium' }),
                  })}
                </label>
                <div class="desc prose" id="{uid}-ib-{i.id}">
                  {#if i.body_markdown.trim()}
                    <Markdown source={i.body_markdown} headingOffset={2} />
                  {:else}
                    <p class="meta">{t('professionalReport.builder.interp.untitled')}</p>
                  {/if}
                </div>
              </li>
            {/each}
          </ul>
        {/if}
      </fieldset>

      <fieldset class="block">
        <legend><h2>{t('professionalReport.builder.options.title')}</h2></legend>
        <div class="check">
          <input
            id="{uid}-followups"
            type="checkbox"
            bind:checked={withFollowups}
            disabled={followupCount === 0}
            aria-describedby="{uid}-followups-d"
          />
          <label for="{uid}-followups">{t('professionalReport.builder.followups.label')}</label>
          <p class="desc" id="{uid}-followups-d">
            {followupCount > 0
              ? t('professionalReport.builder.followups.hint', { count: followupCount })
              : t('professionalReport.builder.followups.none')}
          </p>
        </div>
        <div class="check">
          <input
            id="{uid}-fee"
            type="checkbox"
            bind:checked={withFee}
            disabled={!hasFee}
            aria-describedby="{uid}-fee-d"
          />
          <label for="{uid}-fee">{t('professionalReport.builder.fee.label')}</label>
          <p class="desc" id="{uid}-fee-d">
            {session && hasFee && session.fee !== null
              ? t('professionalReport.builder.fee.hint', { amount: formatFee(session.fee, session.currency) })
              : t('professionalReport.builder.fee.none')}
          </p>
        </div>
      </fieldset>

      <fieldset class="block">
        <legend><h2>{t('professionalReport.builder.disclaimers.title')}</h2></legend>
        {#if disclaimers.length === 0}
          <p>{t('professionalReport.builder.disclaimers.none')}</p>
          <p><a href="{resolve('/settings')}#professional">{t('professionalReport.builder.disclaimers.link')}</a></p>
        {:else}
          <p class="meta">{t('professionalReport.builder.disclaimers.lead')}</p>
          <ul class="picks">
            {#each disclaimers as x (x.id)}
              <li class="check">
                <input
                  id="{uid}-d-{x.id}"
                  type="checkbox"
                  value={x.id}
                  bind:group={pickedDisclaimers}
                  aria-describedby="{uid}-db-{x.id}"
                />
                <label for="{uid}-d-{x.id}">{x.title}</label>
                <p class="desc" id="{uid}-db-{x.id}">{x.body}</p>
              </li>
            {/each}
          </ul>
        {/if}
      </fieldset>

      <div class="create">
        {#if failure}<p class="error" role="alert">{reportErrorMessage(failure)}</p>{/if}
        {#if !canCreate}<p class="meta" id="{uid}-blocked">{t('professionalReport.builder.blocked')}</p>{/if}
        <div>
          <Button
            type="submit"
            variant="primary"
            icon="file"
            disabled={!canCreate}
            loading={busy}
            aria-describedby={canCreate ? undefined : `${uid}-blocked`}
          >
            {t('professionalReport.builder.create')}
          </Button>
        </div>
        <p class="meta">{t('professionalReport.builder.saved')}</p>
        <span class="visually-hidden" role="status">{busy ? t('professionalReport.builder.creating') : ''}</span>
      </div>
    </form>

    <section aria-labelledby="{uid}-list" class="block">
      <h2 id="{uid}-list">{t('professionalReport.list.title')}</h2>
      <p class="meta">{t('professionalReport.list.lead')}</p>
      {#if reports.error && !reports.data}
        <ErrorState compact error={reports.error} onretry={reports.retry} />
      {:else if !reports.data}
        <div aria-busy="true"><Skeleton lines={2} /></div>
      {:else if reports.data.items.length === 0}
        <p>{t('professionalReport.list.empty')}</p>
      {:else}
        <ul class="made">
          {#each reports.data.items as r (r.id)}
            <li>
              <div class="what">
                <time datetime={r.created_at}>{t('professionalReport.list.made', { when: when(r.created_at) })}</time>
                <span class="meta">{t('professionalReport.list.version', { version: r.template_version })}</span>
              </div>
              <div class="row-actions">
                <Button
                  size="sm"
                  href={resolve('/readings/[id]/report/[rid]', { id, rid: r.id })}
                  aria-label={t('professionalReport.list.openLabel', { when: when(r.created_at) })}
                >
                  {t('professionalReport.list.open')}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="trash"
                  aria-label={t('professionalReport.list.deleteLabel', { when: when(r.created_at) })}
                  onclick={() => askDelete(r)}
                >
                  {t('professionalReport.list.delete')}
                </Button>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  </Page>

  <Dialog bind:open={confirmOpen} title={t('professionalReport.list.deleteTitle')} size="sm">
    <p>{t('professionalReport.list.deleteBody')}</p>
    {#if deleteFailure}<p class="error" role="alert">{errorMessage(deleteFailure)}</p>{/if}
    {#snippet footer()}
      <Button onclick={() => (confirmOpen = false)}>{t('common.cancel')}</Button>
      <Button variant="danger" icon="trash" loading={deleting} onclick={remove}>
        {t('professionalReport.list.deleteConfirm')}
      </Button>
    {/snippet}
  </Dialog>
{/if}

<style>
  .stack {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  h2 {
    font-size: var(--fs-lg);
  }
  legend {
    padding: 0;
    margin-bottom: var(--sp-2);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .quote {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .picks,
  .made {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .check {
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: var(--sp-3);
    row-gap: var(--sp-1);
    align-items: start;
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    margin: 0.15rem 0 0;
    accent-color: var(--c-accent);
  }
  .check label {
    font-weight: var(--fw-medium);
    overflow-wrap: anywhere;
  }
  .desc {
    grid-column: 2;
    margin: 0;
    min-width: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .create {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    align-items: flex-start;
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .made li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2) var(--sp-4);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .what {
    display: flex;
    flex-direction: column;
  }
  .row-actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
</style>
