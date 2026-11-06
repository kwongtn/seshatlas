<script lang="ts" generics="T">
  // Type-ahead (ARIA 1.2 combobox + listbox). With an empty query nothing is active, so Enter never
  // chooses on the person's behalf; typing makes the best match active, Enter takes it.
  import type { Snippet } from 'svelte';
  import { t } from '../i18n/index.svelte.js';
  import Field from './Field.svelte';

  interface Props {
    label: string;
    items: readonly T[];
    getKey: (item: T) => string;
    getLabel: (item: T) => string;
    /** Higher is better; 0 hides the item. Default: case-insensitive substring of the label. */
    score?: (query: string, item: T) => number;
    /** The input text (bindable). */
    query?: string;
    onselect: (item: T) => void;
    /** Free text is allowed: Enter with no active option submits the text itself. */
    onfreetext?: (text: string) => void;
    placeholder?: string;
    hint?: string | undefined;
    error?: string | undefined;
    optional?: boolean;
    hideLabel?: boolean;
    /** Show every item when the field is focused and empty (short lists, e.g. recent models). */
    showAllWhenEmpty?: boolean;
    maxResults?: number;
    /** The items are being fetched: no "no results" announcement yet. */
    loading?: boolean;
    option?: Snippet<[T]>;
    input?: HTMLInputElement | undefined;
  }

  const uid = $props.id();
  let {
    label,
    items,
    getKey,
    getLabel,
    score = (q, item) => (getLabel(item).toLowerCase().includes(q.toLowerCase()) ? 1 : 0),
    query = $bindable(''),
    onselect,
    onfreetext,
    placeholder,
    hint,
    error,
    optional,
    hideLabel,
    showAllWhenEmpty = false,
    maxResults = 50,
    loading = false,
    option,
    input = $bindable(),
  }: Props = $props();

  let expanded = $state(false);
  let active = $state(-1);
  const listId = `cb-${uid}-list`;

  const results = $derived.by(() => {
    const q = query.trim();
    if (!q) return showAllWhenEmpty ? items.slice(0, maxResults) : [];
    return items
      .map((item) => ({ item, s: score(q, item) }))
      .filter((r) => r.s > 0)
      .sort((a, b) => b.s - a.s)
      .slice(0, maxResults)
      .map((r) => r.item);
  });

  $effect(() => {
    // Typing makes the best match active; an empty query leaves nothing active.
    active = query.trim() && results.length ? 0 : -1;
  });

  function choose(item: T) {
    onselect(item);
    expanded = false;
    active = -1;
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      expanded = true;
      if (results.length) active = (active + 1) % results.length;
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      expanded = true;
      if (results.length) active = active <= 0 ? results.length - 1 : active - 1;
    } else if (e.key === 'Enter') {
      const item = active >= 0 ? results[active] : undefined;
      if (item !== undefined && expanded) {
        e.preventDefault();
        choose(item);
      } else if (onfreetext && query.trim()) {
        e.preventDefault();
        onfreetext(query.trim());
        expanded = false;
      }
    } else if (e.key === 'Escape') {
      if (expanded) {
        e.preventDefault();
        e.stopPropagation();
        expanded = false;
      } else if (query) {
        e.preventDefault();
        query = '';
      }
    }
  }
</script>

<div class="cb">
  <Field {label} {hint} {error} {optional} {hideLabel}>
    {#snippet children({ id, describedby, invalid })}
      <input
        bind:this={input}
        class="control"
        {id}
        type="text"
        role="combobox"
        autocomplete="off"
        autocapitalize="off"
        spellcheck="false"
        aria-autocomplete="list"
        aria-expanded={expanded && results.length > 0}
        aria-controls={listId}
        aria-activedescendant={expanded && active >= 0 ? `${listId}-${active}` : undefined}
        aria-describedby={describedby}
        aria-invalid={invalid || undefined}
        {placeholder}
        bind:value={query}
        oninput={() => (expanded = true)}
        onfocus={() => (expanded = showAllWhenEmpty || !!query)}
        onblur={() => (expanded = false)}
        {onkeydown}
      />
    {/snippet}
  </Field>
  <ul class="list" id={listId} role="listbox" aria-label={label} hidden={!expanded || results.length === 0}>
    {#each results as item, i (getKey(item))}
      <!-- Keyboard selection happens on the input (aria-activedescendant); the click is for pointers. -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <li
        id="{listId}-{i}"
        role="option"
        aria-selected={i === active}
        class:active={i === active}
        onpointerdown={(e) => e.preventDefault()}
        onclick={() => choose(item)}
      >
        {#if option}{@render option(item)}{:else}{getLabel(item)}{/if}
      </li>
    {/each}
  </ul>
  <span class="visually-hidden" aria-live="polite">
    {#if expanded && query.trim() && !loading}
      {results.length ? t('combobox.results', { count: results.length }) : t('combobox.noResults', { query })}
    {/if}
  </span>
</div>

<style>
  .cb {
    position: relative;
  }
  .list {
    position: absolute;
    z-index: var(--z-sticky);
    inset-inline: 0;
    top: calc(100% + 4px);
    max-height: min(22rem, 50dvh);
    overflow-y: auto;
    margin: 0;
    padding: var(--sp-1);
    list-style: none;
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    box-shadow: var(--shadow-3);
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    padding: var(--sp-1) var(--sp-3);
    border-radius: var(--r-sm);
    cursor: pointer;
  }
  li:hover {
    background: var(--c-paper-sunken);
  }
  li.active {
    background: var(--c-accent-soft);
    outline: 1px solid var(--c-accent);
  }
</style>
