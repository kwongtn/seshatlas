<script lang="ts">
  import { t } from '../i18n/index.svelte.js';
  import { saveModifier } from '../keys.js';
  import Dialog from './Dialog.svelte';

  interface Props {
    open: boolean;
  }
  let { open = $bindable(false) }: Props = $props();

  const rows = $derived([
    { keys: ['/'], label: t('shortcuts.search') },
    { keys: ['n'], label: t('shortcuts.newReading') },
    { keys: ['Enter'], label: t('shortcuts.assign') },
    { keys: ['r'], label: t('shortcuts.flip') },
    { keys: ['←', '→'], label: t('shortcuts.rotate') },
    { keys: ['Shift', '←'], label: t('shortcuts.rotateFine') },
    { keys: [saveModifier(), 'Enter'], label: t('shortcuts.save') },
    { keys: ['Esc'], label: t('shortcuts.escape') },
    { keys: ['?'], label: t('shortcuts.help') },
  ]);
</script>

<Dialog bind:open title={t('shortcuts.title')} description={t('shortcuts.intro')} size="sm">
  <dl>
    {#each rows as row (row.label)}
      <div class="row">
        <dt>{#each row.keys as k, i (k)}{#if i}<span class="plus">+</span>{/if}<kbd>{k}</kbd>{/each}</dt>
        <dd>{row.label}</dd>
      </div>
    {/each}
  </dl>
</Dialog>

<style>
  dl {
    margin: 0;
    display: flex;
    flex-direction: column;
  }
  .row {
    display: grid;
    grid-template-columns: 7.5rem 1fr;
    gap: var(--sp-3);
    align-items: baseline;
    padding: var(--sp-2) 0;
    border-bottom: 1px solid var(--c-line);
  }
  .row:last-child {
    border-bottom: 0;
  }
  dt {
    display: flex;
    gap: var(--sp-1);
    align-items: center;
  }
  dd {
    margin: 0;
    font-size: var(--fs-sm);
  }
  .plus {
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
  }
</style>
