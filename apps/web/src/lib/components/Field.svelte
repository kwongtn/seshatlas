<script lang="ts">
  import type { Snippet } from 'svelte';
  import Hint from '../help/Hint.svelte';
  import { t } from '../i18n/index.svelte.js';

  export interface ControlProps {
    id: string;
    describedby: string | undefined;
    invalid: boolean;
  }

  interface Props {
    label: string;
    hint?: string | undefined;
    error?: string | undefined;
    optional?: boolean | undefined;
    hideLabel?: boolean | undefined;
    /** Use when the control is not a single labelable element (e.g. a group of chips). */
    as?: 'label' | 'legend';
    id?: string;
    children: Snippet<[ControlProps]>;
    /** Right-aligned extra in the label row (a counter, a link). */
    aside?: Snippet | undefined;
    /** A Beginner mode term (`app:...`): an (i) beside the label, never inside it (ADR-0080). Not drawn for a hidden label. */
    help?: string | undefined;
  }

  const uid = $props.id();
  let {
    label,
    hint,
    error,
    optional = false,
    hideLabel = false,
    as = 'label',
    id = `f-${uid}`,
    children,
    aside,
    help,
  }: Props = $props();

  const hintId = $derived(`${id}-hint`);
  const errorId = $derived(`${id}-error`);
  const describedby = $derived(
    [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined,
  );
</script>

{#snippet head()}
  <span class="label-text">{label}</span>
  {#if optional}<span class="opt">{t('common.optional')}</span>{/if}
{/snippet}

{#if as === 'legend'}
  <fieldset class="field" aria-describedby={describedby}>
    <legend class="label" class:visually-hidden={hideLabel}>{@render head()}</legend>
    {@render children({ id, describedby, invalid: !!error })}
    {#if hint}<p class="hint" id={hintId}>{hint}</p>{/if}
    {#if error}<p class="error" id={errorId}>{error}</p>{/if}
  </fieldset>
{:else}
  <div class="field">
    <div class="row" class:visually-hidden={hideLabel}>
      <span class="lead">
        <label class="label" for={id}>{@render head()}</label>
        {#if help && !hideLabel}<Hint term={help} />{/if}
      </span>
      {#if aside}<span class="aside">{@render aside()}</span>{/if}
    </div>
    {@render children({ id, describedby, invalid: !!error })}
    {#if hint}<p class="hint" id={hintId}>{hint}</p>{/if}
    {#if error}<p class="error" id={errorId}>{error}</p>{/if}
  </div>
{/if}

<style>
  .field {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-3);
  }
  .lead {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-width: 0;
  }
  .label {
    font-weight: var(--fw-medium);
    font-size: var(--fs-sm);
    color: var(--c-ink);
    padding: 0;
  }
  .opt {
    margin-inline-start: var(--sp-2);
    color: var(--c-ink-muted);
    font-weight: var(--fw-regular);
  }
  .aside {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .hint {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .error {
    font-size: var(--fs-sm);
    color: var(--c-danger);
    font-weight: var(--fw-medium);
  }
  .error::before {
    content: '';
    display: inline-block;
    width: 0.45em;
    height: 0.45em;
    margin-inline-end: 0.45em;
    border-radius: 50%;
    background: currentColor;
    vertical-align: middle;
  }
</style>
