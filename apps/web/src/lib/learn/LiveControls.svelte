<script lang="ts">
  // Pause or Follow now, Freeze this moment, and Read the current state (plan 5.5, 7). Pause is on screen whenever the scene
  // is live (WCAG 2.2.2) and is a text button: the same button comes back as Follow now.
  import Button from '../components/Button.svelte';
  import { t } from '../i18n/index.svelte.js';
  import type { SceneTime } from './scene-time.svelte.js';

  interface Props {
    scene: SceneTime;
    /** Called after the scene was frozen, with the instant: the lab writes it to the fragment. */
    onfreeze?: (instant: number) => void;
    /** The "read the current state" hook: the lab speaks its summary through the announcer. */
    onread?: () => void;
  }
  const uid = $props.id();
  let { scene, onfreeze, onread }: Props = $props();
</script>

<div class="live" role="group" aria-label={t('learn.live.group')}>
  {#if scene.mode === 'live'}
    <Button variant="secondary" onclick={() => scene.pause()}>{t('learn.live.pause')}</Button>
  {:else}
    <Button variant="secondary" onclick={() => scene.followNow()}>{t('learn.live.followNow')}</Button>
  {/if}
  <Button variant="secondary" aria-describedby="live-{uid}-freeze" onclick={() => onfreeze?.(scene.freeze())}>
    {t('learn.live.freeze')}
  </Button>
  {#if onread}
    <Button variant="secondary" onclick={() => onread?.()}>{t('learn.live.read')}</Button>
  {/if}
</div>
<p class="hint" id="live-{uid}-freeze">{t('learn.live.freezeHint')}</p>

<style>
  .live {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .hint {
    margin-top: var(--sp-2);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
