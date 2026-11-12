<script lang="ts">
  // A wide table scrolls inside its own labelled region, never the page. The region joins the tab
  // order only while it really overflows, so keyboard users can scroll it (WCAG 2.1.1) and are not
  // given a pointless stop otherwise. While it overflows, an edge shadow shows there is more to the
  // right and the optional `hint` is printed above it (touch screens show no scrollbar).
  import type { Snippet } from 'svelte';

  interface Props {
    label: string;
    /** Short visible caption, shown only while the region overflows ("Scroll sideways to see all 9 columns"). */
    hint?: string | undefined;
    /** False when the content has focusable parts of its own (a chart's marks), which scroll themselves into view. */
    tabStop?: boolean;
    children: Snippet;
  }
  const uid = $props.id();
  let { label, hint, tabStop = true, children }: Props = $props();

  let el: HTMLDivElement | undefined = $state();
  let scrolls = $state(false);
  let more = $state(false);

  $effect(() => {
    const node = el;
    if (!node || typeof ResizeObserver === 'undefined') return;
    const check = () => {
      scrolls = node.scrollWidth > node.clientWidth;
      more = scrolls && Math.abs(node.scrollLeft) + node.clientWidth < node.scrollWidth - 1;
    };
    // The region's own width changes with the window; its content's width with the rows shown. The hint line it prints changes the layout,
    // so the check runs in the next frame, not in the observer's own pass (WebKit reports "ResizeObserver loop completed" otherwise).
    let frame = 0;
    const ro = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(check);
    });
    ro.observe(node);
    if (node.firstElementChild) ro.observe(node.firstElementChild);
    node.addEventListener('scroll', check, { passive: true });
    check();
    return () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      node.removeEventListener('scroll', check);
    };
  });
</script>

{#if hint && scrolls}<p class="hint" id="sr-{uid}">{hint}</p>{/if}
<div class="frame" class:more>
  <!-- svelte-ignore a11y_no_noninteractive_tabindex (tabindex is set only while the region scrolls) -->
  <div
    bind:this={el}
    class="scroll"
    role="region"
    aria-label={label}
    aria-describedby={hint && scrolls ? `sr-${uid}` : undefined}
    tabindex={scrolls && tabStop ? 0 : undefined}
  >
    {@render children()}
  </div>
</div>

<style>
  .frame {
    position: relative;
    max-inline-size: 100%;
    min-width: 0;
  }
  .scroll {
    overflow-x: auto;
    max-inline-size: 100%;
  }
  /* An inner shadow on the right edge while there is more to see that way (not colour alone: the hint says it too). */
  .frame::after {
    content: '';
    position: absolute;
    inset-block: 0;
    inset-inline-end: 0;
    inline-size: 1.5rem;
    pointer-events: none;
    opacity: 0;
    background: linear-gradient(to left, color-mix(in srgb, var(--c-ink) 30%, transparent), transparent);
    transition: opacity var(--dur-2, 150ms);
  }
  .frame.more::after {
    opacity: 1;
  }
  .hint {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
</style>
