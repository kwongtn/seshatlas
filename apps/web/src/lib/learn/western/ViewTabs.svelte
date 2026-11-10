<script lang="ts" generics="K extends string">
  // The tab strip of the Western lab on a phone (plan 7: "the readout becomes the second tab"; M8.5 L8b). ARIA tabs with a roving tabindex:
  // Left and Right (and Home and End) move between the tabs and select, the chosen tab is the only tab stop. Only the strip is here: both
  // panels stay in the page (the figure's skip link, its description and the tables live in them), and the lab hides the one not chosen.
  interface Tab {
    id: K;
    label: string;
  }
  interface Props {
    label: string;
    tabs: readonly Tab[];
    selected: K;
    /** The id of a tab's button and of its panel (the lab owns the panels and points them back with `aria-labelledby`). */
    tabId: (id: K) => string;
    panelId: (id: K) => string;
    onselect: (id: K) => void;
  }
  let { label, tabs, selected, tabId, panelId, onselect }: Props = $props();
  const buttons: HTMLButtonElement[] = $state([]);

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
    onselect((tabs[to] as Tab).id);
    buttons[to]?.focus();
  }
</script>

<div class="list" role="tablist" aria-label={label}>
  {#each tabs as tab, i (tab.id)}
    <button
      bind:this={buttons[i]}
      type="button"
      role="tab"
      id={tabId(tab.id)}
      aria-controls={panelId(tab.id)}
      aria-selected={tab.id === selected}
      tabindex={tab.id === selected ? 0 : -1}
      onclick={() => onselect(tab.id)}
      onkeydown={(e) => onkeydown(e, i)}
    >
      {tab.label}
    </button>
  {/each}
</div>

<style>
  .list {
    display: flex;
    gap: 0 var(--sp-1);
    border-bottom: 1px solid var(--c-line-strong);
  }
  button {
    position: relative;
    flex: 1 1 0;
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    border: 0;
    background: none;
    color: var(--c-ink-muted);
    font-weight: var(--fw-medium);
    cursor: pointer;
  }
  button[aria-selected='true'] {
    color: var(--c-ink);
  }
  /* The chosen tab has a bar under it AND a heavier weight: not colour alone, and a bar that forced colours keeps (a border). */
  button[aria-selected='true'] {
    border-bottom: 3px solid var(--c-accent);
    margin-bottom: -1px;
    font-weight: var(--fw-semibold);
  }
</style>
