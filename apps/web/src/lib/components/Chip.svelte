<script lang="ts">
  // A chip: static label, toggle (aria-pressed) or removable. Removable chips name what they remove.
  import { t } from '../i18n/index.svelte.js';
  import Icon, { type IconName } from './Icon.svelte';

  interface Props {
    label: string;
    icon?: IconName;
    /** Toggle chip when set. */
    pressed?: boolean;
    onclick?: () => void;
    onremove?: () => void;
    href?: string;
    tone?: 'neutral' | 'accent';
  }

  let { label, icon, pressed, onclick, onremove, href, tone = 'neutral' }: Props = $props();
</script>

{#if href}
  <a class="chip {tone}" {href}>{#if icon}<Icon name={icon} size={14} />{/if}<span>{label}</span></a>
{:else if onclick}
  <button type="button" class="chip {tone}" aria-pressed={pressed} {onclick}>
    {#if pressed}<Icon name="check" size={14} />{:else if icon}<Icon name={icon} size={14} />{/if}
    <span>{label}</span>
  </button>
{:else}
  <span class="chip {tone}" class:removable={!!onremove}>
    {#if icon}<Icon name={icon} size={14} />{/if}
    <span>{label}</span>
    {#if onremove}
      <button type="button" class="rm" aria-label={t('chip.remove', { label })} onclick={onremove}>
        <Icon name="close" size={14} />
      </button>
    {/if}
  </span>
{/if}

<style>
  .chip {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    min-height: 32px;
    padding: 0 var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-pill);
    background: var(--c-paper-raised);
    color: var(--c-ink);
    font-size: var(--fs-sm);
    line-height: 1.2;
    text-decoration: none;
    white-space: nowrap;
  }
  .accent {
    border-color: transparent;
    background: var(--c-accent-soft);
  }
  button.chip,
  a.chip {
    cursor: pointer;
  }
  button.chip::after,
  a.chip::after {
    content: '';
    position: absolute;
    inset: -6px 0;
  }
  button.chip:hover,
  a.chip:hover {
    border-color: var(--c-ink-muted);
    color: var(--c-ink);
  }
  .chip[aria-pressed='true'] {
    border-color: var(--c-accent);
    background: var(--c-accent-soft);
    color: var(--c-ink);
  }
  .removable {
    padding-inline-end: 2px;
  }
  .rm {
    position: relative;
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--c-ink-muted);
    cursor: pointer;
  }
  .rm::after {
    content: '';
    position: absolute;
    inset: -8px;
  }
  .rm:hover {
    background: var(--c-paper-sunken);
    color: var(--c-ink);
  }
</style>
