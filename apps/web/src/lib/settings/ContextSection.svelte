<script lang="ts">
  // Calendar and sky (SPEC §12.2): which context providers the server runs (read-only, an operator
  // setting) and the 子时 convention of the lunar provider.
  import Switch from '../components/Switch.svelte';
  import { type MessageKey, t } from '../i18n/index.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings, sectionSave } from './save.svelte.js';

  const initial = loadedSettings();
  const saver = sectionSave();
  let lateZi = $state(initial.late_zi_next_day);
  const known = new Set(['lunar', 'moon']);
</script>

<SettingsSection
  id="context"
  title={t('settings.context.title')}
  lead={t('settings.context.lead')}
  onsave={(form) => saver.save({ late_zi_next_day: lateZi }, { root: form })}
  busy={saver.busy}
  error={saver.error}
>
  <div class="providers">
    <p class="label">{t('settings.context.providers')}</p>
    {#if initial.providers.length}
      <ul>
        {#each initial.providers as id (id)}
          <li>
            <span class="name">{known.has(id) ? t(`settings.context.provider.${id}` as MessageKey) : id}</span>
            <code>{id}</code>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="meta">{t('settings.context.noProviders')}</p>
    {/if}
    <p class="meta">{t('settings.context.providersHint')}</p>
  </div>
  <Switch label={t('settings.context.lateZi')} hint={t('settings.context.lateZiHint')} bind:checked={lateZi} />
</SettingsSection>

<style>
  .providers {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .label {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2);
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--c-line);
    border-radius: var(--r-sm);
    background: var(--c-paper-sunken);
  }
  code {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
