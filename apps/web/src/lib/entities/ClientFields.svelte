<script lang="ts">
  // The client fields of the person form (M9, SPEC §13): contact, preferred language, intake notes, referral source and
  // the retention policy. The parent decides whether to show them (a client, Professional on) and sends only what changed.
  // A contact the server cannot open is shown as locked and never edited, so it is never sent back.
  import Field from '../components/Field.svelte';
  import Icon from '../components/Icon.svelte';
  import TextArea from '../components/TextArea.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { type ClientDraft, clientLocked, type StoredClient } from './entity.js';

  interface Props {
    value: ClientDraft;
    /** What is stored now (null for a new client). */
    stored: StoredClient;
    /** Messages by pointer (`client/contact`). */
    errors: Map<string, string>;
  }
  let { value = $bindable(), stored, errors }: Props = $props();

  const err = (key: string) => errors.get(`client/${key}`);
</script>

{#if clientLocked(stored)}
  <Field as="legend" label={t('professional.client.contact')} hint={t('professional.client.contactLockedHelp')}>
    {#snippet children()}
      <p class="locked"><Icon name="lock" size={16} /> <span>{t('professional.client.contactLocked')}</span></p>
    {/snippet}
  </Field>
{:else}
  <TextArea
    label={t('professional.client.contact')}
    optional
    rows={2}
    maxlength={500}
    autocomplete="off"
    hint={t('professional.client.contactHint')}
    bind:value={value.contact}
    error={err('contact')}
  />
{/if}
<TextInput
  label={t('professional.client.language')}
  optional
  maxlength={35}
  autocomplete="off"
  autocapitalize="none"
  spellcheck={false}
  hint={t('professional.client.languageHint')}
  bind:value={value.preferred_language}
  error={err('preferred_language')}
/>
<TextArea
  label={t('professional.client.intake')}
  optional
  rows={5}
  maxlength={5000}
  hint={t('professional.client.intakeHint')}
  bind:value={value.intake_notes}
  error={err('intake_notes')}
/>
<TextInput
  label={t('professional.client.referral')}
  optional
  maxlength={200}
  autocomplete="off"
  hint={t('professional.client.referralHint')}
  bind:value={value.referral_source}
  error={err('referral_source')}
/>
<TextInput
  type="number"
  min={1}
  max={240}
  step={1}
  inputmode="numeric"
  label={t('professional.client.retention')}
  optional
  hint={t('professional.client.retentionHint')}
  bind:value={value.purge_after_months}
  error={err('purge_after_months')}
/>

<style>
  .locked {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-weight: var(--fw-medium);
  }
</style>
