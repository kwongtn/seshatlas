<script lang="ts">
  // "Are you sure", with the consequence spelled out. The confirming button names the act.
  import type { Snippet } from 'svelte';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import { t } from '../i18n/index.svelte.js';

  interface Props {
    open: boolean;
    title: string;
    confirm: string;
    /** The label of the button that backs out (default: Cancel). */
    cancel?: string;
    /** `danger` for taking something away; `primary` for an act the person wants but should confirm. */
    tone?: 'danger' | 'primary';
    busy?: boolean;
    /** A failure of the confirmed act, shown in the dialog (which stays open). */
    error?: unknown;
    onconfirm: () => void;
    body: Snippet;
  }
  let {
    open = $bindable(false),
    title,
    confirm,
    cancel,
    tone = 'danger',
    busy = false,
    error = null,
    onconfirm,
    body,
  }: Props = $props();
</script>

<Dialog bind:open {title} size="sm" initialFocus="footer button">
  {#snippet children()}
    <div class="stack">
      {@render body()}
      {#if error}<ErrorState {error} compact />{/if}
    </div>
  {/snippet}
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{cancel ?? t('common.cancel')}</Button>
    <Button variant={tone} loading={busy} onclick={onconfirm}>{confirm}</Button>
  {/snippet}
</Dialog>
