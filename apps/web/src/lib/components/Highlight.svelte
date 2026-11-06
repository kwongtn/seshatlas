<script lang="ts">
  // Wraps match ranges (UTF-16 offsets from the server, end exclusive) in <mark>. Plain text only:
  // the text is never parsed as HTML.
  interface Props {
    text: string;
    ranges: readonly (readonly [number, number])[];
  }
  let { text, ranges }: Props = $props();

  const parts = $derived.by(() => {
    const out: { text: string; mark: boolean }[] = [];
    let at = 0;
    for (const [from, to] of [...ranges].sort((a, b) => a[0] - b[0])) {
      const start = Math.max(at, Math.min(from, text.length));
      const end = Math.max(start, Math.min(to, text.length));
      if (start > at) out.push({ text: text.slice(at, start), mark: false });
      if (end > start) out.push({ text: text.slice(start, end), mark: true });
      at = end;
    }
    if (at < text.length) out.push({ text: text.slice(at), mark: false });
    return out;
  });
</script>

{#each parts as p, i (i)}{#if p.mark}<mark>{p.text}</mark>{:else}{p.text}{/if}{/each}

<style>
  mark {
    background: var(--c-warning-soft);
    color: var(--c-ink);
    border-radius: 2px;
    padding: 0 1px;
  }
</style>
