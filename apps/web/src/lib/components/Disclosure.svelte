<script lang="ts">
  // A closed disclosure for one part of an entry (the Sources of a Background or a Glossary term): a native <details> whose summary is
  // the label, with a '>' that turns down when open. The summary is the control (Enter and Space work natively, the focus ring is the
  // app's, the whole row is the hit area). A list inside names itself with the summary's `id`.
  import type { Snippet } from 'svelte';
  import Icon from './Icon.svelte';

  interface Props {
    /** The summary's id; the content refers to it with aria-labelledby. */
    id: string;
    /** The summary's text, already in the interface language. */
    label: string;
    children: Snippet;
  }
  let { id, label, children }: Props = $props();
</script>

<details>
  <summary {id}>
    <Icon name="chevron-right" size={16} />
    <span>{label}</span>
  </summary>
  {@render children()}
</details>

<style>
  summary {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    min-block-size: var(--tap);
    color: var(--c-accent);
    font-weight: var(--fw-medium);
    cursor: pointer;
    list-style: none;
  }
  summary::-webkit-details-marker {
    display: none;
  }
  summary > :global(.icon) {
    transition: transform var(--dur-1) var(--ease-out);
  }
  details[open] > summary > :global(.icon) {
    transform: rotate(90deg);
  }
  @media (prefers-reduced-motion: reduce) {
    summary > :global(.icon) {
      transition: none;
    }
  }
</style>
