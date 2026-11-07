<script lang="ts">
  // Settings → Permissions: every approved app against every permission, with what it holds, what it asked
  // for, and when it last used it. Each cell can be changed in place; a change applies from the app's next
  // call. Below, a clearly separate list of things no app may do (NeverList): not part of the real list.
  import type {
    AppPermission,
    GrantableScope,
    PermissionsOverview as Overview,
    PermissionRequestView,
  } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { resolve } from '$app/paths';
  import { call, session } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import type { IconName } from '../components/Icon.svelte';
  import Page from '../components/Page.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { errorCode, errorMessage } from '../errors.js';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import RequestsNote from '../shell/RequestsNote.svelte';
  import { toasts } from '../toast.svelte.js';
  import Confirm from './Confirm.svelte';
  import NeverList from './NeverList.svelte';
  import PermissionDialog, { type Answer } from './PermissionDialog.svelte';
  import RiskBadge from './RiskBadge.svelte';
  import { scopeKey } from './scopes.js';
  import { nameOr, viewTz } from './text.js';
  import { isolate, scopeList } from './words.js';

  const overview = resource((signal) => call('GET /api/permissions/overview', { signal }));
  type App = Overview['apps'][number];

  const tz = $derived(viewTz());
  const apps = $derived(overview.data?.apps ?? []);
  const catalogue = $derived(overview.data?.catalogue ?? []);
  const defaults = $derived(
    scopeList(overview.data?.default_scopes ?? []) || t('mcp.req.holdsNone'),
  );
  const label = (scope: string) => t('mcp.scope.label', { scope: scopeKey(scope) });
  const nameOf = (a: App) => nameOr(a.name, t('mcp.appName.unknown'));

  type State = 'granted' | 'waiting' | 'denied' | 'asked' | 'never';
  const stateOf = (p: AppPermission): State =>
    p.granted
      ? 'granted'
      : p.request === 'pending'
        ? 'waiting'
        : p.request === 'denied'
          ? 'denied'
          : p.requested_by_app
            ? 'asked'
            : 'never';
  const TONE = {
    granted: 'success',
    waiting: 'warning',
    denied: 'neutral',
    asked: 'neutral',
    never: 'neutral',
  } as const;
  const ICON: Record<State, IconName | undefined> = {
    granted: 'check',
    waiting: 'history',
    denied: 'close',
    asked: 'info',
    never: undefined,
  };

  let busy = $state<string | null>(null);

  async function refresh() {
    overview.set(await call('GET /api/permissions/overview'));
    void session.refreshPending();
  }

  async function change(app: App, scope: GrantableScope, allow: boolean) {
    if (busy) return;
    busy = `${app.id}:${scope}`;
    try {
      // Only the scope this click is about: the server applies it to what the app holds now, so a tab that
      // went stale cannot bring back a permission the owner took away elsewhere (J1).
      await call('PATCH /api/connected-apps/:id', {
        params: { id: app.id },
        body: allow ? { add_scopes: [scope] } : { remove_scopes: [scope] },
      });
      await refresh();
      // The toast is the polite live region: one announcement, not two.
      toasts.show(
        t(allow ? 'mcp.ov.granted' : 'mcp.ov.revoked', {
          name: isolate(nameOf(app)),
          perm: label(scope),
        }),
        { tone: 'success' },
      );
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
      void refresh().catch(() => {});
    } finally {
      busy = null;
    }
  }

  // Granting something high-risk asks first; taking away never does.
  let confirming = $state.raw<{ app: App; scope: GrantableScope } | null>(null);
  let confirmOpen = $state(false);
  function grant(app: App, p: AppPermission) {
    if (p.risk === 'high') {
      confirming = { app, scope: p.scope };
      confirmOpen = true;
    } else void change(app, p.scope, true);
  }
  async function confirmGrant() {
    const c = confirming;
    if (!c) return;
    confirmOpen = false;
    await change(c.app, c.scope, true);
  }

  // A waiting request opens the same dialog as on the Pending page.
  let active = $state.raw<PermissionRequestView | null>(null);
  let dialogOpen = $state(false);
  async function answer(app: App, scope: GrantableScope) {
    if (busy) return;
    busy = `${app.id}:${scope}`;
    try {
      const { items } = await call('GET /api/permission-requests');
      const found = items.find((r) => r.client.id === app.id && r.scopes.includes(scope));
      if (!found) {
        toasts.show(t('mcp.ov.closed'));
        await refresh();
      } else {
        active = found;
        dialogOpen = true;
      }
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy = null;
    }
  }
  async function answered(a: Answer) {
    void a;
    try {
      await refresh();
    } catch (e) {
      if (errorCode(e) !== 'UNAUTHENTICATED') toasts.show(errorMessage(e), { tone: 'error' });
    }
    await tick();
  }
</script>

<Page title={t('mcp.ov.title')} lead={t('mcp.ov.lead')} help="app:scope" width="wide">
  {#snippet actions()}
    <Button href={resolve('/settings/apps')} icon="shield">{t('mcp.ov.apps')}</Button>
  {/snippet}

  <div class="stack">
    <RequestsNote />
    <p class="defaults surface">{t('mcp.ov.defaults', { list: defaults })}</p>

    {#if overview.loading && !overview.data}
      <Skeleton height="14rem" radius="var(--r-lg)" />
    {:else if overview.error && !overview.data}
      <ErrorState error={overview.error} onretry={overview.retry} title={t('mcp.ov.loadFailed')} />
    {:else if apps.length === 0}
      <EmptyState icon="shield" title={t('mcp.ov.empty.title')} body={t('mcp.ov.empty.body')}>
        {#snippet actions()}
          <Button href={resolve('/settings/apps')} icon="shield">{t('mcp.ov.apps')}</Button>
        {/snippet}
      </EmptyState>
    {:else}
      {#each apps as app, ai (app.id)}
        {@const name = nameOf(app)}
        {@const granted = app.permissions.filter((p) => p.granted).length}
        <section class="surface app" id="app-{app.id}" aria-labelledby="ov-{app.id}-h">
          <header>
            <h2 id="ov-{app.id}-h" tabindex="-1"><bdi>{name}</bdi></h2>
            <span class="badges">
              <Badge>{t('mcp.apps.kind', { kind: app.kind })}</Badge>
              {#if app.pending_requests > 0}
                <a href="{resolve('/pending')}?tab=requests">
                  <Badge tone="warning" icon="alert">{t('mcp.ov.waiting', { count: app.pending_requests })}</Badge>
                </a>
              {/if}
            </span>
          </header>
          <ul class="perms" aria-label={t('mcp.ov.list', { name })}>
            {#each app.permissions as p, pi (p.scope)}
              {@const state = stateOf(p)}
              {@const key = `${app.id}:${p.scope}`}
              {@const last = p.granted && granted <= 1}
              <li class="perm" class:high={p.risk === 'high'}>
                <div class="what">
                  <span class="name">{label(p.scope)}</span>
                  <RiskBadge risk={p.risk} help={ai === 0 && pi === 0} />
                  <span class="hint">{t('mcp.scope.hint', { scope: scopeKey(p.scope) })}</span>
                </div>
                <div class="state">
                  <Badge tone={TONE[state]} {...ICON[state] ? { icon: ICON[state] } : {}}>
                    {t('mcp.ov.state', { state })}
                  </Badge>
                </div>
                <div class="use meta">
                  {#if p.last_used_at}
                    {t('mcp.ov.use', { when: formatWhen(p.last_used_at, tz), count: p.call_count })}
                  {:else if p.granted}
                    {t('mcp.ov.useNone')}
                  {/if}
                </div>
                <div class="act">
                  {#if state === 'waiting'}
                    <Button
                      size="sm"
                      variant="primary"
                      loading={busy === key}
                      aria-label={t('mcp.ov.reviewLabel', { name, perm: label(p.scope) })}
                      onclick={() => answer(app, p.scope)}
                    >
                      {t('mcp.ov.review')}
                    </Button>
                  {:else}
                    <Button
                      size="sm"
                      loading={busy === key}
                      disabled={last}
                      aria-label={t(p.granted ? 'mcp.ov.revokeLabel' : 'mcp.ov.grantLabel', { name, perm: label(p.scope) })}
                      onclick={() => (p.granted ? change(app, p.scope, false) : grant(app, p))}
                    >
                      {p.granted ? t('mcp.ov.revoke') : t('mcp.ov.grant')}
                    </Button>
                  {/if}
                </div>
              </li>
            {/each}
          </ul>
          {#if granted <= 1}<p class="meta">{t('mcp.ov.lastOne', { name })}</p>{/if}
        </section>
      {/each}
    {/if}

    <NeverList />
  </div>
</Page>

<Confirm
  bind:open={confirmOpen}
  title={t('mcp.ov.confirm.title')}
  confirm={t('mcp.ov.confirm.yes')}
  tone="primary"
  onconfirm={confirmGrant}
>
  {#snippet body()}
    {#if confirming}
      <p>
        {t('mcp.ov.confirm.body', {
          name: isolate(nameOf(confirming.app)),
          perm: label(confirming.scope),
          what: t('mcp.scope.hint', { scope: scopeKey(confirming.scope) }),
        })}
      </p>
    {/if}
  {/snippet}
</Confirm>

<PermissionDialog bind:open={dialogOpen} request={active} {catalogue} onanswered={answered} />

<style>
  .defaults {
    margin: 0;
    padding: var(--sp-4) var(--sp-5);
  }
  .app {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4) var(--sp-5);
    scroll-margin-top: var(--sp-6);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2) var(--sp-3);
  }
  h2 {
    font-size: var(--fs-lg);
    min-width: 0;
    overflow-wrap: anywhere;
  }
  h2:focus {
    outline: none;
  }
  .badges {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  .badges a {
    text-decoration: none;
  }
  .perms {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .perm {
    display: grid;
    gap: var(--sp-2) var(--sp-4);
    align-items: center;
    padding: var(--sp-3) var(--sp-4);
  }
  .perm + .perm {
    border-top: 1px solid var(--c-line);
  }
  .perm.high {
    border-inline-start: 4px solid var(--c-warning);
    background: var(--c-warning-soft);
  }
  .what {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-2);
    min-width: 0;
  }
  .name {
    font-weight: var(--fw-medium);
  }
  .hint {
    flex-basis: 100%;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .perm.high .hint {
    color: var(--c-ink);
  }
  .use {
    min-height: 1em;
  }
  .act {
    display: flex;
    justify-content: flex-start;
  }
  @media (min-width: 52rem) {
    .perm {
      grid-template-columns: minmax(0, 2.2fr) 11rem minmax(0, 1.3fr) 8rem;
    }
    .act {
      justify-content: flex-end;
    }
  }
</style>
