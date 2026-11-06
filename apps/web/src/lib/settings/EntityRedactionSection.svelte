<script lang="ts">
  // How a new person or thing appears in exports until you choose otherwise (ADR-0024). It only
  // starts the entry form: nothing changes for people who already exist.
  import type { RedactionProfile } from '@seshatlas/core';
  import Select from '../components/Select.svelte';
  import { t } from '../i18n/index.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings, sectionSave } from './save.svelte.js';

  const saver = sectionSave();
  let profile = $state<RedactionProfile>(loadedSettings().default_entity_redaction);
  const options = $derived(
    (['none', 'pseudonymize', 'strip'] as const).map((p) => ({
      value: p,
      label: t(`settings.entityRedaction.${p}`),
    })),
  );
</script>

<SettingsSection
  id="people-exports"
  title={t('settings.entityRedaction.title')}
  lead={t('settings.entityRedaction.lead')}
  onsave={(form) => saver.save({ default_entity_redaction: profile }, { root: form })}
  busy={saver.busy}
  error={saver.error}
>
  <Select
    label={t('settings.entityRedaction.label')}
    hint={t(`settings.entityRedaction.${profile}Hint`)}
    error={saver.field('default_entity_redaction')}
    {options}
    bind:value={profile}
  />
</SettingsSection>
