<script lang="ts">
  // The audit log of what apps did and what the person decided about them. Filters live in the address
  // (`?actor=mcp:<id>&action=mcp.tool_call`), so a link from an app's card lands on its own events.
  import { type AuditEventView, shortId } from '@seshatlas/core';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Page from '../components/Page.svelte';
  import Select from '../components/Select.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { appNames } from './apps.svelte.js';
  import { AUDIT_ACTIONS, describe } from './audit.js';
  import { nameOr, viewTz } from './text.js';

  const actor = $derived(page.url.searchParams.get('actor') ?? '');
  const action = $derived(page.url.searchParams.get('action') ?? '');
  void appNames.load().catch(() => {});

  interface Log {
    items: AuditEventView[];
    next: string | null;
  }
  const log = resource<Log>(async (signal) => {
    const out = await call('GET /api/audit-events', {
      query: { limit: 50, ...(actor ? { actor } : {}), ...(action ? { action } : {}) },
      signal,
    });
    return { items: out.items, next: out.next_cursor };
  });

  let more = $state(false);
  let moreError = $state.raw<unknown>(null);

  async function loadMore() {
    const l = log.data;
    if (!l?.next || more) return;
    more = true;
    moreError = null;
    try {
      const out = await call('GET /api/audit-events', {
        query: {
          limit: 50,
          cursor: l.next,
          ...(actor ? { actor } : {}),
          ...(action ? { action } : {}),
        },
      });
      log.set({ items: [...l.items, ...out.items], next: out.next_cursor });
    } catch (e) {
      moreError = e;
    } finally {
      more = false;
    }
  }

  function filter(next: { actor?: string; action?: string }) {
    const q = new URLSearchParams();
    const a = next.actor ?? actor;
    const w = next.action ?? action;
    if (a) q.set('actor', a);
    if (w) q.set('action', w);
    const qs = q.toString();
    void goto(`${resolve('/settings/audit')}${qs ? `?${qs}` : ''}`, {
      replace: true,
      reset: false,
    });
  }

  const actorOptions = $derived([
    { value: '', label: t('mcp.audit.anyone') },
    { value: 'user', label: t('mcp.audit.actor.user') },
    { value: 'system', label: t('mcp.audit.actor.system') },
    { value: 'mcp:', label: t('mcp.audit.actor.mcp') },
    { value: 'oauth:', label: t('mcp.audit.actor.oauth') },
    ...appNames.all.map(([id, name]) => ({
      value: `mcp:${id}`,
      label: t('mcp.audit.actor.app', { name: nameOr(name, t('mcp.appName.unknown')) }),
    })),
    // A link to an app that is gone still shows what it filters by.
    ...(actor.startsWith('mcp:') &&
    actor.length > 4 &&
    !appNames.all.some(([id]) => `mcp:${id}` === actor)
      ? [{ value: actor, label: t('mcp.audit.actor.app', { name: t('mcp.appName.deleted') }) }]
      : []),
  ]);
  const actionOptions = $derived([
    { value: '', label: t('mcp.audit.anything') },
    ...AUDIT_ACTIONS.map((a) => ({ value: a, label: t('mcp.audit.action', { action: a }) })),
  ]);

  const tz = $derived(viewTz());
  const items = $derived(log.data?.items ?? []);

  function href(e: AuditEventView): string | null {
    if (!e.target_id) return null;
    if (e.target_type === 'reading') return resolve('/readings/[id]', { id: e.target_id });
    if (e.target_type === 'entity') return resolve('/entities/[id]', { id: e.target_id });
    if (e.target_type === 'oauth_client') return resolve('/settings/apps');
    return null;
  }
</script>

<Page title={t('mcp.audit.title')} lead={t('mcp.audit.lead')} width="wide">
  {#snippet actions()}
    <Button href={resolve('/settings/apps')} icon="shield">{t('mcp.consent.apps')}</Button>
  {/snippet}

  <div class="stack">
    <p class="meta">{t('mcp.audit.noContent')}</p>
    <div class="filters">
      <Select label={t('mcp.audit.who')} options={actorOptions} value={actor} onchange={(e) => filter({ actor: e.currentTarget.value })} />
      <Select label={t('mcp.audit.what')} options={actionOptions} value={action} onchange={(e) => filter({ action: e.currentTarget.value })} />
    </div>

    {#if log.loading && !log.data}
      <Skeleton lines={8} />
    {:else if log.error && !log.data}
      <ErrorState error={log.error} onretry={log.retry} title={t('mcp.audit.loadFailed')} />
    {:else if items.length === 0}
      <EmptyState compact icon="history" title={t('mcp.audit.empty')} />
    {:else}
      <p class="meta" role="status">{t('mcp.audit.count', { count: items.length })}</p>
      <ol class="events surface" aria-label={t('mcp.audit.list')}>
        {#each items as e (e.id)}
          {@const line = describe(e)}
          {@const link = href(e)}
          <li>
            <time class="meta" datetime={e.created_at}>{formatWhen(e.created_at, tz)}</time>
            <p class="what">{line.sentence}</p>
            <p class="meta details">
              {#if line.result}
                <Badge tone={line.result === 'ok' ? 'success' : 'warning'}>{t('mcp.audit.result', { result: line.result })}</Badge>
              {/if}
              {#if e.target_id}
                {#if link}
                  <a href={link}>{t('mcp.audit.target', { type: e.target_type, id: shortId(e.target_id) })}</a>
                {:else}
                  <span>{t('mcp.audit.target', { type: e.target_type, id: shortId(e.target_id) })}</span>
                {/if}
              {/if}
              {#if line.moreIds}<span>{t('mcp.audit.moreIds', { count: line.moreIds })}</span>{/if}
              {#each line.notes as n (n)}<span>{n}</span>{/each}
            </p>
          </li>
        {/each}
      </ol>
      {#if moreError}<ErrorState error={moreError} compact />{/if}
      {#if log.data?.next}
        <div class="cluster more"><Button loading={more} onclick={loadMore}>{t('mcp.audit.more')}</Button></div>
      {/if}
    {/if}
  </div>
</Page>

<style>
  .filters {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: var(--sp-3);
    max-width: 44rem;
  }
  .events {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-3) var(--sp-4);
  }
  li + li {
    border-top: 1px solid var(--c-line);
  }
  .what {
    overflow-wrap: anywhere;
  }
  .details {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-3);
  }
  .more {
    justify-content: center;
  }
</style>
