<script lang="ts">
  // One connected app: what it may do, how people appear to it, when it was last used, and the ways to
  // change or cut it off. The name and addresses are the app's own words, shown as plain text.
  import type { ConnectedApp } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import { formatWhen, i18n, t } from '../i18n/index.svelte.js';
  import Callout from './Callout.svelte';
  import { scopeKey } from './scopes.js';
  import { nameOr, plainName, viewTz } from './text.js';
  import { networkLabel } from './words.js';

  interface Props {
    app: ConnectedApp;
    calls?: { count: number; more: boolean } | undefined;
    onedit: () => void;
    onrevoke: () => void;
    ondelete: () => void;
  }
  let { app, calls, onedit, onrevoke, ondelete }: Props = $props();

  const name = $derived(nameOr(app.name, t('mcp.appName.unknown')));
  const tz = $derived(viewTz());
  const when = (ts: string) => formatWhen(ts, tz);
  const list = $derived(
    new Intl.ListFormat(i18n.locale, { style: 'short', type: 'conjunction' }).format(
      app.scopes.map((s) => t('mcp.scope.label', { scope: scopeKey(s) })),
    ),
  );
  const tokenExpired = $derived(
    app.kind === 'local' &&
      app.token_expires_at !== null &&
      Date.parse(app.token_expires_at) < Date.now(),
  );
  const tone = $derived(
    app.status === 'approved' ? 'success' : app.status === 'pending' ? 'warning' : 'danger',
  );
  const activity = $derived(
    `${resolve('/settings/audit')}?actor=${encodeURIComponent(`mcp:${app.id}`)}`,
  );
  const queue = $derived(`${resolve('/pending')}?client=${encodeURIComponent(app.id)}`);
  const permissionsHref = $derived(`${resolve('/settings/permissions')}#app-${app.id}`);
  const asking = $derived((app.permissions ?? []).filter((p) => p.request === 'pending').length);
  const requestsHref = $derived(
    `${resolve('/pending')}?tab=requests&client=${encodeURIComponent(app.id)}`,
  );
</script>

<article class="surface card" aria-labelledby="app-{app.id}">
  <header>
    <h3 id="app-{app.id}"><bdi>{name}</bdi></h3>
    <span class="badges">
      <Badge>{t('mcp.apps.kind', { kind: app.kind })}</Badge>
      <Badge {tone} icon={app.status === 'approved' ? 'check' : app.status === 'revoked' ? 'close' : 'history'}>
        {t('mcp.apps.status', { status: app.status })}
      </Badge>
      {#if tokenExpired}<Badge tone="warning" icon="alert">{t('mcp.apps.expiredToken')}</Badge>{/if}
    </span>
  </header>

  {#if app.status === 'pending'}
    <Callout><p>{t('mcp.apps.pendingHow')}</p></Callout>
  {/if}

  <dl>
    {#if app.status !== 'pending'}
      <div class="wide">
        <dt>{t('mcp.apps.facts.permissions')}</dt>
        <dd>
          {list}
          {#if app.status === 'approved'}
            <a class="more" href={permissionsHref} aria-label={t('mcp.apps.permissionsLinkLabel', { name })}>
              {t('mcp.apps.permissionsLink')}
            </a>
          {/if}
        </dd>
      </div>
      <div><dt>{t('mcp.apps.facts.people')}</dt><dd>{t('mcp.profile.label', { profile: app.redaction_profile })}</dd></div>
      <div><dt>{t('mcp.apps.facts.clients')}</dt><dd>{app.can_see_clients ? t('mcp.apps.clientsYes') : t('mcp.apps.clientsNo')}</dd></div>
      <div><dt>{t('mcp.apps.facts.rate')}</dt><dd>{t('mcp.apps.rate', { count: app.rate_limit_per_min })}</dd></div>
      <div><dt>{t('mcp.apps.facts.lastUsed')}</dt><dd>{app.last_used_at ? when(app.last_used_at) : t('mcp.apps.never')}</dd></div>
      <div>
        <dt>{t('mcp.apps.facts.calls')}</dt>
        <dd>
          {#if !calls}{t('mcp.apps.callsUnknown')}
          {:else if calls.more}{t('mcp.apps.callsMore', { count: calls.count })}
          {:else if calls.count === 0}{t('mcp.apps.callsNone')}
          {:else}{t('mcp.apps.callsKnown', { count: calls.count })}{/if}
        </dd>
      </div>
    {/if}
    {#if app.kind === 'local' && app.token_expires_at}
      <div><dt>{t('mcp.apps.facts.tokenEnds')}</dt><dd>{when(app.token_expires_at)}</dd></div>
    {/if}
    {#if app.kind === 'oauth' && app.redirect_hosts.length}
      <div class="wide">
        <dt>{t('mcp.apps.facts.sends')}</dt>
        <dd class="hosts">{app.redirect_hosts.map((h) => plainName(h, 120)).join(', ')}</dd>
      </div>
    {/if}
    {#if app.status === 'pending' && app.pending_expires_at}
      <div><dt>{t('mcp.apps.facts.waitingUntil')}</dt><dd>{when(app.pending_expires_at)}</dd></div>
    {/if}
    {#if app.status === 'revoked' && app.revoked_at}
      <div><dt>{t('mcp.apps.facts.revoked')}</dt><dd>{when(app.revoked_at)}</dd></div>
    {/if}
    <div><dt>{t('mcp.apps.facts.created')}</dt><dd>{when(app.created_at)}</dd></div>
    {#if app.kind === 'oauth'}
      <div>
        <dt>{t('mcp.from.where')}</dt>
        <dd class="hosts">{networkLabel(app.registered_from)}</dd>
      </div>
    {/if}
  </dl>

  {#if asking > 0}
    <p>
      {t('mcp.apps.asking')}
      <a href={requestsHref}>{t('mcp.apps.askingLink')}</a>
    </p>
  {/if}

  {#if app.pending_interpretations > 0}
    <p>
      <a href={queue}>{t('mcp.apps.waitingItems', { count: app.pending_interpretations })}</a>
    </p>
  {/if}

  <footer class="cluster">
    {#if app.status === 'approved'}
      <Button size="sm" icon="edit" aria-label={t('mcp.apps.editLabel', { name })} onclick={onedit}>{t('mcp.apps.edit')}</Button>
    {/if}
    {#if app.status !== 'pending'}
      <Button size="sm" icon="history" href={activity} aria-label={t('mcp.apps.activityLabel', { name })}>{t('mcp.apps.activity')}</Button>
    {/if}
    {#if app.status === 'approved'}
      <Button size="sm" icon="lock" aria-label={t('mcp.apps.revokeLabel', { name })} onclick={onrevoke}>{t('mcp.apps.revoke')}</Button>
    {/if}
    <Button size="sm" variant="danger" icon="trash" aria-label={t('mcp.apps.deleteLabel', { name })} onclick={ondelete}>{t('mcp.apps.delete')}</Button>
  </footer>
</article>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4) var(--sp-5);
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
  .badges {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  dl {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9.5rem, 1fr));
    gap: var(--sp-3) var(--sp-4);
    margin: 0;
  }
  dl > div {
    min-width: 0;
  }
  .wide {
    grid-column: 1 / -1;
  }
  dt {
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .more {
    margin-inline-start: var(--sp-2);
    white-space: nowrap;
  }
  .hosts {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
</style>
