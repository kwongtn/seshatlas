<script lang="ts">
  // Subject access on a client's page (M9 W3, docs/handoffs/m9-contracts.md section 7): a person asks what you hold about them, or asks you
  // to delete it. DOWNLOAD is a plain same-origin link, like the entity export beside it (the server answers a zip and records it in the
  // audit). DELETE is not a new flow: it says what the two existing steps are and hands each button to the page, which already owns the
  // trash call and the purge dialog (`EntityPurgeDialog`). Nothing in this card deletes anything by itself.
  import { apiUrl } from '../../api/client.svelte.js';
  import Button from '../../components/Button.svelte';
  import Icon from '../../components/Icon.svelte';
  import { loadArea, t } from '../../i18n/index.svelte.js';

  interface Props {
    /** The client's entity id. */
    id: string;
    name: string;
    /** In the trash: step 2 (Delete forever) is the one to take. */
    trashed: boolean;
    /** Step 1: the page's own "Move to trash". */
    ontrash: () => void;
    /** Step 2: the page opens its purge dialog. */
    onpurge: () => void;
  }
  let { id, name, trashed, ontrash, onpurge }: Props = $props();

  void loadArea('professionalReport').catch(() => {});
  const uid = $props.id();
</script>

<section class="subject" aria-labelledby="{uid}-h">
  <h2 id="{uid}-h">{t('professionalReport.subject.title')}</h2>
  <p>{t('professionalReport.subject.lead', { name })}</p>

  <div class="part">
    <h3>{t('professionalReport.subject.download.title')}</h3>
    <p class="meta">{t('professionalReport.subject.download.body', { name })}</p>
    <a class="download" href={apiUrl('GET /api/entities/:id/subject-export', { params: { id } })} download>
      <Icon name="download" size={18} />
      <span>{t('professionalReport.subject.download.link', { name })}</span>
    </a>
  </div>

  <div class="part">
    <h3>{t('professionalReport.subject.delete.title')}</h3>
    <p>{t('professionalReport.subject.delete.lead')}</p>
    <ol class="steps">
      <li>{t('professionalReport.subject.delete.step1', { name })}</li>
      <li>{t('professionalReport.subject.delete.step2', { name })}</li>
    </ol>
    {#if trashed}
      <p role="status">{t('professionalReport.subject.delete.inTrash', { name })}</p>
      <div>
        <Button variant="danger" icon="trash" onclick={onpurge}>{t('professionalReport.subject.delete.purge')}</Button>
      </div>
    {:else}
      <div>
        <Button icon="trash" onclick={ontrash}>{t('professionalReport.subject.delete.trash')}</Button>
      </div>
    {/if}
    <p class="meta">{t('professionalReport.subject.delete.kept')}</p>
  </div>
</section>

<style>
  .subject {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  h3 {
    font-size: var(--fs-md);
  }
  .part {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .steps {
    margin: 0;
    padding-inline-start: var(--sp-5);
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .download {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    font-weight: var(--fw-medium);
  }
</style>
