<script lang="ts">
  // The moon phase ring (MM.D, screen only): the eight phases around a ring, new moon at the top and the waxing half on the right as
  // the disc beside it is lit, the phase the moon is in drawn heavier, a marker at the phase angle and the lit percentage in the middle.
  // Plain SVG from the payload (`moonRing`), no scene: the context snapshots are not chart providers, so there is no Save, no export and
  // no print view. The picture is one labelled image; the table twin is the list under it (the eight phases with the current one named)
  // and the dates in the block's own list. Ink, muted and line tokens only: the current phase differs by stroke weight, not by hue.
  // Nothing says what a phase means (P2).
  import type { MoonPayload } from '@seshatlas/core';
  import { type MessageKey, t } from '../i18n/index.svelte.js';
  import MoonGlyph from './MoonGlyph.svelte';
  import { moonRing } from './moon-ring.js';
  import { litPercent } from './sky.js';

  let { moon }: { moon: MoonPayload } = $props();
  const ring = $derived(moonRing(moon));
  const name = (phase: string) => t(`sky.phase.${phase}` as MessageKey);
  const SIZE = 22;
</script>

{#if ring}
  <div class="moon-ring">
    <svg
      class="fig"
      viewBox="-100 -100 200 200"
      role="img"
      aria-label={t('sky.ring.label', { phase: name(moon.phase), percent: litPercent(moon), angle: Math.round(moon.phase_angle) })}
    >
      {#each ring.octants as o (o.phase)}
        <path class="arc" class:now={o.current} d={o.arc} />
        <g transform="translate({o.at.x - SIZE / 2} {o.at.y - SIZE / 2})">
          <MoonGlyph phaseAngle={o.angle} illumination={o.illumination} size={SIZE} />
        </g>
      {/each}
      <circle class="marker" cx={ring.marker.x} cy={ring.marker.y} r="6.5" />
      <text class="pct" x="0" y="0" dy="0.35em">{t('sky.litShort', { percent: litPercent(moon) })}</text>
    </svg>
    <ol class="visually-hidden" aria-label={t('sky.ring.list')}>
      {#each ring.octants as o (o.phase)}
        <li>{o.current ? `${name(o.phase)} · ${t('sky.ring.current')}` : name(o.phase)}</li>
      {/each}
    </ol>
  </div>
{/if}

<style>
  .moon-ring {
    display: flex;
  }
  .fig {
    display: block;
    width: min(100%, 14rem);
    height: auto;
  }
  .arc {
    fill: none;
    stroke: var(--c-line-strong);
    stroke-width: 4;
  }
  /* The phase the moon is in: the same arc, heavier and in full ink. */
  .arc.now {
    stroke: var(--c-ink);
    stroke-width: 9;
  }
  .marker {
    fill: var(--c-ink);
    stroke: var(--c-paper);
    stroke-width: 2;
  }
  .pct {
    fill: var(--c-ink);
    font-size: 15px;
    font-weight: 600;
    text-anchor: middle;
  }
  @media (forced-colors: active) {
    .arc {
      stroke: CanvasText;
    }
    .marker,
    .pct {
      fill: CanvasText;
    }
  }
</style>
