<script lang="ts">
  // The learners' section (M8.5 L8a, ADR-0099): the shell on top of every page, and the page below. A person loaded from the shell is kept
  // in browser memory by `learnPerson`; when it changes, the page is built again (the labs read their inputs once, at open), and when this
  // layout goes away, because the section was left, the person is forgotten.
  import type { Snippet } from 'svelte';
  import { onDestroy } from 'svelte';
  import LearnShell from '#lib/learn/shell/LearnShell.svelte';
  import { learnPerson } from '#lib/learn/shell/person.svelte.js';

  let { children }: { children: Snippet } = $props();

  // A page restored from the back/forward cache must not show a person the person had left behind.
  const forget = () => learnPerson.clear();
  onDestroy(forget);
</script>

<svelte:window onpagehide={forget} />

<LearnShell />
{#key learnPerson.generation}
  {@render children()}
{/key}
