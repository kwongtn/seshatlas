<script lang="ts">
  // One dated story: a new one (date defaults to today in the person's zone) or an edit.
  import type { CreateStory, EntityStoryView } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { todayIn } from '../browse/calendar.js';
  import Button from '../components/Button.svelte';
  import TagInput from '../components/TagInput.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage, fieldErrors } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import MentionText from '../mentions/MentionText.svelte';

  interface Props {
    story?: EntityStoryView | null;
    tz: string;
    submitLabel: string;
    onsave: (body: CreateStory) => Promise<void>;
    oncancel?: (() => void) | undefined;
  }
  let { story = null, tz, submitLabel, onsave, oncancel }: Props = $props();

  let date = $state(untrack(() => story?.date ?? todayIn(tz)));
  let text = $state(untrack(() => story?.text ?? ''));
  let tags = $state(untrack(() => [...(story?.tags ?? [])]));
  let errors = $state.raw(new Map<string, string>());
  let failure = $state.raw<unknown>(null);
  let busy = $state(false);
  let form = $state<HTMLFormElement>();

  async function focusProblem() {
    await tick();
    form?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.focus();
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    const found = new Map<string, string>();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) found.set('date', t('entities.story.dateRequired'));
    if (!text.trim()) found.set('text', t('entities.story.textRequired'));
    errors = found;
    failure = null;
    if (found.size) return focusProblem();
    busy = true;
    try {
      await onsave({ date, text: text.trim(), tags });
      if (!story) {
        text = '';
        tags = [];
      }
    } catch (error) {
      failure = error;
      errors = fieldErrors(error);
      await focusProblem();
    } finally {
      busy = false;
    }
  }
</script>

<form bind:this={form} class="story-form" novalidate onsubmit={submit}>
  <div class="date">
    <TextInput type="date" label={t('entities.story.date')} bind:value={date} error={errors.get('date')} />
  </div>
  <MentionText label={t('entities.story.text')} rows={4} hint={t('entities.story.textHint')} bind:value={text} error={errors.get('text')} />
  <TagInput label={t('entities.story.tags')} bind:tags />
  {#if failure && !errors.size}<p class="error" role="alert" tabindex="-1">{errorMessage(failure)}</p>{/if}
  <div class="cluster">
    <Button type="submit" variant="primary" size="sm" icon="check" loading={busy}>{submitLabel}</Button>
    {#if oncancel}<Button size="sm" variant="ghost" onclick={oncancel}>{t('common.cancel')}</Button>{/if}
  </div>
</form>

<style>
  .story-form {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .date {
    max-width: 14rem;
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
