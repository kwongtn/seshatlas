<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { HTMLAnchorAttributes, HTMLButtonAttributes } from 'svelte/elements';
  import Icon, { type IconName } from './Icon.svelte';

  type Common = {
    variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
    size?: 'sm' | 'md' | 'lg';
    icon?: IconName;
    iconEnd?: IconName;
    /** Shows a spinner and blocks clicks while keeping focus (aria-disabled, not disabled). */
    loading?: boolean;
    full?: boolean;
    children?: Snippet;
  };
  type Props = Common &
    (
      | (Omit<HTMLButtonAttributes, 'children'> & { href?: undefined })
      | (Omit<HTMLAnchorAttributes, 'children'> & { href: string })
    );

  let {
    variant = 'secondary',
    size = 'md',
    icon,
    iconEnd,
    loading = false,
    full = false,
    children,
    ...rest
  }: Props = $props();

  const iconSize = $derived(size === 'sm' ? 16 : 18);
</script>

{#snippet content()}
  {#if loading}
    <span class="spinner" aria-hidden="true"></span>
  {:else if icon}
    <Icon name={icon} size={iconSize} />
  {/if}
  {#if children}<span class="label">{@render children()}</span>{/if}
  {#if iconEnd}<Icon name={iconEnd} size={iconSize} />{/if}
{/snippet}

{#if rest.href !== undefined}
  <a class="btn {variant} {size}" class:full {...rest as HTMLAnchorAttributes}>{@render content()}</a>
{:else}
  {@const { onclick, type = 'button', ...buttonRest } = rest as HTMLButtonAttributes}
  <button
    class="btn {variant} {size}"
    class:full
    {type}
    aria-busy={loading || undefined}
    aria-disabled={loading || undefined}
    onclick={(e) => {
      if (loading) {
        e.preventDefault();
        return;
      }
      onclick?.(e as never);
    }}
    {...buttonRest}
  >
    {@render content()}
  </button>
{/if}

<style>
  .btn {
    position: relative;
    display: inline-flex;
    max-width: 100%;
    align-items: center;
    justify-content: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    padding: var(--sp-1) var(--sp-4);
    border: 1px solid transparent;
    border-radius: var(--r-md);
    font-weight: var(--fw-medium);
    font-size: var(--fs-base);
    line-height: 1.2;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    user-select: none;
    -webkit-tap-highlight-color: transparent;
    transition:
      background-color var(--dur-1) var(--ease-out),
      border-color var(--dur-1) var(--ease-out),
      color var(--dur-1) var(--ease-out),
      transform var(--dur-1) var(--ease-out);
  }
  .btn:active:not([aria-disabled='true'], :disabled) {
    transform: translateY(1px);
  }
  .btn:disabled,
  .btn[aria-disabled='true'] {
    cursor: not-allowed;
    opacity: 0.6;
  }
  .btn[aria-busy='true'] {
    cursor: progress;
    opacity: 1;
  }
  .full {
    width: 100%;
  }

  .sm {
    min-height: 36px;
    padding-inline: var(--sp-3);
    font-size: var(--fs-sm);
    border-radius: var(--r-sm);
  }
  /* The visual control is smaller; the touch target stays 44px. */
  .sm::after {
    content: '';
    position: absolute;
    inset: -4px 0;
  }
  .lg {
    min-height: 52px;
    padding-inline: var(--sp-5);
    font-size: var(--fs-md);
  }

  .primary {
    background: var(--c-accent);
    color: var(--c-on-accent);
    box-shadow: var(--shadow-1);
  }
  .primary:hover:not(:disabled, [aria-disabled='true']) {
    background: var(--c-accent-strong);
    color: var(--c-on-accent);
  }

  .secondary {
    background: var(--c-paper-raised);
    border-color: var(--c-line-strong);
    color: var(--c-ink);
  }
  .secondary:hover:not(:disabled, [aria-disabled='true']) {
    border-color: var(--c-ink-muted);
    color: var(--c-ink);
    background: var(--c-paper);
  }

  .ghost {
    background: transparent;
    color: var(--c-ink);
  }
  .ghost:hover:not(:disabled, [aria-disabled='true']) {
    background: var(--c-paper-sunken);
    color: var(--c-ink);
  }

  .danger {
    background: var(--c-paper-raised);
    border-color: var(--c-danger);
    color: var(--c-danger);
  }
  .danger:hover:not(:disabled, [aria-disabled='true']) {
    background: var(--c-danger-soft);
    color: var(--c-danger);
  }

  /* A label wraps when it does not fit the line (200% text, a narrow phone) instead of overflowing the page or being cut
     short with an ellipsis (WCAG 1.4.4 and 1.4.10); the button grows taller and the label stays whole. */
  .label {
    min-width: 0;
    overflow-wrap: anywhere;
    text-align: center;
    white-space: normal;
  }

  .spinner {
    width: 1em;
    height: 1em;
    border: 2px solid currentColor;
    border-right-color: transparent;
    border-radius: 50%;
    animation: spin 0.7s linear infinite;
  }
  @keyframes spin {
    to {
      transform: rotate(1turn);
    }
  }
</style>
