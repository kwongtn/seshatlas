<script lang="ts">
  // Who wrote an interpretation, its status and when (P2/P10: model text is never shown as the
  // person's own), plus the revision it answers when the reading has changed since.
  import type { InterpretationView } from '@seshatlas/core';
  import Badge from '../components/Badge.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { appNames } from '../mcp/apps.svelte.js';
  import { plainName } from '../mcp/text.js';
  import { authorLabel } from './labels.js';

  interface Props {
    interpretation: InterpretationView;
    /** The reading's current revision and zone. */
    revision: number;
    tz: string;
    level?: 2 | 3;
  }
  let { interpretation: i, revision, tz, level = 3 }: Props = $props();

  // An interpretation an app proposed and the person accepted still says which app it came through.
  const clientId = $derived(i.author.type === 'llm' ? i.author.client_id : null);
  $effect(() => {
    if (clientId) void appNames.load().catch(() => {});
  });
  const via = $derived.by(() => {
    if (!clientId) return null;
    const name = appNames.get(clientId);
    if (name === undefined) return null;
    return t('llm.via', { app: name === null ? t('llm.appGone') : plainName(name) || '?' });
  });
</script>

<div class="who">
  <svelte:element this={`h${level}`} class="name">{authorLabel(i.author)}</svelte:element>
  {#if via}<span class="via"><bdi>{via}</bdi></span>{/if}
  <span class="badges">
    <Badge tone={i.status === 'accepted' ? 'success' : 'warning'}>{t('llm.status', { status: i.status })}</Badge>
    {#if i.reading_revision < revision}
      <Badge tone="warning" icon="history">{t('llm.staleRevision', { n: i.reading_revision })}</Badge>
    {/if}
  </span>
  <p class="meta">
    <time datetime={i.created_at}>{formatWhen(i.created_at, tz)}</time>
  </p>
</div>

<style>
  .who {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-3);
  }
  .name {
    margin: 0;
    font-size: var(--fs-md);
    font-family: var(--font-serif);
  }
  .via {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .badges {
    display: inline-flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  .meta {
    flex-basis: 100%;
    margin: 0;
  }
</style>
