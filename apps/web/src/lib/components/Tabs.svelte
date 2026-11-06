<script lang="ts" generics="K extends string">
  // ARIA tabs: arrow keys move between tabs (roving tabindex), Home/End jump, panels follow selection.
  import type { Snippet } from 'svelte';

  interface Tab {
    id: K;
    label: string;
    count?: number;
  }
  interface Props {
    label: string;
    tabs: readonly Tab[];
    selected: K;
    onchange?: (id: K) => void;
    panel: Snippet<[K]>;
  }

  const uid = $props.id();
  let { label, tabs, selected = $bindable(), onchange, panel }: Props = $props();
  const buttons: HTMLButtonElement[] = $state([]);

  function select(id: K, focus = false) {
    selected = id;
    onchange?.(id);
    if (focus) buttons[tabs.findIndex((t) => t.id === id)]?.focus();
  }

  function onkeydown(e: KeyboardEvent, index: number) {
    const last = tabs.length - 1;
    const to =
      e.key === 'ArrowRight'
        ? index === last
          ? 0
          : index + 1
        : e.key === 'ArrowLeft'
          ? index === 0
            ? last
            : index - 1
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? last
              : -1;
    if (to < 0) return;
    e.preventDefault();
    select((tabs[to] as Tab).id, true);
  }
</script>

<div class="tabs">
  <div class="list" role="tablist" aria-label={label}>
    {#each tabs as tab, i (tab.id)}
      <button
        bind:this={buttons[i]}
        type="button"
        role="tab"
        id="tab-{uid}-{tab.id}"
        aria-controls="panel-{uid}-{tab.id}"
        aria-selected={tab.id === selected}
        tabindex={tab.id === selected ? 0 : -1}
        onclick={() => select(tab.id)}
        onkeydown={(e) => onkeydown(e, i)}
      >
        {tab.label}
        {#if tab.count !== undefined}<span class="count">{tab.count}</span>{/if}
      </button>
    {/each}
  </div>
  <div
    class="panel"
    role="tabpanel"
    id="panel-{uid}-{selected}"
    aria-labelledby="tab-{uid}-{selected}"
    tabindex="0"
  >
    {@render panel(selected)}
  </div>
</div>

<style>
  /* Tabs that do not fit one line wrap onto the next: a strip that scrolls without a cue hides tabs on a phone. */
  .list {
    display: flex;
    flex-wrap: wrap;
    gap: 0 var(--sp-1);
    border-bottom: 1px solid var(--c-line);
  }
  button {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    border: 0;
    background: none;
    color: var(--c-ink-muted);
    font-weight: var(--fw-medium);
    white-space: nowrap;
    cursor: pointer;
  }
  button:hover {
    color: var(--c-ink);
  }
  button[aria-selected='true'] {
    color: var(--c-ink);
  }
  button[aria-selected='true']::after {
    content: '';
    position: absolute;
    inset-inline: var(--sp-2);
    bottom: -1px;
    height: 2px;
    border-radius: 2px;
    background: var(--c-accent);
  }
  .count {
    min-width: 1.5em;
    padding: 0 0.4em;
    border-radius: var(--r-pill);
    background: var(--c-paper-sunken);
    font-size: var(--fs-xs);
    text-align: center;
  }
  .panel {
    padding-top: var(--sp-4);
  }
  .panel:focus-visible {
    outline-offset: 4px;
  }
</style>
