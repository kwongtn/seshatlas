<script lang="ts">
  // The retention banner (M9 W3, docs/handoffs/m9-contracts.md section 6, D11): the clients that reached the retention period the person set
  // for them, and those that will within 60 days. It only LISTS. Nothing here deletes anything: "Review" opens the client's page, where the
  // existing steps (trash, then Delete forever with a typed code) stay the only way to delete. Mounted on the clients page and in Settings.
  // Nothing is drawn while both lists are empty, and also when the list cannot be had: the banner is a reminder, and the same list is
  // always one request away (the next visit tries again).

  import { resolve } from '$app/paths';
  import { call } from '../../api/client.svelte.js';
  import { resource } from '../../api/resource.svelte.js';
  import Button from '../../components/Button.svelte';
  import { loadArea, t } from '../../i18n/index.svelte.js';
  import { formatDate } from '../../llm/labels.js';

  void loadArea('professionalReport').catch(() => {});
  const uid = $props.id();
  const list = resource((signal) => call('GET /api/clients/retention', { signal }));
  const due = $derived(list.data?.due ?? []);
  const upcoming = $derived(list.data?.upcoming ?? []);
</script>

{#snippet rows(items: typeof due)}
  <ul class="rows">
    {#each items as r (r.entity_id)}
      <li>
        <div class="who">
          <span class="name">{r.name}</span>
          <span class="meta">
            {t('professionalReport.retention.dueOn', { date: formatDate(r.due_on) })} ·
            {t('professionalReport.retention.months', { months: r.purge_after_months })}
          </span>
        </div>
        <Button
          size="sm"
          href={resolve('/entities/[id]', { id: r.entity_id })}
          aria-label={t('professionalReport.retention.reviewLabel', { name: r.name })}
        >
          {t('professionalReport.retention.review')}
        </Button>
      </li>
    {/each}
  </ul>
{/snippet}

{#if due.length + upcoming.length > 0}
  <section class="retention" aria-labelledby="{uid}-h">
    <h2 id="{uid}-h">{t('professionalReport.retention.title')}</h2>
    <p class="meta">{t('professionalReport.retention.lead')}</p>
    {#if due.length > 0}
      <h3>{t('professionalReport.retention.due')}</h3>
      {@render rows(due)}
    {/if}
    {#if upcoming.length > 0}
      <h3>{t('professionalReport.retention.upcoming')}</h3>
      {@render rows(upcoming)}
    {/if}
  </section>
{/if}

<style>
  .retention {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
  }
  h2 {
    font-size: var(--fs-md);
  }
  h3 {
    font-size: var(--fs-base);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .rows li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2) var(--sp-4);
  }
  .who {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    font-weight: var(--fw-medium);
    overflow-wrap: anywhere;
  }
</style>
