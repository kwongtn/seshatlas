<script lang="ts">
  // One collapsible, skippable step of a single-page form (SPEC §8.1). Collapsed, it shows a one-line
  // summary of what was chosen, so the page reads as a record even before it is saved.
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  interface Props {
    number?: number;
    title: string;
    summary?: string | undefined;
    open?: boolean;
    /** The step is the one to fill next (a quiet marker, not a demand). */
    current?: boolean;
    id?: string;
    children: Snippet;
    actions?: Snippet;
  }
  const uid = $props.id();
  let {
    number,
    title,
    summary,
    open = $bindable(true),
    current = false,
    id = `step-${uid}`,
    children,
    actions,
  }: Props = $props();
</script>

<section class="step" class:open class:current aria-labelledby="{id}-h" {id}>
  <h2 id="{id}-h" class="head">
    <button type="button" aria-expanded={open} aria-controls="{id}-body" onclick={() => (open = !open)}>
      {#if number !== undefined}<span class="num" aria-hidden="true">{number}</span>{/if}
      <span class="titles">
        <span class="title">{title}</span>
        {#if !open && summary}<span class="summary">{summary}</span>{/if}
      </span>
      <span class="chev" aria-hidden="true"><Icon name="chevron-down" size={18} /></span>
    </button>
    {#if actions}<span class="actions">{@render actions()}</span>{/if}
  </h2>
  <div class="body" id="{id}-body" hidden={!open}>
    {@render children()}
  </div>
</section>

<style>
  .step {
    border-top: 1px solid var(--c-line);
  }
  .head {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    margin: 0;
    font: inherit;
  }
  .head > button {
    flex: 1;
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 56px;
    padding: var(--sp-2) 0;
    border: 0;
    background: none;
    color: var(--c-ink);
    text-align: start;
    cursor: pointer;
  }
  .num {
    flex: none;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 1px solid var(--c-line-strong);
    border-radius: 50%;
    font-size: var(--fs-sm);
    font-variant-numeric: tabular-nums;
    color: var(--c-ink-muted);
  }
  .current .num {
    border-color: var(--c-accent);
    background: var(--c-accent);
    color: var(--c-on-accent);
  }
  .titles {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .title {
    font-family: var(--font-serif);
    font-size: var(--fs-md);
  }
  .summary {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .chev {
    color: var(--c-ink-muted);
    transition: transform var(--dur-2) var(--ease-out);
  }
  .open .chev {
    transform: rotate(180deg);
  }
  .body {
    padding: 0 0 var(--sp-5);
  }
  @media (min-width: 40rem) {
    .body {
      padding-inline-start: calc(28px + var(--sp-3));
    }
  }
</style>
