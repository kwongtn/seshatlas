<script lang="ts">
  import Hint from '../help/Hint.svelte';

  interface Props {
    label: string;
    checked?: boolean;
    hint?: string;
    /** A Beginner mode term (`app:...`): an (i) after the switch, outside the button (ADR-0080). */
    help?: string | undefined;
    /** What the (i)'s footer says it is not a reading of: the cards of a reading (default) or a chart. */
    helpSubject?: 'cards' | 'chart' | undefined;
    disabled?: boolean;
    onchange?: (checked: boolean) => void;
  }

  const uid = $props.id();
  let {
    label,
    checked = $bindable(false),
    hint,
    help,
    helpSubject,
    disabled = false,
    onchange,
  }: Props = $props();
</script>

<div class="switch">
  <div class="line">
    <button
      type="button"
      role="switch"
      id="sw-{uid}"
      aria-checked={checked}
      aria-describedby={hint ? `sw-${uid}-hint` : undefined}
      {disabled}
      onclick={() => {
        checked = !checked;
        onchange?.(checked);
      }}
    >
      <span class="track" aria-hidden="true"><span class="thumb"></span></span>
      <span class="text">{label}</span>
    </button>
    {#if help}<Hint term={help} subject={helpSubject} />{/if}
  </div>
  {#if hint}<p class="hint" id="sw-{uid}-hint">{hint}</p>{/if}
</div>

<style>
  .switch {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .line {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  button {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--tap);
    padding: 0;
    border: 0;
    background: none;
    cursor: pointer;
    text-align: start;
    color: var(--c-ink);
  }
  button:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
  .track {
    position: relative;
    flex: none;
    width: 42px;
    height: 24px;
    border-radius: var(--r-pill);
    border: 1px solid var(--c-line-strong);
    background: var(--c-paper-sunken);
    transition: background-color var(--dur-2) var(--ease-out);
  }
  .thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: var(--c-ink-muted);
    transition:
      transform var(--dur-2) var(--ease-out),
      background-color var(--dur-2) var(--ease-out);
  }
  [aria-checked='true'] .track {
    background: var(--c-accent);
    border-color: var(--c-accent);
  }
  [aria-checked='true'] .thumb {
    transform: translateX(18px);
    background: var(--c-on-accent);
  }
  .hint {
    margin-inline-start: calc(42px + var(--sp-3));
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
