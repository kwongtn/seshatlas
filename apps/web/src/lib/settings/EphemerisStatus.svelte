<script lang="ts">
  // What the western chart is calculated with (ADR-0051, ADR-0054, ADR-0057): the Swiss Ephemeris with houses, or the plain
  // reason it is not running and what to do, the data files that ship with the server (which years they cover), and how
  // to add more. Facts about this server only.
  import type { EphemerisStatus, EphemerisYears } from '@seshatlas/core';
  import { type MessageKey, t } from '../i18n/index.svelte.js';

  /** The Swiss Ephemeris site, https only: where the files for more years and other asteroids are published. */
  const MORE_FILES_URL = 'https://www.astro.com/ftp/swisseph/ephe/';

  let { status }: { status: EphemerisStatus | null } = $props();
  const years = (spans: EphemerisYears[]) =>
    spans.length
      ? spans
          .map((y) => t('charts.eph.range', { from: String(y.from), to: String(y.to) }))
          .join(t('charts.eph.rangeSep'))
      : t('charts.eph.yearsNone');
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
    {#if status.backend === 'swiss'}
      <p>
        {t('charts.eph.years', { planets: years(status.planet_years), asteroids: years(status.asteroid_years) })}
        {t('charts.eph.outside')}
      </p>
    {/if}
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
    {#if status.backend === 'swiss'}
      <p>
        <a href={MORE_FILES_URL} target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">{t('charts.eph.get')}</a>
      </p>
    {/if}
    {#if status.star_file !== undefined}
      <p>
        {status.star_file
          ? t('charts.eph.starFile', { source: status.star_file.source })
          : t('charts.eph.starFileNone')}
      </p>
    {/if}
    {#if status.data_files.length === 0}
      <p class="meta">{t('charts.eph.none')}</p>
    {:else}
      <ul>
        {#each status.data_files as f (`${f.source}:${f.name}`)}
          <li>
            <code>{f.name}</code>: {t('charts.eph.file', { status: f.status, reason: fileReason(f.reason), has: f.reason ? 'yes' : 'no' })}
            ({t('charts.eph.from', { source: f.source })}{f.years ? `, ${t('charts.eph.fileYears', { range: years([f.years]) })}` : ''})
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
