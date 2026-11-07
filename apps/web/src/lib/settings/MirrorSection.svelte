<script lang="ts">
  import type { MirrorExportResult } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import { formatNumber, formatWhen, t } from '../i18n/index.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings } from './save.svelte.js';

  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let result = $state.raw<MirrorExportResult | null>(null);

  async function run() {
    busy = true;
    failure = null;
    try {
      result = await call('POST /api/mirror/export');
    } catch (e) {
      failure = e;
    } finally {
      busy = false;
    }
  }

  const COUNTS = ['readings', 'entities', 'packs', 'attachments', 'tombstones'] as const;
</script>

<SettingsSection id="mirror" title={t('settings.mirror.title')} lead={t('settings.mirror.lead')} help="app:mirror">
  <div class="cluster">
    <Button icon="download" loading={busy} onclick={run}>{t('settings.mirror.run')}</Button>
  </div>
  <div aria-live="polite">
    {#if result}
      <p class="done">{t('settings.mirror.done', { when: formatWhen(result.exported_at, loadedSettings().tz) })}</p>
      <dl>
        <div class="row">
          <dt>{t('settings.mirror.path')}</dt>
          <dd><code>{result.path}</code></dd>
        </div>
        {#each COUNTS as key (key)}
          <div class="row">
            <dt>{t(`settings.mirror.count.${key}`)}</dt>
            <dd>{formatNumber(result.counts[key])}</dd>
          </div>
        {/each}
      </dl>
    {/if}
  </div>
  {#if failure}<ErrorState error={failure} onretry={run} compact />{/if}
</SettingsSection>

<style>
  .done {
    font-weight: var(--fw-medium);
  }
  dl {
    margin: var(--sp-3) 0 0;
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--sp-1) var(--sp-4);
    padding: var(--sp-2) var(--sp-4);
  }
  .row + .row {
    border-top: 1px solid var(--c-line);
  }
  dt {
    color: var(--c-ink-muted);
  }
  dd {
    margin: 0;
    font-variant-numeric: tabular-nums;
  }
  code {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
</style>
