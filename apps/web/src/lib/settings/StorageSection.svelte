<script lang="ts">
  // Storage (M11.4): where the diary is kept, read-only, for administrators. What the server sends is the engine and, on
  // PostgreSQL, the host, port, database name, TLS mode and pool size, what the database says (version, migrations, the one-server
  // lock) and whether it answered. Never a login, a password or a path. Nothing here changes a setting: the operator chooses it.
  import type { StorageInfo } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Icon from '../components/Icon.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { formatBytes } from './ops.js';
  import SettingsSection from './SettingsSection.svelte';

  type Postgres = Extract<StorageInfo, { backend: 'postgres' }>;

  const storage = resource(() => call('GET /api/settings/storage'));

  // The modes the server knows today. A newer one is shown as the server sent it, never hidden.
  const TLS_MODES = ['off', 'require', 'verify-full'] as const;
  const tlsLabel = (mode: string) => {
    const known = TLS_MODES.find((m) => m === mode);
    return known ? t(`ops.storage.tls.${known}`) : mode;
  };
</script>

{#snippet sqlite(s: Extract<StorageInfo, { backend: 'sqlite' }>)}
  <p>{t('ops.storage.sqliteMeaning')}</p>
  <dl>
    <div class="row">
      <dt>{t('ops.storage.engine')}</dt>
      <dd>{t('ops.storage.sqlite')}</dd>
    </div>
    <div class="row">
      <dt>{t('ops.storage.fileSize')}</dt>
      <dd>{s.file_bytes === null ? t('ops.storage.fileUnknown') : formatBytes(s.file_bytes)}</dd>
    </div>
  </dl>
{/snippet}

{#snippet postgres(s: Postgres)}
  <p>{t('ops.storage.postgresMeaning')}</p>
  <dl>
    <div class="row">
      <dt>{t('ops.storage.engine')}</dt>
      <dd>
        {s.server_version ? t('ops.storage.postgres', { version: s.server_version }) : t('ops.storage.postgresUnknown')}
      </dd>
    </div>
    <div class="row">
      <dt>{t('ops.storage.server')}</dt>
      <dd><code>{s.host}</code></dd>
    </div>
    <div class="row">
      <dt>{t('ops.storage.port')}</dt>
      <dd>{s.port}</dd>
    </div>
    <div class="row">
      <dt>{t('ops.storage.databaseName')}</dt>
      <dd><code>{s.database}</code></dd>
    </div>
    <div class="row">
      <dt>{t('ops.storage.tls')}</dt>
      <dd>{tlsLabel(s.tls)}</dd>
    </div>
    <div class="row">
      <dt>{t('ops.storage.pool')}</dt>
      <dd>{t('ops.storage.poolSize', { count: s.pool_max })}</dd>
    </div>
    {#if s.reachable}
      <div class="row">
        <dt>{t('ops.storage.schema')}</dt>
        <dd>
          {s.migrations === null ? t('ops.storage.migrationsUnknown') : t('ops.storage.migrations', { count: s.migrations })}
        </dd>
      </div>
      <div class="row">
        <dt>{t('ops.storage.lock')}</dt>
        <dd>{s.server_lock_held ? t('ops.storage.lockHeld') : t('ops.storage.lockFree')}</dd>
      </div>
    {/if}
    <div class="row">
      <dt>{t('ops.storage.status')}</dt>
      <dd>
        {#if s.reachable}
          <Badge tone="success" icon="check">{t('ops.storage.reachable')}</Badge>
        {:else}
          <Badge tone="danger" icon="alert">{t('ops.storage.unreachable')}</Badge>
        {/if}
      </dd>
    </div>
  </dl>
  <!-- The backup is a dump, not a file: a person who copies the data folder would otherwise believe the readings are in it. -->
  <p class="backup">
    <Icon name="alert" size={18} />
    <span>{t('ops.storage.backup')}</span>
  </p>
{/snippet}

<SettingsSection id="storage" title={t('ops.storage.title')} lead={t('ops.storage.lead')}>
  <div aria-live="polite">
    {#if storage.data}
      {#if storage.data.backend === 'postgres'}
        {@render postgres(storage.data)}
      {:else}
        {@render sqlite(storage.data)}
      {/if}
    {:else if storage.error}
      <ErrorState error={storage.error} onretry={storage.retry} compact />
    {:else}
      <Skeleton lines={4} />
    {/if}
  </div>
</SettingsSection>

<style>
  dl {
    margin: 0;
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
    text-align: end;
    /* a host name or a socket folder can be one long word */
    overflow-wrap: anywhere;
    min-width: 0;
  }
  .backup {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
    margin: var(--sp-3) 0 0;
    font-size: var(--fs-sm);
  }
  .backup > :global(svg) {
    flex: none;
    margin-top: 1px;
    color: var(--c-warning);
  }
  .backup > span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
</style>
