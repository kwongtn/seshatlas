<script lang="ts">
  // Settings > Help and learning (ADR-0078): the Beginner mode switch. It saves at once, like the header toggle, and the two
  // stay in step because both read `beginner.on`. While the mode is on, one real (i) shows what the buttons look like.
  import Switch from '../components/Switch.svelte';
  import { beginner } from '../help/beginner.svelte.js';
  import Hint from '../help/Hint.svelte';
  import { t } from '../i18n/index.svelte.js';
  import SettingsSection from './SettingsSection.svelte';

  let on = $state(beginner.on);
  $effect(() => {
    on = beginner.on; // the header toggle, or a failed save, moves the switch
  });
</script>

<SettingsSection id="help" title={t('settings.help.title')} lead={t('settings.help.lead')}>
  <Switch
    label={t('beginner.label')}
    bind:checked={on}
    onchange={async (next) => {
      if (!(await beginner.set(next))) on = beginner.on;
    }}
  />
  {#if beginner.on}
    <p class="try">
      {t('settings.help.try')}
      <span>{t('settings.help.tryBundle')}</span> <Hint term="app:bundle" />
      <span>{t('settings.help.tryRedaction')}</span> <Hint term="app:redaction" />
    </p>
  {/if}
</SettingsSection>

<style>
  .try {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
