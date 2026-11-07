<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLTextareaAttributes } from 'svelte/elements';
  import Field from './Field.svelte';

  interface Props extends Omit<HTMLTextareaAttributes, 'value' | 'children'> {
    label: string;
    value?: string;
    hint?: string | undefined;
    error?: string | undefined;
    optional?: boolean;
    hideLabel?: boolean;
    /** A Beginner mode term for an (i) beside the label (`Field` help). */
    help?: string | undefined;
    aside?: Snippet;
    element?: HTMLTextAreaElement | undefined;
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
    rows = 4,
    ...rest
  }: Props = $props();
</script>

<Field {label} {hint} {error} {optional} {hideLabel} {aside} {help}>
  {#snippet children({ id, describedby, invalid })}
    <textarea
      bind:this={element}
      class="control"
      {id}
      {rows}
      aria-describedby={describedby}
      aria-invalid={invalid || undefined}
      bind:value
      {...rest}
    ></textarea>
  {/snippet}
</Field>
