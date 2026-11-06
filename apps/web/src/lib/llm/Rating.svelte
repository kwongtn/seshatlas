<script lang="ts">
  // A 1–5 rating that is always labelled as the person's own judgement (SPEC §10.4), clearable.
  import Icon from '../components/Icon.svelte';
  import { t } from '../i18n/index.svelte.js';

  interface Props {
    value: number | null;
    onchange: (value: number | null) => void;
    /** What is rated, e.g. "Your rating"; "Your own judgement" is always added. */
    label?: string;
    busy?: boolean;
  }
  const uid = $props.id();
  let { value, onchange, label = t('llm.rating.label'), busy = false }: Props = $props();
</script>

<div class="rating" role="group" aria-labelledby="rt-{uid}" aria-busy={busy || undefined}>
  <span id="rt-{uid}" class="label">
    {label} <span class="own">{t('judgement.own')}</span>
  </span>
  <span class="stars">
    {#each [1, 2, 3, 4, 5] as n (n)}
      <button
        type="button"
        class="star"
        class:on={value !== null && n <= value}
        aria-pressed={value === n}
        aria-label={t('llm.rating.set', { n })}
        disabled={busy}
        onclick={() => onchange(n)}
      >
        <Icon name="star" size={20} />
      </button>
    {/each}
    {#if value !== null}
      <button type="button" class="clear" disabled={busy} onclick={() => onchange(null)}>
        {t('llm.rating.clear')}
      </button>
    {/if}
  </span>
</div>

<style>
  .rating {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-3);
  }
  .label {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .own {
    color: var(--c-ink-muted);
    font-weight: var(--fw-regular);
  }
  .own::before {
    content: '· ';
  }
  .stars {
    display: inline-flex;
    align-items: center;
  }
  button {
    min-width: var(--tap);
    min-height: var(--tap);
    padding: 0;
    border: 0;
    background: none;
    color: var(--c-ink-muted);
    cursor: pointer;
    border-radius: var(--r-sm);
  }
  .star :global(svg) {
    fill: none;
  }
  .star.on {
    color: var(--c-accent);
  }
  .star.on :global(svg) {
    fill: currentColor;
  }
  .clear {
    padding: 0 var(--sp-2);
    font-size: var(--fs-sm);
    text-decoration: underline;
  }
  button:hover:not(:disabled) {
    color: var(--c-ink);
  }
  .star.on:hover:not(:disabled) {
    color: var(--c-accent-strong);
  }
  button:disabled {
    cursor: progress;
    opacity: 0.6;
  }
</style>
