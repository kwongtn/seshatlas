<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLInputAttributes } from 'svelte/elements';
  import Field from './Field.svelte';

  interface Props extends Omit<HTMLInputAttributes, 'value' | 'children'> {
    label: string;
    value?: string | number | null;
    hint?: string | undefined;
    error?: string | undefined;
    optional?: boolean;
    hideLabel?: boolean;
    /** A Beginner mode term for an (i) beside the label (`Field` help). */
    help?: string | undefined;
    aside?: Snippet;
    element?: HTMLInputElement | undefined;
  }

  let {
    label,
    value = $bindable(''),
    hint,
    error,
    optional,
    hideLabel,
    help,
    aside,
    element = $bindable(),
    ...rest
  }: Props = $props();
</script>

<Field {label} {hint} {error} {optional} {hideLabel} {aside} {help}>
  {#snippet children({ id, describedby, invalid })}
    <input
      bind:this={element}
      class="control"
      {id}
      aria-describedby={describedby}
      aria-invalid={invalid || undefined}
      bind:value
      {...rest}
    />
  {/snippet}
</Field>
