<script lang="ts">
  // Connected apps: the state of the MCP server, every app and local token with what it may do, and the
  // ways to change, revoke or delete one. Revoking and deleting say what they do before they do it.
  import type { ConnectedApp, LocalTokenResult } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { call, session } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Icon from '../components/Icon.svelte';
  import Page from '../components/Page.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import RequestsNote from '../shell/RequestsNote.svelte';
  import { toasts } from '../toast.svelte.js';
  import AppCard from './AppCard.svelte';
  import AppEditDialog from './AppEditDialog.svelte';
  import { appNames } from './apps.svelte.js';
  import Callout from './Callout.svelte';
  import Confirm from './Confirm.svelte';
  import CopyButton from './CopyButton.svelte';
  import LocalTokenDialog from './LocalTokenDialog.svelte';
  import McpSwitch from './McpSwitch.svelte';
  import { serverUrl } from './snippets.js';
  import TokenReveal from './TokenReveal.svelte';
  import { nameOr } from './text.js';

  const status = resource((signal) => call('GET /api/mcp/status', { signal }));
  const apps = resource((signal) => call('GET /api/connected-apps', { signal }));

  const ORDER = { approved: 0, pending: 1, revoked: 2 } as const;
  const sorted = $derived(
    [...(apps.data ?? [])].sort(
      (a, b) => ORDER[a.status] - ORDER[b.status] || b.created_at.localeCompare(a.created_at),
    ),
  );
  // Tokens and approvals need MCP on; until the state is known the buttons wait.
  const mcpOn = $derived(status.data?.enabled === true);
  const label = (a: ConnectedApp) => nameOr(a.name, t('mcp.appName.unknown'));

  let creating = $state(false);
  let created = $state.raw<LocalTokenResult | null>(null);
  let revealing = $state(false);
  let editing = $state.raw<ConnectedApp | null>(null);
  let editOpen = $state(false);
  let revoking = $state.raw<ConnectedApp | null>(null);
  let revokeOpen = $state(false);
  let deleting = $state.raw<ConnectedApp | null>(null);
  let deleteOpen = $state(false);
  let busy = $state(false);
  let endpoint = $state<HTMLInputElement>();

  function replace(next: ConnectedApp) {
    apps.set((apps.data ?? []).map((a) => (a.id === next.id ? next : a)));
    void appNames.load(true);
  }

  async function settle() {
    await tick();
    document.getElementById('apps-list-h')?.focus();
  }

  async function revoke() {
    const a = revoking;
    if (!a || busy) return;
    busy = true;
    try {
      replace(await call('POST /api/connected-apps/:id/revoke', { params: { id: a.id } }));
      toasts.show(t('mcp.revoke.done', { name: label(a) }), { tone: 'success' });
      revokeOpen = false;
      await settle();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy = false;
    }
  }

  async function remove() {
    const a = deleting;
    if (!a || busy) return;
    busy = true;
    try {
      await call('DELETE /api/connected-apps/:id', { params: { id: a.id } });
      apps.set((apps.data ?? []).filter((x) => x.id !== a.id));
      void appNames.load(true);
      void session.refreshPending();
      toasts.show(t('mcp.delete.done', { name: label(a) }), { tone: 'success' });
      deleteOpen = false;
      await settle();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy = false;
    }
  }

  function onCreated(result: LocalTokenResult) {
    created = result;
    revealing = true;
    apps.set([result.app, ...(apps.data ?? [])]);
    void appNames.load(true);
  }

  // How many calls each app made, from its own audit events (one small request each, after the list).
  let calls = $state<Record<string, { count: number; more: boolean }>>({});
  $effect(() => {
    const list = apps.data;
    if (!list) return;
    const ctrl = new AbortController();
    void (async () => {
      for (const a of list) {
        if (a.status === 'pending' || untrack(() => calls[a.id])) continue;
        try {
          const page = await call('GET /api/audit-events', {
            query: { actor: `mcp:${a.id}`, action: 'mcp.tool_call', limit: 100 },
            signal: ctrl.signal,
          });
          calls[a.id] = { count: page.items.length, more: page.next_cursor !== null };
        } catch {
          if (ctrl.signal.aborted) return;
        }
      }
    })();
    return () => ctrl.abort();
  });
</script>

<Page title={t('mcp.apps.title')} lead={t('mcp.apps.lead')} help="app:mcp" width="wide">
  {#snippet actions()}
    <Button href={resolve('/settings/permissions')} icon="shield">{t('settings.apps.permissions')}</Button>
    <Button href={resolve('/pending')} icon="inbox">{t('settings.apps.pending')}</Button>
    <Button href={resolve('/settings/audit')} icon="history">{t('settings.apps.audit')}</Button>
    <Button variant="primary" icon="plus" disabled={!mcpOn} onclick={() => (creating = true)}>
      {t('mcp.apps.createToken')}
    </Button>
  {/snippet}

  <div class="stack">
    <RequestsNote />

    <section class="surface status stack" aria-labelledby="apps-status-h">
      <h2 id="apps-status-h">{t('mcp.apps.status.title')}</h2>
      {#if status.loading && !status.data}
        <Skeleton lines={3} />
      {:else if status.error}
        <ErrorState error={status.error} onretry={status.retry} compact />
      {:else if status.data}
        {@const s = status.data}
        <McpSwitch status={s} onchanged={(next) => status.set(next)} />
        {#if !s.enabled}
          <Callout tone="warning" icon="lock">
            <p>
              {s.source === 'operator'
                ? t('mcp.apps.status.offOperator')
                : s.instance_enabled === true && s.personal_enabled === false
                  ? t('mcp.apps.status.offOwn')
                  : s.instance_enabled === false && s.only_account !== true && s.personal_enabled !== undefined
                    ? t('mcp.apps.status.offInstance')
                    : t('mcp.apps.status.off')}
            </p>
          </Callout>
        {:else}
          <p>{t('mcp.apps.status.on')}</p>
          <div class="address">
            <TextInput
              label={t('mcp.apps.status.address')}
              value={s.endpoint_url ?? ''}
              readonly
              spellcheck={false}
              bind:element={endpoint}
              onfocus={() => endpoint?.select()}
              class="control mono"
            />
            <CopyButton
              text={s.endpoint_url ?? ''}
              label={t('mcp.apps.status.copy')}
              done={t('mcp.apps.status.copied')}
              failed={t('mcp.apps.status.copyFailed')}
              onfail={() => endpoint?.select()}
            />
          </div>
          {#if s.oauth_enabled}
            <p class="ok"><Icon name="check" size={18} /> <span>{t('mcp.apps.status.hosted')}</span></p>
          {:else}
            <Callout tone="warning" title={t('mcp.apps.status.noHttps.title')}>
              <p>{t('mcp.apps.status.noHttps.body')}</p>
            </Callout>
          {/if}
          <p class="meta">
            {t('mcp.apps.status.rate', { count: s.default_rate_limit_per_min })}
            {t('mcp.apps.status.waiting', { count: s.pending_clients })}
          </p>
        {/if}
      {/if}
    </section>

    <section aria-labelledby="apps-list-h" class="stack">
      <h2 id="apps-list-h" tabindex="-1">{t('mcp.apps.listLabel')}</h2>
      {#if apps.loading && !apps.data}
        <Skeleton height="9rem" radius="var(--r-lg)" />
      {:else if apps.error}
        <ErrorState error={apps.error} onretry={apps.retry} title={t('mcp.apps.loadFailed')} />
      {:else if sorted.length === 0}
        <EmptyState icon="shield" title={t('mcp.apps.empty.title')} body={t('mcp.apps.empty.body')}>
          {#snippet actions()}
            <Button variant="primary" icon="plus" disabled={!mcpOn} onclick={() => (creating = true)}>
              {t('mcp.apps.createToken')}
            </Button>
          {/snippet}
        </EmptyState>
      {:else}
        <ul class="list">
          {#each sorted as app (app.id)}
            <li>
              <AppCard
                {app}
                calls={calls[app.id]}
                onedit={() => {
                  editing = app;
                  editOpen = true;
                }}
                onrevoke={() => {
                  revoking = app;
                  revokeOpen = true;
                }}
                ondelete={() => {
                  deleting = app;
                  deleteOpen = true;
                }}
              />
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  </div>
</Page>

<LocalTokenDialog
  bind:open={creating}
  catalogue={status.data?.scopes ?? []}
  defaults={status.data?.default_scopes ?? []}
  oncreated={onCreated}
/>
<TokenReveal
  bind:open={revealing}
  result={created}
  url={serverUrl(status.data?.endpoint_url ?? null)}
  onclosed={() => (created = null)}
/>
<AppEditDialog bind:open={editOpen} app={editing} catalogue={status.data?.scopes ?? []} onsaved={replace} />

<Confirm
  bind:open={revokeOpen}
  title={t('mcp.revoke.title', { name: revoking ? label(revoking) : '' })}
  confirm={t('mcp.revoke.confirm')}
  {busy}
  onconfirm={revoke}
>
  {#snippet body()}
    <p>{t('mcp.revoke.body')}</p>
    <p class="meta">{t('mcp.revoke.again')}</p>
  {/snippet}
</Confirm>
<Confirm
  bind:open={deleteOpen}
  title={t('mcp.delete.title', { name: deleting ? label(deleting) : '' })}
  confirm={t('mcp.delete.confirm')}
  {busy}
  onconfirm={remove}
>
  {#snippet body()}<p>{t('mcp.delete.body')}</p>{/snippet}
</Confirm>

<style>
  .status {
    padding: var(--sp-5);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  h2:focus {
    outline: none;
  }
  .ok {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
    color: var(--c-success);
    font-weight: var(--fw-medium);
  }
  .address {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-2);
  }
  .address > :global(:first-child) {
    flex: 1 1 18rem;
  }
  .status :global(.mono) {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
