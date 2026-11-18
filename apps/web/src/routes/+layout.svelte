<script lang="ts">
  import '#lib/styles/tokens.css';
  import '#lib/styles/base.css';
  import { session } from '#lib/api/client.svelte.js';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import ShortcutHelp from '#lib/components/ShortcutHelp.svelte';
  import ToastHost from '#lib/components/ToastHost.svelte';
  import FirstRunQuestion from '#lib/help/FirstRunQuestion.svelte';
  import { firstRun } from '#lib/help/firstRun.svelte.js';
  import { i18n, preferredUiLocale, t } from '#lib/i18n/index.svelte.js';
  import { isPlainKey, isTypingTarget } from '#lib/keys.js';
  import { appNames } from '#lib/mcp/apps.svelte.js';
  import { entityNames } from '#lib/mentions/names.svelte.js';
  import { clearOfflineData, warmOfflineCache } from '#lib/offline.js';
  import InviteAccept from '#lib/people/InviteAccept.svelte';
  import { takeLink } from '#lib/people/link.js';
  import ResetAccept from '#lib/people/ResetAccept.svelte';
  import ResetNotice from '#lib/people/ResetNotice.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import AppShell from '#lib/shell/AppShell.svelte';
  import Boot from '#lib/shell/Boot.svelte';
  import Login from '#lib/shell/Login.svelte';
  import Setup from '#lib/shell/Setup.svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  let { children } = $props();
  let help = $state(false);

  // An invitation or reset link (#invite=, #reset=) is read and removed from the address bar before any request (MU.2).
  let link = $state(takeLink());

  i18n.locale = preferredUiLocale();
  void session.refresh();

  $effect(() => {
    const state = session.state;
    if (state === 'logged_in') {
      if (session.user) i18n.locale = session.user.ui_locale;
      const warm = () =>
        void settings
          .load()
          .then((s) => warmOfflineCache({ tz: s.tz }))
          .catch(() => {});
      warm();
      // The first visit has no controlling worker yet: warm once it takes over (E2E-010).
      navigator.serviceWorker?.addEventListener('controllerchange', warm, { once: true });
      return () => navigator.serviceWorker?.removeEventListener('controllerchange', warm);
    } else if (state === 'logged_out' || state === 'needs_setup') {
      // An expired session leaves nothing readable behind; drafts stay for after login.
      settings.reset();
      firstRun.ask = false;
      entityNames.clear();
      appNames.clear();
      void clearOfflineData();
    }
  });

  function onkeydown(e: KeyboardEvent) {
    if (session.state !== 'logged_in' || !isPlainKey(e) || isTypingTarget(e.target)) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.key === '?') {
      e.preventDefault();
      help = true;
    } else if (e.key === '/') {
      e.preventDefault();
      void goto(resolve('/search'));
    } else if (e.key === 'n' && !e.shiftKey) {
      e.preventDefault();
      void goto(resolve('/readings/new'));
    }
  }
</script>

<svelte:window {onkeydown} />

{#if session.state === 'loading'}
  <Boot />
{:else if session.state === 'unreachable'}
  <main class="unreachable" id="main">
    <ErrorState title={t('boot.failed')} error={session.failure} onretry={() => session.refresh()} />
  </main>
{:else if link && link.kind === 'invite'}
  <InviteAccept token={link.token} ondone={() => (link = null)} />
{:else if link}
  <ResetAccept token={link.token} ondone={() => (link = null)} />
{:else if firstRun.ask && session.state === 'logged_in'}
  <FirstRunQuestion />
{:else if session.state === 'needs_setup'}
  <Setup />
{:else if session.state === 'logged_out'}
  <Login />
{:else}
  {#snippet body()}
    <svelte:boundary>
      {@render children()}
      {#snippet failed(error, reset)}
        <div class="page"><ErrorState {error} onretry={reset} /></div>
      {/snippet}
    </svelte:boundary>
  {/snippet}
  <!-- The print view of a chart (ADR-0072) and of a report (M9) are bare pages: no navigation or other chrome. -->
  {#if /^\/entities\/[^/]+\/chart\/print$/.test(page.url.pathname) || /^\/readings\/[^/]+\/report\/[^/]+$/.test(page.url.pathname)}
    {@render body()}
  {:else}
    <AppShell>
      <ResetNotice />
      {@render body()}
    </AppShell>
  {/if}
{/if}

<ToastHost />
<ShortcutHelp bind:open={help} />

<style>
  .unreachable {
    display: grid;
    place-items: center;
    min-height: 100dvh;
    padding: var(--gutter);
  }
  .page {
    padding: var(--sp-5) var(--gutter);
  }
</style>
