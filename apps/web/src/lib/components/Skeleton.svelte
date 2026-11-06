<script lang="ts">
  // Placeholder blocks shaped like the content, so nothing shifts when it arrives. Hidden from
  // assistive tech; one polite "Loading" status speaks for the group.
  import { t } from '../i18n/index.svelte.js';

  interface Props {
    lines?: number;
    /** A single block instead of text lines. */
    height?: string;
    width?: string;
    radius?: string;
    label?: boolean;
  }
  let { lines = 3, height, width = '100%', radius = 'var(--r-sm)', label = true }: Props = $props();
</script>

{#if label}<span class="visually-hidden" role="status">{t('skeleton.loading')}</span>{/if}
{#if height}
  <span class="sk block" aria-hidden="true" style:height style:width style:border-radius={radius}></span>
{:else}
  <span class="lines" aria-hidden="true">
    {#each { length: lines }, i (i)}
      <span class="sk line" style:width={i === lines - 1 && lines > 1 ? '62%' : width}></span>
    {/each}
  </span>
{/if}

<style>
  .lines {
    display: flex;
    flex-direction: column;
    gap: 0.6em;
  }
  .sk {
    display: block;
    background: linear-gradient(
      90deg,
      var(--c-paper-sunken) 0%,
      color-mix(in srgb, var(--c-paper-sunken) 55%, var(--c-paper-raised)) 50%,
      var(--c-paper-sunken) 100%
    );
    background-size: 200% 100%;
    animation: shimmer 1.6s ease-in-out infinite;
  }
  .line {
    height: 0.9em;
    border-radius: var(--r-sm);
  }
  @keyframes shimmer {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: -100% 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .sk {
      animation: none;
    }
  }
</style>
