<script lang="ts">
  // The pack author's own words about a spread or a deck, in a collapsed disclosure, in Beginner mode only (ADR-0084). It adds the part the
  // screen does not already show: a field the screen shows to everyone (a spread's instructions, a deck page's notes) is never moved behind the
  // mode, because a form hint is an instruction (WCAG 3.3.2). The text is the pack's, shown as written with the pack named (P2); it is read
  // from the pack view the screen already holds, so nothing is requested and nothing is added to a bundle, export or MCP response (P7).
  import { t } from '../i18n/index.svelte.js';
  import { beginner } from './beginner.svelte.js';

  interface Props {
    kind: 'spread' | 'deck';
    /** The pack's name, as the person sees it. */
    name: string;
    texts: readonly (string | null | undefined)[];
  }
  let { kind, name, texts }: Props = $props();

  const shown = $derived(texts.filter((x): x is string => !!x?.trim()));
  // The words of the disclosure live in the `help` catalog area, fetched only for a person whose mode is on and who has something to show.
  $effect(() => {
    if (beginner.on && shown.length) beginner.ensure().catch(() => {});
  });
</script>

{#if beginner.on && beginner.ready && shown.length}
  <details class="pack-note" data-pack-note={kind}>
    <summary>{t(kind === 'spread' ? 'help.pack.spread' : 'help.pack.deck')}</summary>
    <div class="body">
      <p class="from">{t('help.pack.from', { name })}</p>
      {#each shown as text, i (i)}<p class="text">{text}</p>{/each}
      <p class="written">{t('help.pack.written')}</p>
    </div>
  </details>
{/if}

<style>
  .pack-note {
    min-width: 0;
    font-size: var(--fs-sm);
  }
  summary {
    display: flex;
    align-items: center;
    min-block-size: var(--tap);
    color: var(--c-accent);
    cursor: pointer;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    max-width: var(--measure);
    padding-block: var(--sp-1) var(--sp-2);
    overflow-wrap: anywhere;
  }
  p {
    margin: 0;
  }
  .from {
    font-weight: var(--fw-medium);
  }
  .text {
    white-space: pre-line;
  }
  .written {
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
  }
</style>
