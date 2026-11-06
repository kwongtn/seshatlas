<script lang="ts">
  // The moon's lit fraction as a small drawing. Decorative: the phase is always stated in words.
  import { moonLitPath } from './sky.js';

  interface Props {
    phaseAngle: number;
    illumination: number;
    size?: number;
  }
  let { phaseAngle, illumination, size = 56 }: Props = $props();
  const r = 20;
</script>

<svg class="moon" width={size} height={size} viewBox="-24 -24 48 48" aria-hidden="true" focusable="false">
  <circle class="disc" {r} />
  <path class="lit" d={moonLitPath(phaseAngle, illumination, r)} />
  <circle class="rim" {r} />
</svg>

<style>
  .moon {
    flex: none;
  }
  .disc {
    fill: var(--c-line-strong);
    fill-opacity: 0.4;
  }
  /* The lit side is the brightest thing on the page in both themes. */
  .lit {
    fill: light-dark(var(--c-paper-raised), var(--c-ink));
  }
  .rim {
    fill: none;
    stroke: var(--c-line-strong);
    stroke-width: 1;
  }
</style>
