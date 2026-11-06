<script lang="ts">
  // Edit an entity. A trashed one is read only until restored (its writes answer 404).

  import { tick } from 'svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import EntityForm from '#lib/entities/EntityForm.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const id = $derived(page.params.id ?? '');
  const detail = resource((signal) => call('GET /api/entities/:id', { params: { id }, signal }));
  const entity = $derived(detail.data?.entity);

  // A link such as "Edit the birth data" (#birth): the form exists only once the entity has loaded, after the router looked.
  $effect(() => {
    const target = decodeURIComponent(page.url.hash.slice(1));
    if (entity && !entity.deleted_at && target)
      void tick().then(() => document.getElementById(target)?.scrollIntoView());
  });
</script>

<Page
  title={entity ? t('entities.form.editTitle', { name: entity.name }) : t('entities.form.editTitleShort')}
  width="narrow"
>
  {#if detail.error && !entity}
    <ErrorState error={detail.error} onretry={detail.retry} />
  {:else if !entity}
    <Skeleton height="24rem" radius="var(--r-lg)" />
  {:else if entity.deleted_at}
    <EmptyState icon="trash" title={t('entities.form.trashedTitle')} body={t('entities.form.trashedBody')}>
      {#snippet actions()}
        <Button href={resolve('/entities/[id]', { id })}>{t('entities.form.toPage')}</Button>
      {/snippet}
    </EmptyState>
  {:else}
    {#key entity.id}
      <EntityForm {entity} />
    {/key}
  {/if}
</Page>
