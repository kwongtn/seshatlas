<script lang="ts" module>
  import type { ConnectedApp, PermissionRequestView } from '@seshatlas/core';

  export type Answer =
    | { kind: 'granted'; request: PermissionRequestView; app: ConnectedApp }
    | { kind: 'denied'; request: PermissionRequestView }
    | { kind: 'closed' };
</script>

<script lang="ts">
  // An approved app was refused for lack of a permission and the owner is asked (decision 12, ADR-0030).
  // The dialog says who, what it tried, and what it needs; Allow gives exactly what is ticked (fewer, or more
  // than it asked for) and works on the app's very next call. Deny keeps it refused; the second deny also
  // keeps it from being queued for a day. Nothing happens by opening or closing the window.
  import type { GrantableScope, ScopeInfo } from '@seshatlas/core';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { call, session } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import { errorCode } from '../errors.js';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import AccountBanner from './AccountBanner.svelte';
  import AppProvenance from './AppProvenance.svelte';
  import Callout from './Callout.svelte';
  import HighConfirm from './HighConfirm.svelte';
  import ScopePicker, { type PickerGroup } from './ScopePicker.svelte';
  import { riskOf } from './scopes.js';
  import { nameOr, viewTz } from './text.js';
  import { actionOf, isolate, scopeList } from './words.js';

  interface Props {
    open: boolean;
    request: PermissionRequestView | null;
    /** The whole catalogue from the server, for risk and wording. */
    catalogue: readonly ScopeInfo[];
    onanswered: (answer: Answer) => void;
  }
  let { open = $bindable(false), request, catalogue, onanswered }: Props = $props();

  let selected = $state<GrantableScope[]>([]);
  let busy = $state<'allow' | 'deny' | 'mute' | null>(null);
  let failure = $state.raw<unknown>(null);
  let seeded: string | null = null;

  const name = $derived(request ? nameOr(request.client.name, t('mcp.appName.unknown')) : '');
  const info = (s: GrantableScope): ScopeInfo =>
    catalogue.find((c) => c.scope === s) ?? { scope: s, label: s, sensitive: false, write: false };
  const needs = $derived((request?.scopes ?? []).map(info));
  // What the app needed that is powerful: never ticked for the owner, who ticks it on purpose (ADR-0035).
  const caution = $derived(needs.filter((s) => riskOf(s) === 'high').map((s) => s.scope));

  // Start from what the app needed, each time a request is opened, leaving the powerful permissions unticked.
  $effect(() => {
    if (!open || !request) {
      seeded = null;
      return;
    }
    if (seeded === request.id) return;
    seeded = request.id;
    // A scope the catalogue does not describe (not loaded, or failed) is not known to be harmless: not ticked (K2).
    selected = request.scopes.filter((s) => {
      const risk = catalogue.find((c) => c.scope === s)?.risk;
      return risk === 'low' || risk === 'medium';
    });
    failure = null;
    busy = null;
  });
  const more = $derived(
    catalogue.filter(
      (c) => !request?.scopes.includes(c.scope) && !request?.current_scopes.includes(c.scope),
    ),
  );
  const groups = $derived<PickerGroup[]>([
    { id: 'needs', title: t('mcp.perm.needs'), scopes: needs, caution },
    ...(more.length
      ? [{ id: 'more', title: t('mcp.perm.more'), note: t('mcp.perm.moreNote'), scopes: more, fold: true }]
      : []),
  ]);
  const high = $derived(
    selected.map(info).filter((s) => riskOf(s) === 'high').map((s) => s.scope),
  );

  // Powerful permissions ticked: Allow asks a second time, naming them (ADR-0053).
  let confirmOpen = $state(false);
  const onAllow = () => (high.length ? (confirmOpen = true) : answer('allow'));

  async function answer(kind: 'allow' | 'deny' | 'mute') {
    const r = request;
    if (!r || busy || (kind === 'allow' && selected.length === 0)) return;
    busy = kind;
    failure = null;
    try {
      if (kind === 'allow') {
        const done = await call('POST /api/permission-requests/:id/grant', {
          params: { id: r.id },
          body: { scopes: selected },
        });
        toasts.show(t('mcp.perm.allowed', { name: isolate(name), list: scopeList(selected) }), {
          tone: 'success',
          timeout: 14_000,
          action: {
            label: t('mcp.perm.seePermissions'),
            run: () => goto(resolve('/settings/permissions')),
          },
        });
        open = false;
        onanswered({ kind: 'granted', request: done.request, app: done.app });
      } else {
        const done = await call('POST /api/permission-requests/:id/deny', {
          params: { id: r.id },
          body: { mute_24h: kind === 'mute' },
        });
        toasts.show(t(kind === 'mute' ? 'mcp.perm.muted' : 'mcp.perm.denied', { name: isolate(name) }), {
          tone: 'success',
        });
        open = false;
        onanswered({ kind: 'denied', request: done });
      }
      void session.refreshPending();
    } catch (e) {
      if (errorCode(e) === 'PERMISSION_REQUEST_CLOSED') {
        toasts.show(t('mcp.perm.closed'));
        open = false;
        onanswered({ kind: 'closed' });
        void session.refreshPending();
      } else failure = e;
    } finally {
      busy = null;
    }
  }
</script>

<Dialog
  bind:open
  title={t('mcp.perm.title', { name: isolate(name) })}
  description={t('mcp.perm.later')}
  size="lg"
>
  {#snippet children()}
    {#if request}
      <div class="stack">
        <AccountBanner />
        <div class="who">
          <p>
            <bdi class="name">{name}</bdi>
            <Badge>{t('mcp.apps.kind', { kind: request.client.kind })}</Badge>
            {t('mcp.perm.intro', { action: actionOf(request.tool) })}
          </p>
          <p class="meta">
            {t('mcp.perm.seen', {
              count: request.count,
              when: formatWhen(request.last_seen_at, viewTz()),
            })}
          </p>
          {#if request.current_scopes.length}
            <p class="meta">{t('mcp.perm.holds', { list: scopeList(request.current_scopes) })}</p>
          {/if}
        </div>

        {#if request.provenance}
          <AppProvenance
            registeredAt={request.provenance.registered_at}
            approvedAt={request.provenance.approved_at}
            lastUsedAt={request.provenance.last_used_at}
            from={request.provenance.registered_from}
            hosts={request.provenance.redirect_hosts}
          />
        {/if}

        <ScopePicker {groups} bind:selected legend={t('mcp.perm.needsLead')} disabled={busy !== null} />

        <p class="tally" role="status">{t('mcp.perm.tally', { count: selected.length })}</p>
        {#if selected.length === 0}
          <p class="tally" id="perm-allow-off">{t('mcp.perm.allowOff')}</p>
        {/if}

        {#if high.length}
          <Callout tone="warning" title={t('mcp.risk.label', { risk: 'high' })}>
            <p>{t('mcp.perm.high', { list: scopeList(high) })}</p>
          </Callout>
        {/if}

        <div class="what">
          <p>{t('mcp.perm.allowWhat')}</p>
          <p class="meta">{t('mcp.perm.denyWhat')}</p>
        </div>

        {#if failure}<ErrorState error={failure} compact />{/if}
      </div>
    {/if}
  {/snippet}
  {#snippet footer()}
    <Button loading={busy === 'mute'} disabled={busy === 'allow' || busy === 'deny'} onclick={() => answer('mute')}>
      {t('mcp.perm.mute')}
    </Button>
    <Button loading={busy === 'deny'} disabled={busy === 'allow' || busy === 'mute'} onclick={() => answer('deny')}>
      {t('mcp.perm.deny')}
    </Button>
    <Button
      variant="primary"
      icon="check"
      loading={busy === 'allow'}
      disabled={selected.length === 0 || busy === 'deny' || busy === 'mute'}
      aria-describedby={selected.length === 0 ? 'perm-allow-off' : undefined}
      onclick={onAllow}
    >
      {t('mcp.perm.allow')}
    </Button>
  {/snippet}
</Dialog>

<HighConfirm
  bind:open={confirmOpen}
  {name}
  scopes={high}
  onconfirm={() => {
    confirmOpen = false;
    void answer('allow');
  }}
/>

<style>
  .who {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .who p {
    margin: 0;
  }
  .name {
    font-weight: var(--fw-semibold);
    overflow-wrap: anywhere;
  }
  .tally {
    margin: 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .what {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .what p {
    margin: 0;
  }
</style>
