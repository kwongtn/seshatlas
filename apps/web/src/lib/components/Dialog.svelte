<script lang="ts">
  // Native <dialog> as a modal (focus trap, inert page, Escape) in two shapes: a centred dialog and a
  // sheet (bottom sheet on phones, side panel on wide screens). Focus returns to the opener on close.
  import type { Snippet } from 'svelte';
  import { t } from '../i18n/index.svelte.js';
  import IconButton from './IconButton.svelte';

  interface Props {
    open: boolean;
    title: string;
    description?: string | undefined;
    variant?: 'modal' | 'sheet';
    size?: 'sm' | 'md' | 'lg';
    /** CSS selector inside the dialog to focus when it opens (default: the first focusable control). */
    initialFocus?: string;
    /** Return false to keep the dialog open (e.g. unsaved changes). */
    onclose?: () => void;
    children: Snippet;
    footer?: Snippet;
  }

  const uid = $props.id();
  let {
    open = $bindable(false),
    title,
    description,
    variant = 'modal',
    size = 'md',
    initialFocus,
    onclose,
    children,
    footer,
  }: Props = $props();

  let dialog = $state<HTMLDialogElement>();
  let opener: HTMLElement | null = null;

  $effect(() => {
    const el = dialog;
    if (!el) return;
    if (open && !el.open) {
      opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      el.showModal();
      const target = initialFocus
        ? el.querySelector<HTMLElement>(initialFocus)
        : el.querySelector<HTMLElement>(
            '.body [autofocus], .body input, .body textarea, .body select, .body button, footer button',
          );
      (target ?? el.querySelector<HTMLElement>('header button'))?.focus();
    } else if (!open && el.open) {
      el.close();
    }
  });

  function handleClose() {
    open = false;
    onclose?.();
    if (opener?.isConnected) opener.focus();
    opener = null;
  }
</script>

<dialog
  bind:this={dialog}
  class="dlg {variant} {size}"
  aria-labelledby="dlg-{uid}-title"
  aria-describedby={description ? `dlg-${uid}-desc` : undefined}
  onclose={handleClose}
  onclick={(e) => {
    // A click on the backdrop (outside the panel) closes, like Escape.
    if (e.target === dialog) dialog?.close();
  }}
>
  <div class="panel">
    <header>
      <div class="titles">
        <h2 id="dlg-{uid}-title">{title}</h2>
        {#if description}<p id="dlg-{uid}-desc" class="desc">{description}</p>{/if}
      </div>
      <IconButton icon="close" label={t('dialog.close')} onclick={() => dialog?.close()} />
    </header>
    <div class="body">{@render children()}</div>
    {#if footer}<footer>{@render footer()}</footer>{/if}
  </div>
</dialog>

<style>
  .dlg {
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--c-ink);
    max-width: none;
    max-height: none;
    overflow: visible;
  }
  .dlg::backdrop {
    background: var(--c-overlay);
    backdrop-filter: blur(2px);
  }
  .panel {
    display: flex;
    flex-direction: column;
    background: var(--c-paper-raised);
    border: 1px solid var(--c-line);
    box-shadow: var(--shadow-3);
    overflow: hidden;
  }
  header {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--sp-3);
    padding: var(--sp-4) var(--sp-4) var(--sp-2) var(--sp-5);
  }
  .titles {
    padding-top: var(--sp-2);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  .desc {
    margin-top: var(--sp-1);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .body {
    padding: var(--sp-2) var(--sp-5) var(--sp-5);
    overflow: auto;
    overscroll-behavior: contain;
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-5) calc(var(--sp-4) + env(safe-area-inset-bottom));
    border-top: 1px solid var(--c-line);
    background: var(--c-paper-raised);
  }
  /* A phone at 200% text: 1.5rem a side is 96 px of a 390 px window, and a native date field cut its last digit. */
  @media (max-width: 30rem) {
    header {
      padding-left: var(--sp-3);
    }
    .body,
    footer {
      padding-inline: var(--sp-3);
    }
  }

  /* Centred modal */
  .modal {
    margin: auto;
    width: min(100% - 2 * var(--gutter), 32rem);
  }
  .modal.sm {
    width: min(100% - 2 * var(--gutter), 24rem);
  }
  .modal.lg {
    width: min(100% - 2 * var(--gutter), 52rem);
  }
  .modal .panel {
    max-height: calc(100dvh - 2 * var(--sp-5));
    border-radius: var(--r-lg);
  }

  /* Sheet: from the bottom on phones */
  .sheet {
    margin: auto 0 0;
    width: 100%;
  }
  .sheet .panel {
    max-height: 92dvh;
    border-radius: var(--r-lg) var(--r-lg) 0 0;
  }
  @media (min-width: 48rem) {
    .sheet {
      margin: 0 0 0 auto;
      height: 100dvh;
      width: min(100%, 30rem);
    }
    .sheet.lg {
      width: min(100%, 44rem);
    }
    .sheet .panel {
      height: 100%;
      max-height: none;
      border-radius: var(--r-lg) 0 0 var(--r-lg);
    }
  }

  @media (prefers-reduced-motion: no-preference) {
    .dlg[open] .panel {
      animation: rise var(--dur-3) var(--ease-out);
    }
    .dlg[open]::backdrop {
      animation: fade var(--dur-2) var(--ease-out);
    }
    @media (min-width: 48rem) {
      .sheet[open] .panel {
        animation-name: slide;
      }
    }
  }
  @keyframes rise {
    from {
      transform: translateY(12px);
      opacity: 0;
    }
  }
  @keyframes slide {
    from {
      transform: translateX(24px);
      opacity: 0;
    }
  }
  @keyframes fade {
    from {
      opacity: 0;
    }
  }
</style>
