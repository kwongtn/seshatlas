<script lang="ts">
  // Saved filters are made on the timeline; here they can only be removed (with Undo).
  import { resolve } from '$app/paths';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import { errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';
  import { toastUndo } from '../toast.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { focusNear, saveSettings, sectionSave } from './save.svelte.js';

  const saver = sectionSave();
  const filters = $derived(settings.current?.saved_filters ?? []);
  let list = $state<HTMLUListElement>();

  async function remove(name: string, index: number) {
    const removed = filters[index];
    if (!removed) return;
    const ok = await saver.save(
      { saved_filters: filters.filter((f) => f.name !== name) },
      { toast: false },
    );
    if (!ok) return;
    // Undo puts this one filter back where it was, keeping any other change made since.
    const undo = () => {
      const now = settings.current?.saved_filters ?? [];
      const back = now.some((f) => f.name === name)
        ? now
        : [...now.slice(0, index), removed, ...now.slice(index)];
      return saveSettings({ saved_filters: back });
    };
    toastUndo(t('settings.filters.removed', { name }), undo, t('settings.filters.restored'));
    void focusNear(list, '[data-remove]', index, document.getElementById('filters-h'));
  }
</script>

<SettingsSection id="filters" title={t('settings.filters.title')} lead={t('settings.filters.lead')}>
  {#if filters.length === 0}
    <EmptyState compact icon="sliders" title={t('settings.filters.emptyTitle')} body={t('settings.filters.emptyBody')}>
      {#snippet actions()}
        <Button href={resolve('/timeline')} size="sm" icon="list">{t('settings.filters.toTimeline')}</Button>
      {/snippet}
    </EmptyState>
  {:else}
    <ul class="filters" bind:this={list}>
      {#each filters as f, i (f.name)}
        <li>
          <span class="name">{f.name}</span>
          <Button
            size="sm"
            variant="ghost"
            icon="trash"
            data-remove
            aria-label={t('settings.filters.remove', { name: f.name })}
            loading={saver.busy}
            onclick={() => remove(f.name, i)}
          >
            {t('common.remove')}
          </Button>
        </li>
      {/each}
    </ul>
  {/if}
  {#if saver.error}<p class="error" role="alert">{errorMessage(saver.error)}</p>{/if}
</SettingsSection>

<style>
  .filters {
    margin: 0;
    padding: 0;
    list-style: none;
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-4);
  }
  li + li {
    border-top: 1px solid var(--c-line);
  }
  .name {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
