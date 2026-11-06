<script lang="ts">
  // The "asked for" filter: Myself and Someone unnamed are fixed choices; people and things are searched
  // on the server (GET /api/entity-suggestions, 20 at a time), so the list never stops at a first page.
  // One choice at a time, shown as a removable chip (no chip: any). A stored id gets its name from
  // entityNames, whether the person chose it just now or it came from the address.
  import type { EntitySuggestion } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Chip from '../components/Chip.svelte';
  import Combobox from '../components/Combobox.svelte';
  import { type MessageKey, t } from '../i18n/index.svelte.js';
  import { entityNames } from '../mentions/names.svelte.js';

  interface Props {
    /** `self`, `anonymous`, an entity id, or '' for any. */
    value: string;
    /** Search only while the filter is on screen. */
    active: boolean;
  }
  let { value = $bindable(), active }: Props = $props();

  interface Choice {
    value: string;
    label: string;
    /** Fixed choices have none; the server already matched the others. */
    meta?: string;
  }

  let query = $state('');
  // The answer for one query: an older answer is never offered, so Enter cannot take a stale match.
  let found = $state.raw<{ q: string; list: EntitySuggestion[] }>({ q: '', list: [] });
  let input = $state<HTMLInputElement | undefined>();
  let announce = $state('');

  $effect(() => {
    if (!active) return;
    const q = query.trim();
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      call('GET /api/entity-suggestions', {
        query: { limit: 20, ...(q ? { q } : {}) },
        signal: ctrl.signal,
      }).then(
        (list) => {
          for (const e of list) entityNames.remember(e);
          found = { q, list };
        },
        () => {},
      );
    }, 120);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  });

  const isEntity = (v: string) => v !== '' && v !== 'self' && v !== 'anonymous';
  $effect(() => {
    if (isEntity(value)) void entityNames.load([value]);
  });

  const items = $derived<Choice[]>([
    { value: 'self', label: t('browse.filter.querentSelf') },
    { value: 'anonymous', label: t('browse.filter.querentAnonymous') },
    ...(found.q === query.trim() ? found.list : []).map((e) => ({
      value: e.id,
      label: e.name,
      meta: [t(`mention.type.${e.type}` as MessageKey), ...e.aliases.slice(0, 3)].join(' · '),
    })),
  ]);
  const chosen = $derived(
    value === 'self'
      ? t('browse.filter.querentSelf')
      : value === 'anonymous'
        ? t('browse.filter.querentAnonymous')
        : (entityNames.get(value)?.name ?? t('browse.filter.querentEntity')),
  );

  function choose(c: Choice) {
    value = c.value;
    query = '';
    announce = t('stats.chip.querent', { name: c.label });
  }
</script>

<div class="stack tight">
  <Combobox
    label={t('browse.filter.querent')}
    hint={t('stats.filter.querentHint')}
    {items}
    getKey={(c) => c.value}
    getLabel={(c) => c.label}
    score={(q, c) => (c.meta !== undefined ? 1 : c.label.toLowerCase().includes(q.toLowerCase()) ? 2 : 0)}
    showAllWhenEmpty
    loading={found.q !== query.trim()}
    bind:query
    bind:input
    onselect={choose}
  >
    {#snippet option(c)}
      <span class:name={c.meta !== undefined}>{c.label}</span>
      {#if c.meta}<span class="meta">{c.meta}</span>{/if}
    {/snippet}
  </Combobox>
  {#if value}
    <ul class="chips" aria-label={t('stats.filter.querentChosen')}>
      <li>
        <Chip
          label={chosen}
          icon="users"
          onremove={() => {
            value = '';
            announce = '';
            input?.focus();
          }}
        />
      </li>
    </ul>
  {/if}
  <span class="visually-hidden" role="status">{announce}</span>
</div>

<style>
  .tight {
    --stack-gap: var(--sp-2);
  }
  .name {
    font-family: var(--font-serif);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
