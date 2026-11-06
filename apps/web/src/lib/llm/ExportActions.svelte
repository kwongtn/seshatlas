<script lang="ts">
  // The LLM loop for one reading, as links: export a bundle, paste a reply, write your own, compare.
  import { resolve } from '$app/paths';
  import Button from '../components/Button.svelte';
  import { t } from '../i18n/index.svelte.js';

  let { readingId }: { readingId: string } = $props();
  const id = $derived(readingId);
</script>

<nav class="cluster" aria-label={t('llm.actions.label')}>
  <Button size="sm" icon="copy" href={resolve('/readings/[id]/export', { id })}>{t('llm.actions.export')}</Button>
  <Button size="sm" icon="chat" href={resolve('/readings/[id]/paste', { id })}>{t('llm.actions.paste')}</Button>
  <Button size="sm" icon="edit" href={resolve('/readings/[id]/write', { id })}>{t('llm.actions.write')}</Button>
  <Button size="sm" icon="grid" href={resolve('/readings/[id]/compare', { id })}>{t('llm.actions.compare')}</Button>
</nav>
