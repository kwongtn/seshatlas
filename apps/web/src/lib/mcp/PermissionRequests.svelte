<script lang="ts">
  // The permission requests of the Pending page: approved apps that were refused for lack of a permission.
  // Each one opens the permission dialog; nothing here answers by itself, and nothing opens by itself.
  import type { PermissionRequestView, ScopeInfo } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { focusNear } from '../settings/save.svelte.js';
  import Callout from './Callout.svelte';
  import PermissionDialog, { type Answer } from './PermissionDialog.svelte';
  import RiskBadge from './RiskBadge.svelte';
  import { riskOf, scopeKey } from './scopes.js';
  import { nameOr, viewTz } from './text.js';
  import { actionOf, scopeList } from './words.js';

  interface Props {
    /** Only requests of this app (`?client=`). */
    client?: string | null;
  }
  let { client = null }: Props = $props();

  let showAnswered = $state(false);
  const list = resource(
    async (signal) =>
      (
        await call('GET /api/permission-requests', {
          query: { status: showAnswered ? 'all' : 'pending' },
          signal,
        })
      ).items,
  );
  const status = resource((signal) => call('GET /api/mcp/status', { signal }));

  const items = $derived((list.data ?? []).filter((r) => !client || r.client.id === client));
  const catalogue = $derived(status.data?.scopes ?? []);
  const defaults = $derived(status.data?.default_scopes ?? []);
  const infoOf = (scope: string): ScopeInfo | undefined => catalogue.find((c) => c.scope === scope);
  const tz = $derived(viewTz());

  let active = $state.raw<PermissionRequestView | null>(null);
  let dialogOpen = $state(false);
  let listEl = $state<HTMLElement>();
  let heading = $state<HTMLElement>();

  function review(r: PermissionRequestView) {
    active = r;
    dialogOpen = true;
  }

  async function answered(a: Answer) {
    const index = items.findIndex((i) => i.id === active?.id);
    if (a.kind === 'closed') list.retry();
    else if (showAnswered)
      list.set((list.data ?? []).map((i) => (i.id === a.request.id ? a.request : i)));
    else list.set((list.data ?? []).filter((i) => i.id !== a.request.id));
    await tick();
    await focusNear(listEl, 'article h3', index, heading);
  }
</script>

<h2 id="requests-h" tabindex="-1" class="visually-hidden" bind:this={heading}>{t('mcp.req.tab.requests')}</h2>
<p class="lead">{t('mcp.req.lead')}</p>

<label class="toggle">
  <input type="checkbox" bind:checked={showAnswered} />
  <span>{t('mcp.req.showAnswered')}</span>
</label>

<div>
  {#if (list.loading && !list.data) || (status.loading && !status.data)}
    <Skeleton height="10rem" radius="var(--r-lg)" />
  {:else if list.error}
    <ErrorState error={list.error} onretry={list.retry} title={t('mcp.req.loadFailed')} />
  {:else if status.error}
    <ErrorState error={status.error} onretry={status.retry} title={t('mcp.req.loadFailed')} />
  {:else if items.length === 0}
    <EmptyState
      icon="shield"
      title={t('mcp.req.empty.title')}
      body={t('mcp.req.empty.body', { defaults: scopeList(defaults) })}
    />
  {:else}
    <p class="meta count" role="status">
      {t('mcp.req.count', { count: items.filter((r) => r.status === 'pending').length })}
    </p>
    <ul bind:this={listEl} class="items" aria-label={t('mcp.req.list')}>
      {#each items as r (r.id)}
        {@const name = nameOr(r.client.name, t('mcp.appName.unknown'))}
        <li>
          <article class="surface card" aria-labelledby="rq-{r.id}-h">
            <header>
              <h3 id="rq-{r.id}-h" tabindex="-1"><bdi>{name}</bdi></h3>
              <span class="badges">
                <Badge>{t('mcp.apps.kind', { kind: r.client.kind })}</Badge>
                <RiskBadge risk={r.risk} />
                {#if r.status !== 'pending'}
                  <Badge tone={r.status === 'granted' ? 'success' : 'danger'} icon={r.status === 'granted' ? 'check' : 'close'}>
                    {t('mcp.req.status', { status: r.status })}
                  </Badge>
                {/if}
              </span>
            </header>
            <p>{t('mcp.req.refused', { action: actionOf(r.tool) })}</p>
            <p class="meta">{t('mcp.req.seen', { count: r.count, when: formatWhen(r.last_seen_at, tz) })}</p>
            <dl>
              <div>
                <dt>{t('mcp.req.needs')}</dt>
                <dd>
                  <ul class="needs">
                    {#each r.scopes as s (s)}
                      {@const risk = riskOf(infoOf(s) ?? { scope: s })}
                      <li>
                        <span>{t('mcp.scope.label', { scope: scopeKey(s) })}</span>
                        <RiskBadge {risk} />
                      </li>
                    {/each}
                  </ul>
                </dd>
              </div>
              <div>
                <dt>{t('mcp.req.holds')}</dt>
                <dd>{r.current_scopes.length ? scopeList(r.current_scopes) : t('mcp.req.holdsNone')}</dd>
              </div>
            </dl>
            {#if r.muted_until}
              <Callout><p>{t('mcp.req.muted', { when: formatWhen(r.muted_until, tz) })}</p></Callout>
            {/if}
            <footer>
              <Button
                variant={r.status === 'pending' ? 'primary' : 'secondary'}
                size="sm"
                aria-label={t('mcp.req.reviewLabel', { name })}
                onclick={() => review(r)}
              >
                {t('mcp.req.review')}
              </Button>
            </footer>
          </article>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<PermissionDialog bind:open={dialogOpen} request={active} {catalogue} onanswered={answered} />

<style>
  .lead {
    margin-bottom: var(--sp-3);
    max-width: var(--measure);
    color: var(--c-ink-muted);
  }
  .toggle {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    margin-bottom: var(--sp-3);
    font-size: var(--fs-sm);
    cursor: pointer;
  }
  .toggle input {
    width: 1.1rem;
    height: 1.1rem;
    margin: 0;
  }
  .count {
    margin-bottom: var(--sp-3);
  }
  .items {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4) var(--sp-5);
  }
  .card p {
    margin: 0;
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2) var(--sp-3);
  }
  h3 {
    font-size: var(--fs-md);
    min-width: 0;
    overflow-wrap: anywhere;
  }
  h3:focus {
    outline: none;
  }
  .badges {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  dl {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
    gap: var(--sp-3) var(--sp-5);
    margin: 0;
  }
  dt {
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .needs {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .needs li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
</style>
