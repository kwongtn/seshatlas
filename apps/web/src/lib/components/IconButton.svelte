<script lang="ts">
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
  import Icon, { type IconName } from './Icon.svelte';

  type Common = {
    icon: IconName;
    /** Required: the accessible name (there is no visible text). */
    label: string;
    variant?: 'ghost' | 'secondary' | 'primary';
    size?: 'sm' | 'md';
    pressed?: boolean;
  };
  type Props = Common &
    (
      | (Omit<HTMLButtonAttributes, 'children'> & { href?: undefined })
      | (Omit<HTMLAnchorAttributes, 'children'> & { href: string })
    );

  let { icon, label, variant = 'ghost', size = 'md', pressed, ...rest }: Props = $props();
</script>

{#if rest.href !== undefined}
  <a class="ib {variant} {size}" aria-label={label} title={label} {...rest as HTMLAnchorAttributes}>
    <Icon name={icon} size={size === 'sm' ? 18 : 20} />
  </a>
{:else}
  <button
    type="button"
    class="ib {variant} {size}"
    aria-label={label}
    title={label}
    aria-pressed={pressed}
    {...rest as HTMLButtonAttributes}
  >
    <Icon name={icon} size={size === 'sm' ? 18 : 20} />
  </button>
{/if}

<style>
  .ib {
    position: relative;
    display: inline-grid;
    place-items: center;
    width: var(--tap);
    height: var(--tap);
    padding: 0;
    border: 1px solid transparent;
    border-radius: var(--r-md);
    background: transparent;
    color: var(--c-ink-muted);
    cursor: pointer;
    text-decoration: none;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color var(--dur-1) var(--ease-out),
      color var(--dur-1) var(--ease-out);
  }
  .ib:hover:not(:disabled) {
    background: var(--c-paper-sunken);
    color: var(--c-ink);
  }
  .ib:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
  .ib[aria-pressed='true'] {
    background: var(--c-accent-soft);
    color: var(--c-accent);
  }
  .secondary {
    border-color: var(--c-line-strong);
    background: var(--c-paper-raised);
    color: var(--c-ink);
  }
  .primary {
    background: var(--c-accent);
    color: var(--c-on-accent);
  }
  .primary:hover:not(:disabled) {
    background: var(--c-accent-strong);
    color: var(--c-on-accent);
  }
  .sm {
    width: 36px;
    height: 36px;
    border-radius: var(--r-sm);
  }
  .sm::after {
    content: '';
    position: absolute;
    inset: -4px;
  }
</style>
