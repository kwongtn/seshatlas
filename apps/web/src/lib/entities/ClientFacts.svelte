<script lang="ts">
  // The client details of a person, read only (M9, SPEC §13), on the person page. Professional off: one quiet line that
  // says where to turn it on, and nothing of the details. A contact the server cannot open reads as locked.
  import type { EntityView } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import Icon from '../components/Icon.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { clientHeld, clientLocked, professionalOn } from './entity.js';

  let { entity }: { entity: EntityView } = $props();
  const c = $derived(entity.client);
  const held = $derived(clientHeld(c));
</script>

{#if entity.is_client}
  {#if !professionalOn()}
    <p class="quiet meta">
      <Icon name="lock" size={16} />
      <span>{t('professional.client.offLead')} <a href="{resolve('/settings')}#professional">{t('professional.client.offLink')}</a></span>
    </p>
  {:else}
    <section aria-labelledby="h-client">
      <h2 id="h-client">{t('professional.client.title')}</h2>
      {#if held.length === 0}
        <p class="meta">{t('professional.client.empty')}</p>
      {:else}
        <dl class="facts">
          {#if held.includes('contact')}
            <div>
              <dt>{t('professional.client.contact')}</dt>
              <dd class="text">{clientLocked(c) ? t('professional.client.locked') : c?.contact}</dd>
            </div>
          {/if}
          {#if c?.preferred_language}
            <div><dt>{t('professional.client.language')}</dt><dd>{c.preferred_language}</dd></div>
          {/if}
          {#if c?.referral_source}
            <div><dt>{t('professional.client.referral')}</dt><dd class="text">{c.referral_source}</dd></div>
          {/if}
          {#if c?.purge_after_months != null}
            <div>
              <dt>{t('professional.client.retention')}</dt>
              <dd>{t('professional.client.retentionValue', { months: c.purge_after_months })}</dd>
            </div>
          {/if}
          {#if c?.intake_notes}
            <div class="wide"><dt>{t('professional.client.intake')}</dt><dd class="text">{c.intake_notes}</dd></div>
          {/if}
        </dl>
      {/if}
    </section>
  {/if}
{/if}

<style>
  h2 {
    font-size: var(--fs-lg);
    margin-bottom: var(--sp-3);
  }
  .quiet {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  .facts {
    display: grid;
    gap: var(--sp-3);
    margin: 0;
  }
  @media (min-width: 40rem) {
    .facts {
      grid-template-columns: 1fr 1fr;
    }
    .facts .wide {
      grid-column: 1 / -1;
    }
  }
  dt {
    margin-bottom: var(--sp-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  dd {
    margin: 0;
  }
  /* Written by the person, as typed: line breaks stay, long words wrap. */
  .text {
    max-width: var(--measure);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
