<script lang="ts">
  import type { InstalledPack, PackKind } from '@seshatlas/core';
  import { call, isAdmin } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { guides } from '../help/guides.svelte.js';
  import { compareText, t } from '../i18n/index.svelte.js';
  import GuidePacks from './GuidePacks.svelte';
  import MethodPacks from './MethodPacks.svelte';
  import PackImport from './PackImport.svelte';
  import SettingsSection from './SettingsSection.svelte';

  const KINDS: readonly PackKind[] = ['deck', 'spread', 'overlay', 'prompts', 'method', 'guide'];
  let installs = $state(0);
  const packs = resource((signal) => call('GET /api/packs', { signal }));

  const groups = $derived.by(() => {
    const all = packs.data ?? [];
    return KINDS.map((kind) => ({
      kind,
      items: all
        .filter((p: InstalledPack) => p.kind === kind)
        .sort((a, b) => compareText(a.name, b.name) || compareText(a.version, b.version)),
    })).filter((g) => g.items.length > 0);
  });
</script>

<!-- Importing a pack changes the whole instance, so the server lets only an administrator do it (MU.3). -->
{#if isAdmin()}
  <SettingsSection id="import" title={t('settings.packs.import')} lead={t('settings.packs.importLead')}>
    <PackImport
      oninstalled={() => {
        packs.retry();
        installs++;
        guides.invalidate(); // a new or updated guide may answer a scope now
      }}
    />
  </SettingsSection>
{/if}

<MethodPacks refresh={installs} />

<GuidePacks refresh={installs} />

<SettingsSection id="installed" title={t('settings.packs.installed')}>
  {#if packs.loading}
    <Skeleton lines={5} />
  {:else if packs.error}
    <ErrorState error={packs.error} onretry={packs.retry} compact />
  {:else if groups.length === 0}
    <EmptyState compact icon="library" title={t('settings.packs.emptyTitle')} body={t('settings.packs.emptyBody')} />
  {:else}
    {#each groups as g (g.kind)}
      <div class="group">
        <h3>{t(`settings.packs.kind.${g.kind}`)}</h3>
        <ul>
          {#each g.items as p (p.ref)}
            <li>
              <span class="name serif">{p.name}</span>
              <code>{p.ref}</code>
              <span class="badges">
                <Badge>{t(`settings.packs.source.${p.source}`)}</Badge>
                {#if p.enabled}
                  <Badge tone="success" icon="check">{t('settings.packs.enabled')}</Badge>
                {:else}
                  <Badge>{t('settings.packs.disabled')}</Badge>
                {/if}
              </span>
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  {/if}
</SettingsSection>

<style>
  .group + .group {
    margin-top: var(--sp-4);
  }
  h3 {
    margin-bottom: var(--sp-2);
    font-size: var(--fs-md);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
  }
  li + li {
    border-top: 1px solid var(--c-line);
  }
  .name {
    flex: 1 1 12rem;
  }
  code {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
    overflow-wrap: anywhere;
  }
  .badges {
    display: flex;
    gap: var(--sp-1);
  }
</style>
