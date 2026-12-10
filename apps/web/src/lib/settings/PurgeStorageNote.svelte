<script lang="ts">
  // What a delete does and does not erase on PostgreSQL (M11.5, decision 2): one note for the four purge dialogs (reading, entity,
  // case, account), shown inside the form before the person confirms. On SQLite nothing is drawn and the dialogs read as they always did.
  import { storageEngine } from '../api/client.svelte.js';
  import { t } from '../i18n/index.svelte.js';

  /** True where the delete also removes search-index entries (readings, people and accounts); a case has none. */
  let { index = false }: { index?: boolean } = $props();
  const uid = $props.id();
</script>

{#if storageEngine() === 'postgres'}
  <section class="note" aria-labelledby="pg-note-{uid}">
    <h3 id="pg-note-{uid}">{t('settings.purge.pg.title')}</h3>
    <p>{t('settings.purge.pg.erased', { index: index ? 'yes' : 'no' })}</p>
    <p>{t('settings.purge.pg.keptLead')}</p>
    <ul>
      <li>{t('settings.purge.pg.kept.wal')}</li>
      <li>{t('settings.purge.pg.kept.copies')}</li>
      <li>{t('settings.purge.pg.kept.logs')}</li>
      <li>{t('settings.purge.pg.kept.medium')}</li>
      <li>{t('settings.purge.pg.kept.stats')}</li>
    </ul>
  </section>
{/if}

<style>
  .note {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
  h3 {
    margin: 0;
    font-size: var(--fs-md);
  }
  p {
    margin: 0;
  }
  ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
  }
</style>
