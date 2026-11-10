<script lang="ts">
  // The lab's one polite live region (plan 7). It says what the `Announcer` hands it, once per message. Visually hidden: the
  // readout tables carry the same facts on screen.
  import type { Announcer } from './announcer.svelte.js';

  let { announcer }: { announcer: Announcer } = $props();
</script>

<div class="visually-hidden" role="status" aria-live="polite" aria-atomic="true">
  <!-- A new node per message, so the same sentence asked for twice is read twice. -->
  {#key announcer.seq}<span>{announcer.message}</span>{/key}
</div>
