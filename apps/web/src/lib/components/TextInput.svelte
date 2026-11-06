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
    aside,
    element = $bindable(),
    ...rest
  }: Props = $props();
</script>

<Field {label} {hint} {error} {optional} {hideLabel} {aside}>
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
