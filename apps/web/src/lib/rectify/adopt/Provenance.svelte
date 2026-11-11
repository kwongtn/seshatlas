<script lang="ts">
  // The reliability grade of a person's birth data (SPEC A.10), read only, with the line that says where a time written by Adopt came
  // from. `row` fits a <dl> (the person page); `note` fits a form (the birth form keeps the grade and the source on a save).
  import type { BirthReliability } from '@seshatlas/core';
  import Badge from '../../components/Badge.svelte';
  import { loadArea, type MessageKey, t } from '../../i18n/index.svelte.js';

  interface Props {
    reliability: BirthReliability | '' | undefined;
    source?: string | undefined;
    layout?: 'row' | 'note';
  }
  let { reliability, source, layout = 'row' }: Props = $props();

  // The area is not part of the person page's own; it arrives only when a grade is shown.
  $effect(() => {
    if (reliability) void loadArea('rectifyAdopt');
  });
  const rectified = $derived(!!source?.startsWith('rectified (MRE'));
</script>

{#snippet body(grade: BirthReliability)}
  <Badge tone={grade === 'C' ? 'warning' : 'neutral'}>{grade}</Badge>
  <span>{t(`rectify.adopt.grade.${grade}` as MessageKey)}</span>
  {#if rectified}<span class="meta">{t('rectify.adopt.grade.rectified')}</span>{/if}
{/snippet}

{#if reliability}
  {#if layout === 'row'}
    <div class="grade">
      <dt>{t('rectify.adopt.grade.title')}</dt>
      <dd>{@render body(reliability)}</dd>
    </div>
  {:else}
    <p class="grade-note">
      <strong>{t('rectify.adopt.grade.title')}</strong>
      {@render body(reliability)}
      <span class="meta">{t('rectify.adopt.grade.kept')}</span>
    </p>
  {/if}
{/if}

<style>
  .grade-note {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2);
    font-size: var(--fs-sm);
  }
  dt {
    margin-bottom: var(--sp-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  dd {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2);
  }
</style>
