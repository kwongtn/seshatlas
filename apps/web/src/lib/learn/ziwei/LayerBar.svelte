<script lang="ts">
  // The layer bar (plan 5.2): 大限, 小限, 流年, 流月, 流日, 流时 and, with the extension on, 流分 and 流秒. One radio group with a roving
  // tabindex: Left and Right (and Up and Down) move to the next layer and choose it, Home and End go to the ends. Choosing a layer
  // re-rotates the palace overlay. A layer is a name in Chinese with a literal gloss in words; the extension layers carry the note.
  import { t } from '../../i18n/index.svelte.js';
  import { isSliceLayer, LAYER_LABEL, type LayerId } from './layers.js';

  interface Props {
    layers: readonly LayerId[];
    value: LayerId;
    onchange: (layer: LayerId) => void;
  }
  let { layers, value, onchange }: Props = $props();
  const uid = $props.id();
  let buttons: Record<string, HTMLButtonElement | undefined> = $state({});

  function move(e: KeyboardEvent) {
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const at = layers.indexOf(value);
    const to =
      e.key === 'ArrowRight' || e.key === 'ArrowDown'
        ? Math.min(layers.length - 1, at + 1)
        : e.key === 'ArrowLeft' || e.key === 'ArrowUp'
          ? Math.max(0, at - 1)
          : e.key === 'Home'
            ? 0
            : e.key === 'End'
              ? layers.length - 1
              : -1;
    if (to < 0) return;
    e.preventDefault();
    const next = layers[to];
    if (next === undefined) return;
    if (next !== value) onchange(next);
    buttons[next]?.focus();
  }
</script>

<div class="bar" role="radiogroup" aria-label={t('learn.zw.bar.label')} aria-describedby="{uid}-help">
  {#each layers as id (id)}
    <button
      type="button"
      role="radio"
      aria-checked={id === value}
      tabindex={id === value ? 0 : -1}
      class:on={id === value}
      class:ext={isSliceLayer(id)}
      data-layer={id}
      bind:this={buttons[id]}
      onkeydown={move}
      onclick={() => onchange(id)}
    >
      {t(LAYER_LABEL[id])}
    </button>
  {/each}
</div>
<p class="help" id="{uid}-help">{t('learn.zw.bar.help')}</p>

<style>
  .bar {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1);
  }
  button {
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    color: var(--c-ink);
    font: inherit;
    font-size: var(--fs-sm);
    cursor: pointer;
  }
  button:hover {
    border-color: var(--c-ink-muted);
  }
  /* The chosen layer differs by a thicker border and a bold label as well as a tint; the extension layers by a dashed border. */
  button.on {
    border-color: var(--c-accent);
    border-width: 2px;
    background: var(--c-accent-soft);
    font-weight: var(--fw-semibold);
  }
  button.ext {
    border-style: dashed;
  }
  button:focus-visible {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
  }
  .help {
    margin: var(--sp-1) 0 0;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  @media (forced-colors: active) {
    button.on {
      border-color: Highlight;
      outline: 2px solid Highlight;
    }
  }
</style>
