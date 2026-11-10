<script lang="ts" generics="V extends string">
  // A single choice among a few options (radio group), e.g. theme or bundle variant.
  import Icon, { type IconName } from './Icon.svelte';

  interface Option {
    value: V;
    label: string;
    icon?: IconName;
  }
  interface Props {
    label: string;
    hideLabel?: boolean;
    options: readonly Option[];
    value: V;
    onchange?: (value: V) => void;
    /** `lg` is the 44 px target of the learners' kit (WCAG 2.5.8 asks 24; the section's rule is 44). */
    size?: 'sm' | 'md' | 'lg';
  }

  const uid = $props.id();
  let {
    label,
    hideLabel = false,
    options,
    value = $bindable(),
    onchange,
    size = 'md',
  }: Props = $props();

  function choose(v: V) {
    value = v;
    onchange?.(v);
  }
</script>

<fieldset class="seg {size}">
  <legend class:visually-hidden={hideLabel}>{label}</legend>
  <div class="options">
    {#each options as o (o.value)}
      <label class:checked={o.value === value}>
        <input
          type="radio"
          name="seg-{uid}"
          value={o.value}
          checked={o.value === value}
          onchange={() => choose(o.value)}
        />
        {#if o.icon}<Icon name={o.icon} size={16} />{/if}
        <span>{o.label}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  .seg {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .options {
    display: inline-flex;
    flex-wrap: wrap;
    gap: 2px;
    padding: 3px;
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  label {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: 38px;
    padding: 0 var(--sp-3);
    border-radius: calc(var(--r-md) - 3px);
    color: var(--c-ink-muted);
    cursor: pointer;
    font-size: var(--fs-sm);
    transition:
      background-color var(--dur-1) var(--ease-out),
      color var(--dur-1) var(--ease-out);
  }
  .sm label {
    min-height: 32px;
  }
  .lg label {
    min-height: var(--tap);
  }
  label:hover {
    color: var(--c-ink);
  }
  label.checked {
    background: var(--c-paper-raised);
    color: var(--c-ink);
    box-shadow: var(--shadow-1);
  }
  input {
    position: absolute;
    opacity: 0;
    inset: 0;
    margin: 0;
    cursor: pointer;
  }
  label:has(input:focus-visible) {
    outline: 2px solid var(--c-accent);
    outline-offset: 1px;
  }
</style>
