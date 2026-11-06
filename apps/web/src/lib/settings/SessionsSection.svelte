<script lang="ts">
  // Where you are logged in: each session with its device, coarse network and times, a "Log out" for
  // the others, and "Log out everywhere else". The server never sends a token or a full address.
  import type { SessionView } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import { deviceLabel } from './ops.js';
  import SettingsSection from './SettingsSection.svelte';
  import { focusNear, loadedSettings } from './save.svelte.js';

  const sessions = resource(async () => (await call('GET /api/sessions')).items);
  const tz = loadedSettings().tz;
  let busy = $state<string | null>(null);
  let failure = $state.raw<unknown>(null);
  let list = $state<HTMLElement>();

  async function revoke(s: SessionView, index: number) {
    busy = s.id;
    failure = null;
    try {
      await call('DELETE /api/sessions/:id', { params: { id: s.id } });
      sessions.set((sessions.data ?? []).filter((x) => x.id !== s.id));
      toasts.show(t('ops.sessions.revoked', { device: deviceLabel(s) }), { tone: 'success' });
      await focusNear(list, 'button[data-revoke]', index, document.getElementById('sessions-h'));
    } catch (e) {
      failure = e;
    } finally {
      busy = null;
    }
  }

  async function revokeOthers() {
    busy = 'others';
    failure = null;
    try {
      const { revoked } = await call('POST /api/sessions/revoke-others');
      sessions.set((sessions.data ?? []).filter((x) => x.current));
      toasts.show(t('ops.sessions.othersDone', { count: revoked }), { tone: 'success' });
      await tick();
      document.getElementById('sessions-h')?.focus();
    } catch (e) {
      failure = e;
    } finally {
      busy = null;
    }
  }

  const others = $derived((sessions.data ?? []).filter((s) => !s.current));
</script>

<SettingsSection id="sessions" title={t('ops.sessions.title')} lead={t('ops.sessions.lead')}>
  <div aria-live="polite">
    {#if sessions.data}
      <ul bind:this={list} aria-label={t('ops.sessions.list')}>
        {#each sessions.data as s, i (s.id)}
          {@const device = deviceLabel(s)}
          <li>
            <div class="what">
              <p class="device">
                {device}
                {#if s.current}<Badge tone="accent" icon="check">{t('ops.sessions.current')}</Badge>{/if}
              </p>
              <p class="meta">
                {#if s.network}{t('ops.sessions.network', { network: s.network })} · {/if}{t('ops.sessions.created', { when: formatWhen(s.created_at, tz) })}
              </p>
              <p class="meta">
                {t('ops.sessions.lastSeen', { when: formatWhen(s.last_seen_at, tz) })} · {t('ops.sessions.expires', { when: formatWhen(s.expires_at, tz) })}
              </p>
            </div>
            {#if !s.current}
              <Button
                icon="logout"
                size="sm"
                data-revoke
                loading={busy === s.id}
                aria-label={t('ops.sessions.revokeLabel', { device })}
                onclick={() => revoke(s, i)}
              >
                {t('ops.sessions.revoke')}
              </Button>
            {/if}
          </li>
        {/each}
      </ul>
      {#if others.length === 0}
        <p class="meta">{t('ops.sessions.onlyThis')}</p>
      {:else}
        <div class="cluster">
          <Button icon="logout" loading={busy === 'others'} onclick={revokeOthers}>{t('ops.sessions.others')}</Button>
        </div>
      {/if}
    {:else if sessions.error}
      <ErrorState error={sessions.error} onretry={sessions.retry} compact />
    {:else}
      <Skeleton lines={3} />
    {/if}
    {#if failure}<ErrorState error={failure} compact />{/if}
  </div>
</SettingsSection>

<style>
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0 0 var(--sp-3);
    padding: 0;
    list-style: none;
  }
  li {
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
    min-width: 0;
  }
  p {
    margin: 0;
  }
  .device {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
    font-weight: var(--fw-medium);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
