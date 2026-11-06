<script lang="ts">
  // Create, edit or duplicate one block of the personal prompt pack (SPEC §6.7). The text is saved in the
  // language it was written in: a new block in the interface language, an edited one in its own.
  import type { PersonalBlock } from '@seshatlas/core';
  import { PROMPT_CATEGORIES, resolveI18nEntry } from '@seshatlas/core';
  import { call } from '#lib/api/client.svelte.js';
  import Button from '#lib/components/Button.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Select from '#lib/components/Select.svelte';
  import TextArea from '#lib/components/TextArea.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import { i18n, t } from '#lib/i18n/index.svelte.js';
  import { toasts } from '#lib/toast.svelte.js';
  import type { Category } from './order.js';

  /** What the dialog starts from: one of your blocks (edit), or any block's text (duplicate). */
  export interface Seed {
    mode: 'new' | 'edit' | 'duplicate';
    category: Category;
    title: string;
    body: string;
    /** A duplicate keeps the original's `methods`. */
    methods?: string[];
    /** `edit` only: the block as stored, so other languages are kept. */
    stored?: PersonalBlock;
  }

  interface Props {
    open: boolean;
    seed: Seed;
    onsaved: (block: PersonalBlock) => void;
  }
  let { open = $bindable(false), seed, onsaved }: Props = $props();

  const chain = $derived([i18n.locale, 'en']);
  const lang = $derived(
    seed.stored ? (resolveI18nEntry(seed.stored.body, chain)?.locale ?? i18n.locale) : i18n.locale,
  );
  const langName = $derived(
    new Intl.DisplayNames([i18n.locale], { type: 'language' }).of(lang) ?? lang,
  );

  let category = $state<Category>('persona');
  let title = $state('');
  let body = $state('');
  let busy = $state(false);
  let failure = $state.raw<unknown>(undefined);
  let touched = $state(false);

  // Reset the form each time the dialog opens.
  $effect(() => {
    if (!open) return;
    category = seed.category;
    title = seed.title;
    body = seed.body;
    failure = undefined;
    touched = false;
  });

  const titleError = $derived(
    touched && !title.trim() ? t('composer.blockNameRequired') : undefined,
  );
  const bodyError = $derived(touched && !body.trim() ? t('composer.blockTextRequired') : undefined);

  async function save() {
    touched = true;
    if (!title.trim() || !body.trim() || busy) return;
    busy = true;
    failure = undefined;
    const payload = {
      category,
      title: { ...(seed.stored?.title ?? {}), [lang]: title.trim() },
      body: { ...(seed.stored?.body ?? {}), [lang]: body },
      ...((seed.stored?.methods ?? seed.methods)?.length
        ? { methods: seed.stored?.methods ?? seed.methods }
        : {}),
    };
    try {
      const saved = seed.stored
        ? await call('PUT /api/prompts/personal/blocks/:id', {
            params: { id: seed.stored.id },
            body: payload,
          })
        : await call('POST /api/prompts/personal/blocks', { body: payload });
      toasts.show(t('composer.blockSaved'), { tone: 'success' });
      open = false;
      onsaved(saved);
    } catch (e) {
      failure = e;
    } finally {
      busy = false;
    }
  }
</script>

<Dialog bind:open title={t('composer.blockTitle', { mode: seed.mode })} description={t('composer.blockBody', { language: langName, example: '{{reading.question}}' })} size="lg">
  <form class="stack" onsubmit={(e) => { e.preventDefault(); void save(); }}>
    <Select
      label={t('composer.blockCategory')}
      bind:value={category}
      disabled={seed.mode === 'edit'}
      options={PROMPT_CATEGORIES.map((c) => ({ value: c, label: t('composer.category', { category: c }) }))}
    />
    <TextInput label={t('composer.blockName')} bind:value={title} maxlength={200} required error={titleError} />
    <TextArea label={t('composer.blockText')} bind:value={body} rows={10} maxlength={20000} required error={bodyError} />
    {#if failure}<ErrorState compact error={failure} />{/if}
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t('composer.cancel')}</Button>
    <Button variant="primary" loading={busy} onclick={save}>{t('composer.save')}</Button>
  {/snippet}
</Dialog>
