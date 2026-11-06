<script lang="ts">
  // "In exports": real name, pseudonym or removed, each with a sentence saying what goes out.
  import type { RedactionProfile } from '@seshatlas/core';
  import { t } from '../i18n/index.svelte.js';
  import ChoiceList from './ChoiceList.svelte';
  import { EXPORT_CHOICES } from './exports-choice.js';

  interface Props {
    value: RedactionProfile;
    pseudonym: string;
    hint?: string | undefined;
    error?: string | undefined;
    disabled?: boolean;
  }
  let { value = $bindable(), pseudonym, hint, error, disabled = false }: Props = $props();

  const options = $derived(
    EXPORT_CHOICES.map((p) => ({
      value: p,
      label: t(`entities.exports.${p}`),
      description: t(`entities.exports.${p}Hint`, { pseudonym }),
    })),
  );
</script>

<ChoiceList label={t('entities.exports.title')} {options} bind:value {hint} {error} {disabled} />
