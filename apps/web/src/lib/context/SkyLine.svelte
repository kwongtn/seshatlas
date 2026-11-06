<script lang="ts">
  // One quiet line of calendar and sky for an instant (the wizard's preview): 农历 date and moon.
  import { type MessageKey, t, zhText as zh, zhLang } from '../i18n/index.svelte.js';
  import MoonGlyph from './MoonGlyph.svelte';
  import {
    byProvider,
    litPercent,
    lunarDay,
    lunarPayload,
    moonPayload,
    type Snapshot,
  } from './sky.js';

  let { snapshots }: { snapshots: readonly Snapshot[] } = $props();

  const lunar = $derived(lunarPayload(byProvider(snapshots, 'lunar')));
  const moon = $derived(moonPayload(byProvider(snapshots, 'moon')));
</script>

{#if lunar || moon}
  <p class="sky-line">
    <span class="visually-hidden">{t('sky.previewLabel')}:</span>
    {#if moon}<MoonGlyph phaseAngle={moon.phase_angle} illumination={moon.illumination} size={18} />{/if}
    {#if lunar}<span lang={zhLang()}>{zh(`农历${lunarDay(lunar)} · ${lunar.ganzhi.year}年`)}</span>{/if}
    {#if lunar && moon}<span aria-hidden="true">·</span>{/if}
    {#if moon}<span>{t(`sky.phase.${moon.phase}` as MessageKey)}, {t('sky.litShort', { percent: litPercent(moon) })}</span>{/if}
  </p>
{/if}

<style>
  .sky-line {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-2);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
