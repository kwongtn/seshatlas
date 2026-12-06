<script lang="ts">
  // Page frame: document title, one h1, optional lead and actions, and a readable width.
  import type { Snippet } from 'svelte';
  import Hint from '../help/Hint.svelte';

  interface Props {
    title: string;
    /** The document (tab) title when it is not the heading: a learn page names the loaded person there, unless the name is hidden. */
    docTitle?: string | undefined;
    /** Shown above the title (a date, a breadcrumb). */
    eyebrow?: string | undefined;
    lead?: string | undefined;
    /** A Beginner mode term for an (i) at the end of the lead (ADR-0080), or beside the title when there is no lead (ADR-0084). */
    help?: string | undefined;
    width?: 'narrow' | 'normal' | 'wide' | 'wider';
    /** Visually hide the h1 (it stays the page's heading for screen readers). */
    hideTitle?: boolean;
    actions?: Snippet;
    children: Snippet;
  }
  let {
    title,
    docTitle,
    eyebrow,
    lead,
    help,
    width = 'normal',
    hideTitle = false,
    actions,
    children,
  }: Props = $props();
</script>

<svelte:head><title>{docTitle ?? title} · Seshatlas</title></svelte:head>

<div class="page {width}">
  <header class="head" class:visually-hidden={hideTitle}>
    <div class="titles">
      {#if eyebrow}<p class="eyebrow">{eyebrow}</p>{/if}
      {#if help && !lead}
        <div class="h1row"><h1>{title}</h1><Hint term={help} /></div>
      {:else}
        <h1>{title}</h1>
      {/if}
      {#if lead}<p class="lead">{lead}{#if help} <Hint term={help} />{/if}</p>{/if}
    </div>
    {#if actions}<div class="actions">{@render actions()}</div>{/if}
  </header>
  {@render children()}
</div>

<style>
  .page {
    width: 100%;
    margin: 0 auto;
    padding: var(--sp-5) var(--gutter) 0;
  }
  .narrow {
    max-width: 48rem;
  }
  .normal,
  .wide {
    max-width: 78rem;
  }
  /* Settings: a quarter more than 78rem, for its index and a section side by side. */
  .wider {
    max-width: 83rem;
  }
  @media (min-width: 64rem) {
    .page {
      padding: var(--sp-6) var(--sp-6) 0;
    }
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--sp-3) var(--sp-4);
    margin-bottom: var(--sp-5);
  }
  .titles {
    min-width: 0;
    flex: 1 1 20rem;
  }
  .eyebrow {
    margin-bottom: var(--sp-1);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
    letter-spacing: 0.02em;
  }
  h1 {
    font-size: var(--fs-xl);
  }
  @media (min-width: 40rem) {
    h1 {
      font-size: var(--fs-2xl);
    }
  }
  .h1row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    column-gap: var(--sp-1);
  }
  .lead {
    margin-top: var(--sp-2);
    max-width: var(--measure);
    color: var(--c-ink-muted);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
</style>
