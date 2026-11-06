<script lang="ts">
  // The redaction profile that applies to everything an app receives, with a plain sentence for each
  // choice and a warning that appears the moment "no redaction" is chosen.
  import type { RedactionProfile } from '@seshatlas/core';
  import ChoiceList from '../entities/ChoiceList.svelte';
  import { t } from '../i18n/index.svelte.js';
  import Callout from './Callout.svelte';

  interface Props {
    value: RedactionProfile;
    disabled?: boolean;
  }
  let { value = $bindable(), disabled = false }: Props = $props();

  const options = $derived(
    (['pseudonymize', 'strip', 'none'] as const).map((p) => ({
      value: p,
      label: t('mcp.profile.label', { profile: p }),
      description: t('mcp.profile.desc', { profile: p }),
    })),
  );
</script>

<div class="stack">
  <ChoiceList label={t('mcp.profile.legend')} {options} bind:value hint={t('mcp.profile.floor')} {disabled} />
  <div aria-live="polite">
    {#if value === 'none'}
      <Callout tone="warning">
        <p>{t('mcp.profile.noneWarning')}</p>
      </Callout>
    {/if}
  </div>
</div>
