<script lang="ts">
  import { t } from '../i18n/index.svelte.js';
  import { type ToastItem, toasts } from '../toast.svelte.js';
  import Icon from './Icon.svelte';

  const timers = new Map<
    number,
    { left: number; started: number; handle: ReturnType<typeof setTimeout> | undefined }
  >();

  function start(item: ToastItem) {
    if (!item.timeout) return;
    const state = timers.get(item.id) ?? { left: item.timeout, started: 0, handle: undefined };
    state.started = Date.now();
    state.handle = setTimeout(() => toasts.dismiss(item.id), state.left);
    timers.set(item.id, state);
  }
  function pause(item: ToastItem) {
    const state = timers.get(item.id);
    if (!state?.handle) return;
    clearTimeout(state.handle);
    state.handle = undefined;
    state.left = Math.max(1500, state.left - (Date.now() - state.started));
  }

  $effect(() => {
    for (const item of toasts.items) if (!timers.has(item.id)) start(item);
    for (const id of timers.keys()) {
      if (!toasts.items.some((i) => i.id === id)) {
        clearTimeout(timers.get(id)?.handle);
        timers.delete(id);
      }
    }
  });

  async function act(item: ToastItem) {
    toasts.dismiss(item.id);
    await item.action?.run();
  }
</script>

<section class="host" aria-label={t('toast.region')}>
  <div role="status" aria-live="polite" aria-atomic="false">
  <ol>
    {#each toasts.items as item (item.id)}
      <li
        class="toast {item.tone}"
        onmouseenter={() => pause(item)}
        onmouseleave={() => start(item)}
        onfocusin={() => pause(item)}
        onfocusout={() => start(item)}
      >
        {#if item.tone === 'error'}<Icon name="alert" size={18} />{:else if item.tone === 'success'}<Icon name="check" size={18} />{/if}
        <span class="msg">{item.message}</span>
        {#if item.action}
          <button type="button" class="action" onclick={() => act(item)}>{item.action.label}</button>
        {/if}
        <button type="button" class="x" aria-label={t('common.dismiss')} onclick={() => toasts.dismiss(item.id)}>
          <Icon name="close" size={16} />
        </button>
      </li>
    {/each}
  </ol>
  </div>
</section>

<style>
  .host {
    position: fixed;
    z-index: var(--z-toast);
    inset-inline: 0;
    bottom: calc(var(--toast-offset, 0px) + var(--sp-4) + env(safe-area-inset-bottom));
    display: flex;
    justify-content: center;
    pointer-events: none;
    padding: 0 var(--gutter);
  }
  [role='status'] {
    width: min(100%, 28rem);
  }
  ol {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
    width: min(100%, 28rem);
  }
  .toast {
    pointer-events: auto;
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: 48px;
    padding: var(--sp-2) var(--sp-2) var(--sp-2) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-ink);
    color: var(--c-paper);
    box-shadow: var(--shadow-3);
    animation: in var(--dur-2) var(--ease-out);
  }
  .msg {
    flex: 1;
    font-size: var(--fs-sm);
  }
  button {
    min-height: 40px;
    border: 0;
    background: transparent;
    color: inherit;
    cursor: pointer;
    border-radius: var(--r-sm);
  }
  .action {
    padding: 0 var(--sp-3);
    font-weight: var(--fw-semibold);
    text-decoration: underline;
    text-underline-offset: 0.2em;
  }
  .x {
    display: grid;
    place-items: center;
    width: 40px;
    opacity: 0.8;
  }
  button:hover {
    background: color-mix(in srgb, var(--c-paper) 14%, transparent);
  }
  button:focus-visible {
    outline-color: var(--c-paper);
  }
  @keyframes in {
    from {
      transform: translateY(8px);
      opacity: 0;
    }
  }
</style>
