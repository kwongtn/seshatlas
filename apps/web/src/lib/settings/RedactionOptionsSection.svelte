<script lang="ts">
  // What redaction keeps (SPEC §10.5): options of "pseudonymise" (and "strip" where they apply).
  // The first three keep more and are off by default; hiding unlinked names (ADR-0031) is on by default.
  // Either way the safer choice needs no action.
  import Switch from '../components/Switch.svelte';
  import { t } from '../i18n/index.svelte.js';
  import Callout from '../mcp/Callout.svelte';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings, sectionSave } from './save.svelte.js';

  const initial = loadedSettings().redaction_options;
  const saver = sectionSave();
  let birth = $state(initial.keep_birth_data);
  let locations = $state(initial.keep_locations);
  let coarsen = $state(initial.coarsen_dates === 'month');
  // Absent means on (ADR-0031): the safe choice needs no action.
  let unlinked = $state(initial.redact_unlinked_names !== false);
</script>

<SettingsSection
  id="privacy"
  title={t('settings.privacy.title')}
  lead={t('settings.privacy.lead')}
  onsave={(form) =>
    saver.save(
      {
        redaction_options: {
          keep_birth_data: birth,
          keep_locations: locations,
          coarsen_dates: coarsen ? 'month' : null,
          redact_unlinked_names: unlinked,
        },
      },
      { root: form },
    )}
  busy={saver.busy}
  error={saver.error}
>
  <Switch label={t('settings.privacy.birth')} hint={t('settings.privacy.birthHint')} bind:checked={birth} />
  <Switch label={t('settings.privacy.locations')} hint={t('settings.privacy.locationsHint')} bind:checked={locations} />
  <Switch label={t('settings.privacy.coarsen')} hint={t('settings.privacy.coarsenHint')} bind:checked={coarsen} />
  <Switch label={t('settings.privacy.unlinked')} hint={t('settings.privacy.unlinkedHint')} bind:checked={unlinked} />
  <div aria-live="polite">
    {#if !unlinked}
      <Callout tone="warning"><p>{t('settings.privacy.unlinkedOff')}</p></Callout>
    {/if}
  </div>
</SettingsSection>
