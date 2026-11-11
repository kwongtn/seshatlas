<script lang="ts">
  // Restore after an Adopt (ADR-0108 decision 6): puts back the birth data kept in the case's `adopt` revision. Restore overwrites
  // whatever the birth data is at that moment, a later manual edit included, so it takes a second, explicit step. Used in the
  // result of the dialog and, by the screens that show an adopted case, on its own.
  import { type AdoptUndoResult, isAppError } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../../api/client.svelte.js';
  import Button from '../../components/Button.svelte';
  import { hidesTime } from '../../entities/entity.js';
  import { errorMessage } from '../../errors.js';
  import { formatWhen, loadArea, t } from '../../i18n/index.svelte.js';

  interface Props {
    caseId: string;
    /** The case and the birth data after the restore; the case is `open` again. */
    onrestored?: ((result: AdoptUndoResult) => void) | undefined;
  }
  let { caseId, onrestored }: Props = $props();

  void loadArea('rectifyAdopt');
  const uid = $props.id();
  let step = $state<'idle' | 'confirm'>('idle');
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let result = $state.raw<AdoptUndoResult | null>(null);
  let lead = $state<HTMLElement>();

  const nothing = $derived(
    isAppError(failure) && failure.errors.some((e) => e.code === 'NOTHING_TO_UNDO'),
  );

  async function ask() {
    step = 'confirm';
    await tick();
    lead?.focus();
  }

  async function restore() {
    if (busy) return;
    busy = true;
    failure = null;
    try {
      result = await call('POST /api/rectify/cases/:id/adopt/undo', { params: { id: caseId } });
      onrestored?.(result);
    } catch (err) {
      failure = err;
    } finally {
      busy = false;
    }
  }

  const when = (b: NonNullable<AdoptUndoResult['birth']>) =>
    `${formatWhen(
      b.datetime,
      b.tz,
      hidesTime(b.time_known) ? { dateStyle: 'long' } : { dateStyle: 'long', timeStyle: 'short' },
    )} (${b.tz})`;
</script>

<div class="restore" aria-live="polite">
  {#if result}
    <p class="done">{t('rectify.adopt.restore.done')}</p>
    <p>{result.birth ? t('rectify.adopt.restore.value', { when: when(result.birth) }) : t('rectify.adopt.restore.empty')}</p>
  {:else if step === 'confirm'}
    <div role="group" aria-labelledby="restore-lead-{uid}" class="confirm">
      <p id="restore-lead-{uid}" tabindex="-1" bind:this={lead}>{t('rectify.adopt.restore.confirm')}</p>
      {#if failure}
        <p class="error" role="alert">{nothing ? t('rectify.adopt.restore.nothing') : errorMessage(failure)}</p>
      {/if}
      <div class="actions">
        <Button variant="danger" onclick={restore} loading={busy}>{t('rectify.adopt.restore.yes')}</Button>
        <Button onclick={() => (step = 'idle')}>{t('rectify.adopt.restore.no')}</Button>
      </div>
    </div>
  {:else}
    <Button onclick={ask}>{t('rectify.adopt.restore.button')}</Button>
  {/if}
</div>

<style>
  .restore,
  .confirm {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .confirm {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-3);
  }
  .done {
    font-weight: var(--fw-medium);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
