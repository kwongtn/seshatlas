<script lang="ts">
  // A prediction the person adds by hand to an interpretation (`POST /interpretations/:id/predictions`).
  // The check-in date follows from the horizon on the server (horizon end, else 21 days).
  import type { HorizonKind, Prediction } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Segmented from '../components/Segmented.svelte';
  import TextArea from '../components/TextArea.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { fieldErrors } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';

  interface Props {
    open: boolean;
    interpretationId: string;
    onsaved?: (prediction: Prediction) => void;
  }
  let { open = $bindable(false), interpretationId, onsaved }: Props = $props();
  const uid = $props.id();

  let text = $state('');
  let kind = $state<HorizonKind>('open');
  let phrase = $state('');
  let from = $state('');
  let to = $state('');
  let tried = $state(false);
  let saving = $state(false);
  let error = $state<unknown>(undefined);

  $effect(() => {
    if (open) {
      text = '';
      phrase = '';
      from = '';
      to = '';
      kind = 'open';
      tried = false;
      error = undefined;
    }
  });

  const server = $derived(fieldErrors(error));
  const errors = $derived({
    text: tried && !text.trim() ? t('llm.addPrediction.textRequired') : server.get('text'),
    phrase:
      tried && kind === 'relative' && !phrase.trim()
        ? t('llm.addPrediction.phraseRequired')
        : server.get('horizon/relative'),
    to:
      tried && kind === 'absolute' && !from && !to
        ? t('llm.addPrediction.dateRequired')
        : from && to && from > to
          ? t('llm.addPrediction.rangeInvalid')
          : server.get('horizon/to'),
  });

  async function save(e: SubmitEvent) {
    e.preventDefault();
    tried = true;
    if (errors.text || errors.phrase || errors.to) return;
    saving = true;
    error = undefined;
    try {
      const prediction = await call('POST /api/interpretations/:id/predictions', {
        params: { id: interpretationId },
        body: {
          text: text.trim(),
          horizon:
            kind === 'relative'
              ? { kind, relative: phrase.trim() }
              : kind === 'absolute'
                ? { kind, from: from || null, to: to || null }
                : { kind },
        },
      });
      toasts.show(t('llm.addPrediction.saved'), { tone: 'success' });
      open = false;
      onsaved?.(prediction);
    } catch (err) {
      error = err;
    } finally {
      saving = false;
    }
  }
</script>

<Dialog bind:open title={t('llm.addPrediction.title')} description={t('llm.addPrediction.intro')}>
  <form id="ap-{uid}" class="stack" onsubmit={save} novalidate>
    <TextArea label={t('llm.addPrediction.text')} bind:value={text} rows={3} maxlength={2000} error={errors.text} />
    <Segmented
      label={t('llm.addPrediction.when')}
      bind:value={kind}
      options={[
        { value: 'open', label: t('llm.addPrediction.kindOpen') },
        { value: 'relative', label: t('llm.addPrediction.kindRelative') },
        { value: 'absolute', label: t('llm.addPrediction.kindAbsolute') },
      ]}
    />
    {#if kind === 'relative'}
      <TextInput
        label={t('llm.addPrediction.phrase')}
        hint={t('llm.addPrediction.phraseHint')}
        bind:value={phrase}
        maxlength={100}
        error={errors.phrase}
      />
    {:else if kind === 'absolute'}
      <div class="dates">
        <TextInput label={t('llm.addPrediction.from')} type="date" optional bind:value={from} />
        <TextInput label={t('llm.addPrediction.to')} type="date" bind:value={to} error={errors.to} />
      </div>
    {/if}
    {#if error && !server.size}<ErrorState {error} compact />{/if}
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t('common.cancel')}</Button>
    <Button variant="primary" type="submit" form="ap-{uid}" loading={saving}>{t('common.save')}</Button>
  {/snippet}
</Dialog>

<style>
  .dates {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(10rem, 1fr));
  }
</style>
