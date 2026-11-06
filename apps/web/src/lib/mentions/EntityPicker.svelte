<script lang="ts">
  // Choose one person or thing by name or alias. The server searches (`/api/entity-suggestions`);
  // with an empty field it lists the most recently updated, and nothing is chosen until the person does.
  import type { EntitySuggestion } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Combobox from '../components/Combobox.svelte';
  import { type MessageKey, t } from '../i18n/index.svelte.js';
  import { entityNames } from './names.svelte.js';

  interface Props {
    label: string;
    hint?: string | undefined;
    /** Ids not to offer (already chosen). */
    exclude?: readonly string[];
    onselect: (e: EntitySuggestion) => void;
    input?: HTMLInputElement | undefined;
  }
  let { label, hint, exclude = [], onselect, input = $bindable() }: Props = $props();

  let query = $state('');
  let items = $state.raw<EntitySuggestion[]>([]);

  $effect(() => {
    const q = query.trim();
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      call('GET /api/entity-suggestions', {
        query: { limit: 10, ...(q ? { q } : {}) },
        signal: ctrl.signal,
      }).then(
        (found) => {
          for (const e of found) entityNames.remember(e);
          items = found;
        },
        () => {},
      );
    }, 80);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  });

  const shown = $derived(items.filter((e) => !exclude.includes(e.id)));
</script>

<Combobox
  {label}
  {hint}
  items={shown}
  getKey={(e) => e.id}
  getLabel={(e) => e.name}
  score={() => 1}
  showAllWhenEmpty
  bind:query
  bind:input
  onselect={(e) => {
    query = '';
    onselect(e);
  }}
>
  {#snippet option(e)}
    <span class="name">{e.name}</span>
    <span class="meta">{[t(`mention.type.${e.type}` as MessageKey), ...e.aliases.slice(0, 3)].join(' · ')}</span>
  {/snippet}
</Combobox>

<style>
  .name {
    font-family: var(--font-serif);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
