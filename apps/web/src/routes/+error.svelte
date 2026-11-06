<script lang="ts">
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';
</script>

<svelte:head><title>{page.status} · Seshatlas</title></svelte:head>

<div class="page">
  <EmptyState icon="alert" title={page.status === 404 ? t('error.NOT_FOUND') : t('error.title')}>
    {#snippet actions()}
      <Button href={resolve('/')} icon="home">{t('nav.home')}</Button>
    {/snippet}
  </EmptyState>
</div>

<style>
  .page {
    padding: var(--sp-6) var(--gutter);
  }
</style>
