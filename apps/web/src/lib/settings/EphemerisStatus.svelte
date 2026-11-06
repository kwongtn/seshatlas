<script lang="ts">
  // What the western chart is calculated with (ADR-0051, ADR-0054): the Swiss Ephemeris with houses, or the plain
  // reason it is not running and what to do, and how to add the optional data files. Facts about this server only.
  import type { EphemerisStatus } from '@seshatlas/core';
  import { type MessageKey, t } from '../i18n/index.svelte.js';

  let { status }: { status: EphemerisStatus | null } = $props();
  const fileReason = (r: string | null) => {
    const key = `charts.eph.reason.${r ?? 'other'}` as MessageKey;
    const text = t(key);
    return text === key ? t('charts.eph.reason.other') : text;
  };
  const rejected = $derived(status?.data_files.filter((f) => f.status === 'rejected').length ?? 0);
</script>

<div class="eph">
  <h4>{t('charts.eph.title')}</h4>
  <p class="meta">{t('charts.eph.lead')}</p>
  {#if !status}
    <p class="meta">{t('charts.eph.failed')}</p>
  {:else}
    <p>
      {t('charts.eph.line', {
        backend: status.backend,
        version: status.swiss_version ?? '',
        mode: status.mode ?? 'none',
        houses: status.houses_available ? 'yes' : 'no',
      })}
      {#if status.backend === 'swiss'}{t('charts.eph.asteroids', { state: status.asteroids_available ? 'yes' : 'no' })}{/if}
    </p>
    {#if status.backend !== 'swiss'}
      <p class="note">
        {t('charts.eph.degraded', { reason: status.reason ?? 'none' })}
        {t('charts.eph.fixLoad')}
      </p>
    {:else if status.reason === 'ephemeris_files_rejected'}
      <p class="note">{t('charts.eph.rejected', { count: rejected })} {t('charts.eph.fixFiles')}</p>
    {/if}
    <h5>{t('charts.eph.filesTitle')}</h5>
    <p class="meta">{t('charts.eph.files')}</p>
    {#if status.data_files.length === 0}
      <p class="meta">{t('charts.eph.none')}</p>
    {:else}
      <ul>
        {#each status.data_files as f (f.name)}
          <li>
            <code>{f.name}</code>: {t('charts.eph.file', { status: f.status, reason: fileReason(f.reason) })}
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</div>

<style>
  .eph {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  h4,
  h5 {
    margin: 0;
    font-size: var(--fs-base);
    font-weight: var(--fw-medium);
  }
  .note {
    padding-inline-start: var(--sp-3);
    border-inline-start: 3px solid var(--c-warning);
  }
  ul {
    margin: 0;
    padding-inline-start: 1.4em;
  }
  code {
    font-family: var(--font-mono);
    overflow-wrap: anywhere;
  }
</style>
