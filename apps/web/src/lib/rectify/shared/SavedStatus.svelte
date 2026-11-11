<script lang="ts">
  // The quiet "Saved" region of the autosave (plan 8). The status region exists from the start and only ever says "Saved", so a screen
  // reader hears one short word after each save. "Saving…" is drawn but not announced (it would be noise at every keystroke). A failure
  // is an alert that says the typed value is kept, and offers Try again.
  import Button from '../../components/Button.svelte';
  import Icon from '../../components/Icon.svelte';
  import { errorMessage } from '../../errors.js';
  import { t } from '../../i18n/index.svelte.js';
  import type { SaveStatus } from '../case/store.svelte.js';

  interface Props {
    status: SaveStatus;
    /** The error behind `failed`; its message is shown under the sentence. */
    error?: unknown;
    onretry?: (() => void) | undefined;
  }
  let { status, error, onretry }: Props = $props();
</script>

<div class="saved">
  <span class="working" aria-hidden="true">
    {#if status === 'dirty' || status === 'saving'}{t('rectify.saved.saving')}{/if}
  </span>
  <span class="done" role="status">
    {#if status === 'saved'}<Icon name="check" size={14} /> {t('rectify.saved.saved')}{/if}
  </span>
  {#if status === 'failed'}
    <div class="failed" role="alert">
      <Icon name="alert" size={16} />
      <p>
        {t('rectify.saved.failed')}
        {#if error}<span class="why">{errorMessage(error)}</span>{/if}
      </p>
      {#if onretry}<Button size="sm" onclick={onretry}>{t('rectify.saved.retry')}</Button>{/if}
    </div>
  {/if}
</div>

<style>
  .saved {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
    min-block-size: 1.5rem;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .done {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
  }
  .failed {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--c-danger-soft);
    color: var(--c-ink);
  }
  .failed p {
    margin: 0;
  }
  .why {
    color: var(--c-ink-muted);
  }
</style>
