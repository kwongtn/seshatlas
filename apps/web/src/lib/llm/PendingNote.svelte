<script lang="ts">
  // "N pending" on a reading: interpretations apps proposed for it that wait in the queue. Asks only
  // when the queue is not empty, and links to the queue limited to this reading.

  import { resolve } from '$app/paths';
  import { session } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { pendingForReading } from '../mcp/pending.js';

  let { readingId }: { readingId: string } = $props();

  const waiting = resource(async (signal) =>
    session.pendingCount > 0 ? (await pendingForReading(readingId, signal)).length : 0,
  );
  const n = $derived(waiting.data ?? 0);
</script>

{#if n > 0}
  <a
    class="note"
    href="{resolve('/pending')}?reading={encodeURIComponent(readingId)}"
    title={t('llm.pending.indicatorLabel', { count: n })}
  >
    <Badge tone="warning" icon="inbox">{t('llm.pending.indicator', { count: n })}</Badge>
  </a>
{/if}

<style>
  .note {
    text-decoration: none;
  }
</style>
