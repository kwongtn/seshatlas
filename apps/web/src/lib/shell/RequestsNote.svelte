<script lang="ts">
  // "1 app is asking for more access": a quiet note on the screens where it matters (Home, Connected apps,
  // Permissions). It never opens anything or takes focus; the badge in the navigation says the same everywhere.
  import { resolve } from '$app/paths';
  import { session } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Icon from '../components/Icon.svelte';
  import { t } from '../i18n/index.svelte.js';
</script>

{#if session.requestCount > 0}
  <aside class="note" aria-label={t('requests.banner.label')}>
    <span class="mark" aria-hidden="true"><Icon name="shield" size={20} /></span>
    <div class="text">
      <p class="title">{t('requests.banner.title', { count: session.requestCount })}</p>
      <p class="hint">{t('requests.banner.body')}</p>
    </div>
    <Button size="sm" href="{resolve('/pending')}?tab=requests" aria-label={t('requests.banner.actionLabel')}>
      {t('requests.banner.action')}
    </Button>
  </aside>
{/if}

<style>
  .note {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 4px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    color: var(--c-ink);
  }
  .mark {
    color: var(--c-warning);
  }
  .text {
    flex: 1 1 16rem;
    min-width: 0;
  }
  p {
    margin: 0;
  }
  .title {
    font-weight: var(--fw-semibold);
  }
  .hint {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
