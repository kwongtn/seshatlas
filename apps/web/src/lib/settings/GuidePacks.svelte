<script lang="ts">
  // Settings > Packs > Guides (ADR-0081). Guides are read while Beginner mode is on and by the Glossary, so with the mode off this
  // section asks for nothing until the person presses "Show guides" (the app makes no guide request on an ordinary route then).

  import { resolve } from '$app/paths';
  import Button from '../components/Button.svelte';
  import { beginner } from '../help/beginner.svelte.js';
  import { t } from '../i18n/index.svelte.js';
  import GuideChoice from './GuideChoice.svelte';
  import SettingsSection from './SettingsSection.svelte';

  // Bump `refresh` after a pack was installed on the same page: the list is read again.
  let { refresh = 0 }: { refresh?: number } = $props();
  let asked = $state(false);
</script>

<SettingsSection id="guides" title={t('settings.packs.guides.title')} lead={t('settings.packs.guides.note')}>
  {#if beginner.on || asked}
    <GuideChoice {refresh} />
  {:else}
    <p class="paused">{t('settings.packs.guides.paused')}</p>
    <div class="actions">
      <Button size="sm" onclick={() => (asked = true)}>{t('settings.packs.guides.show')}</Button>
      <Button size="sm" variant="ghost" href={resolve('/library/glossary')}>{t('settings.packs.guides.glossary')}</Button>
    </div>
  {/if}
</SettingsSection>

<style>
  .paused {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
</style>
