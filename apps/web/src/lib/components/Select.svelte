<script lang="ts" generics="V extends string">
  import type { HTMLSelectAttributes } from 'svelte/elements';
  import Field from './Field.svelte';

  interface Option {
    value: V;
    label: string;
    disabled?: boolean;
  }
  interface Props extends Omit<HTMLSelectAttributes, 'value' | 'children'> {
    label: string;
    value?: V | undefined;
    options: readonly Option[];
    hint?: string | undefined;
    error?: string | undefined;
    optional?: boolean;
    hideLabel?: boolean;
    placeholder?: string;
  }

  let {
    label,
    value = $bindable(),
    options,
    hint,
    error,
    optional,
    hideLabel,
    placeholder,
    ...rest
  }: Props = $props();
</script>

<Field {label} {hint} {error} {optional} {hideLabel}>
  {#snippet children({ id, describedby, invalid })}
    <select
      class="control"
      {id}
      aria-describedby={describedby}
      aria-invalid={invalid || undefined}
      bind:value
      {...rest}
    >
      {#if placeholder !== undefined}<option value={undefined} disabled>{placeholder}</option>{/if}
      {#each options as o (o.value)}
        <option value={o.value} disabled={o.disabled}>{o.label}</option>
      {/each}
    </select>
  {/snippet}
</Field>
