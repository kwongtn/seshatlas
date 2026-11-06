<script lang="ts">
  // Record what happened for a prediction (SPEC §8.7). The outcome and rating are the person's own
  // judgement; nothing is chosen for them.
  import type { FollowUpOutcome, FollowUpResult, Prediction } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Field from '../components/Field.svelte';
  import TextArea from '../components/TextArea.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import Rating from './Rating.svelte';

  interface Props {
    open: boolean;
    readingId: string;
    prediction: Pick<Prediction, 'id' | 'text'>;
    onsaved?: (result: FollowUpResult) => void;
  }
  let { open = $bindable(false), readingId, prediction, onsaved }: Props = $props();

  const OUTCOMES: readonly FollowUpOutcome[] = ['happened', 'partly', 'did_not', 'unclear'];
  const uid = $props.id();

  let outcome = $state<FollowUpOutcome | null>(null);
  let text = $state('');
  let rating = $state<number | null>(null);
  let missing = $state(false);
  let saving = $state(false);
  let error = $state<unknown>(undefined);

  // A fresh form each time it opens.
  $effect(() => {
    if (open) {
      outcome = null;
      text = '';
      rating = null;
      missing = false;
      error = undefined;
    }
  });

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (!outcome) {
      missing = true;
      document.getElementById(`fu-${uid}-${OUTCOMES[0]}`)?.focus();
      return;
    }
    saving = true;
    error = undefined;
    try {
      const result = await call('POST /api/readings/:id/followups', {
        params: { id: readingId },
        body: { prediction_id: prediction.id, outcome, text: text.trim(), rating },
      });
      toasts.show(t('llm.followup.saved'), { tone: 'success' });
      open = false;
      onsaved?.(result);
    } catch (err) {
      error = err;
    } finally {
      saving = false;
    }
  }
</script>

<Dialog bind:open title={t('llm.followup.title')} description={t('llm.followup.intro')}>
  <form id="fu-{uid}" class="stack" onsubmit={save} novalidate>
    <blockquote class="prediction">{prediction.text}</blockquote>
    <Field
      label={t('llm.followup.outcome')}
      as="legend"
      hint={t('judgement.own')}
      error={missing && !outcome ? t('llm.followup.outcomeRequired') : undefined}
    >
      {#snippet children()}
        <div class="outcomes">
          {#each OUTCOMES as o (o)}
            <label class:checked={outcome === o}>
              <input
                id="fu-{uid}-{o}"
                type="radio"
                name="fu-{uid}-outcome"
                value={o}
                checked={outcome === o}
                onchange={() => (outcome = o)}
              />
              <span>{t('llm.outcome', { outcome: o })}</span>
            </label>
          {/each}
        </div>
      {/snippet}
    </Field>
    <TextArea label={t('llm.followup.text')} optional bind:value={text} rows={4} maxlength={200000} />
    <Rating
      value={rating}
      label={t('llm.followup.rating')}
      onchange={(v) => (rating = v)}
    />
    {#if error}<ErrorState {error} compact />{/if}
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t('common.cancel')}</Button>
    <Button variant="primary" type="submit" form="fu-{uid}" loading={saving}>{t('common.save')}</Button>
  {/snippet}
</Dialog>

<style>
  .prediction {
    margin: 0;
    padding: var(--sp-2) var(--sp-3);
    border-inline-start: 3px solid var(--c-accent);
    background: var(--c-accent-soft);
    border-radius: var(--r-sm);
    font-family: var(--font-serif);
  }
  .outcomes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .outcomes label {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-pill);
    cursor: pointer;
  }
  .outcomes label.checked {
    border-color: var(--c-accent);
    background: var(--c-accent-soft);
  }
  .outcomes input {
    accent-color: var(--c-accent);
  }
</style>
