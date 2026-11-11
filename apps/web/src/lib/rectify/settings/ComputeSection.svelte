<script lang="ts">
  // Reverse engineer in Settings (MRE U8, docs/handoffs/mre-contracts.md section 8): the person's switch for server compute, the
  // operator's lock when the server forbids it, the limits while the server can run, the honest privacy note, and a pointer to the
  // method pack that asks the questions. The switch saves at once (like Settings > Help). A failed save keeps the choice on screen
  // and offers Try again, because the saved copy says the typed value is still there.
  import { DEFAULT_COMPUTE_PERSON, type RectifyCapabilities } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import { call } from '../../api/client.svelte.js';
  import { resource } from '../../api/resource.svelte.js';
  import Button from '../../components/Button.svelte';
  import ErrorState from '../../components/ErrorState.svelte';
  import Skeleton from '../../components/Skeleton.svelte';
  import Switch from '../../components/Switch.svelte';
  import { loadArea, t } from '../../i18n/index.svelte.js';
  import SettingsSection from '../../settings/SettingsSection.svelte';
  import { loadedSettings, sectionSave } from '../../settings/save.svelte.js';
  import type { SaveStatus } from '../case/store.svelte.js';
  import SavedStatus from '../shared/SavedStatus.svelte';

  const packsHref = `${resolve('/settings/packs')}#methods`;

  // An old settings document has no `compute` group: it reads as the default (on).
  let on = $state(loadedSettings().compute?.server ?? DEFAULT_COMPUTE_PERSON.server);
  let status = $state<SaveStatus>('idle');
  const saver = sectionSave();

  // The rectify strings arrive with this section: the settings page loads only `charts`.
  const caps = resource((signal) =>
    loadArea('rectify').then(() => call('GET /api/rectify/capabilities', { signal })),
  );

  async function change(next: boolean) {
    on = next;
    status = 'saving';
    const ok = await saver.save({ compute: { server: next } }, { toast: false });
    status = ok ? 'saved' : 'failed';
    if (ok) caps.retry(); // `available` and the limits depend on the switch as well as on the operator
  }

  // The limits are shown only while the server can run (the server sends null otherwise).
  const limits = $derived.by(() => {
    const s = caps.data?.compute.server;
    if (
      !s?.available ||
      s.max_job_seconds === null ||
      s.per_user_concurrent === null ||
      s.jobs_per_day === null
    ) {
      return null;
    }
    return {
      seconds: s.max_job_seconds,
      concurrent: s.per_user_concurrent,
      perDay: s.jobs_per_day,
    };
  });
</script>

<SettingsSection id="compute" title={t('rectify.compute.title')} lead={t('rectify.compute.hint')}>
  <Switch label={t('rectify.compute.switch')} bind:checked={on} disabled={status === 'saving'} onchange={change} />
  <SavedStatus {status} error={saver.error} onretry={() => change(on)} />

  {#if caps.data}
    {@const server = caps.data.compute.server}
    {#if !server.operator_enabled}
      <p class="locked">{t('rectify.compute.locked')}</p>
    {/if}
    <p>{t(server.available ? 'rectify.compute.available' : 'rectify.compute.unavailable')}</p>
    {#if limits}
      <ul class="limits">
        <li>{t('rectify.compute.limit.seconds', { n: limits.seconds })}</li>
        <li>{t('rectify.compute.limit.concurrent', { n: limits.concurrent })}</li>
        <li>{t('rectify.compute.limit.perDay', { n: limits.perDay })}</li>
      </ul>
    {/if}
  {:else if caps.error}
    <ErrorState error={caps.error} onretry={caps.retry} compact />
  {:else}
    <Skeleton lines={2} />
  {/if}

  <div class="packs">
    <p>{t('rectify.packs.pointer')}</p>
    <Button href={packsHref} size="sm" icon="library" iconEnd="chevron-right">{t('settings.packs.methods.title')}</Button>
  </div>
  <p class="privacy">{t('rectify.compute.privacy')}</p>
</SettingsSection>

<style>
  p {
    margin: 0;
  }
  .locked {
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .limits {
    margin: 0;
    padding-inline-start: var(--sp-4);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .packs {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3);
    padding-top: var(--sp-2);
    border-top: 1px solid var(--c-line);
  }
  .packs p {
    flex: 1 1 16rem;
  }
  .privacy {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
