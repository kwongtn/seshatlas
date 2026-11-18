<script lang="ts">
  import { errorCode, errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import Button from './Button.svelte';
  import EmptyState from './EmptyState.svelte';
  import Icon from './Icon.svelte';

  interface Props {
    error: unknown;
    onretry?: (() => void) | undefined;
    title?: string | undefined;
    compact?: boolean;
  }
  let { error, onretry, title, compact = false }: Props = $props();
  const code = $derived(errorCode(error));
</script>

<!-- A page only an administrator may use, opened by a member: said calmly, not as a failure (MU.3). -->
{#if code === 'ADMIN_ONLY'}
  <EmptyState {compact} icon="lock" title={t('settings.adminOnly.title')} body={t('settings.adminOnly.body')} />
{:else}
<div class="err" class:compact role="alert">
  <span class="mark" aria-hidden="true"><Icon name="alert" size={22} /></span>
  <div class="text">
    <p class="title">{title ?? t('error.title')}</p>
    <p class="body">{errorMessage(error)}</p>
    {#if code}<p class="code">{t('error.code', { code })}</p>{/if}
  </div>
  {#if onretry}<Button size="sm" icon="loop" onclick={onretry}>{t('common.retry')}</Button>{/if}
</div>
{/if}

<style>
  .err {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid color-mix(in srgb, var(--c-danger) 35%, transparent);
    border-radius: var(--r-md);
    background: var(--c-danger-soft);
    color: var(--c-ink);
  }
  .mark {
    color: var(--c-danger);
    padding-top: 2px;
  }
  .text {
    flex: 1;
    min-width: 12rem;
  }
  .title {
    font-weight: var(--fw-semibold);
  }
  .body {
    color: var(--c-ink);
  }
  .code {
    margin-top: var(--sp-1);
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
</style>
