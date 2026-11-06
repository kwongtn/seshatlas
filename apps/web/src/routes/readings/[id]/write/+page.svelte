<script lang="ts">
  // The person's own interpretation (SPEC §8.6 "Write"), new or `?edit=<id>` for one they wrote.
  // Accepted on save; labelled "Written by you".

  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Page from '#lib/components/Page.svelte';
  import Select from '#lib/components/Select.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import Tabs from '#lib/components/Tabs.svelte';
  import TextArea from '#lib/components/TextArea.svelte';
  import { fieldErrors } from '#lib/errors.js';
  import { t } from '#lib/i18n/index.svelte.js';
  import { LANGUAGES, languageName } from '#lib/llm/labels.js';
  import Markdown from '#lib/llm/Markdown.svelte';
  import { readJson, removeKey, writeJson } from '#lib/storage.js';
  import { toasts } from '#lib/toast.svelte.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const id = $derived(page.params.id ?? '');
  const editId = $derived(page.url.searchParams.get('edit'));
  const detail = resource((signal) => call('GET /api/readings/:id', { params: { id }, signal }));
  const editing = $derived(
    editId
      ? (detail.data?.interpretations.find((i) => i.id === editId && i.channel === 'manual') ??
          null)
      : null,
  );
  const draftKey = $derived(`draft:write:${editId ?? id}`);

  let text = $state('');
  let language = $state<string>('auto');
  let tab = $state<'write' | 'preview'>('write');
  let tried = $state(false);
  let saving = $state(false);
  let error = $state.raw<unknown>(undefined);
  let loaded = false;

  // Start from an unsaved draft, else the text being edited.
  $effect(() => {
    if (loaded || !detail.data) return;
    loaded = true;
    const draft = readJson<string>(draftKey);
    text = draft ?? editing?.body_markdown ?? '';
    if (editing && (LANGUAGES as readonly string[]).includes(editing.language))
      language = editing.language;
  });
  $effect(() => {
    const value = text;
    const key = draftKey;
    if (!loaded) return;
    const timer = setTimeout(() => {
      if (value.trim() && value !== editing?.body_markdown) writeJson(key, value);
      else removeKey(key);
    }, 400);
    return () => clearTimeout(timer);
  });

  const server = $derived(fieldErrors(error));
  const textError = $derived(
    tried && !text.trim() ? t('llm.write.required') : server.get('body_markdown'),
  );

  async function save(e: SubmitEvent) {
    e.preventDefault();
    tried = true;
    if (!text.trim()) {
      tab = 'write';
      return;
    }
    saving = true;
    error = undefined;
    const lang = language !== 'auto' ? { language } : {};
    try {
      if (editing) {
        await call('PATCH /api/interpretations/:id', {
          params: { id: editing.id },
          body: { body_markdown: text, ...lang },
        });
      } else {
        await call('POST /api/readings/:id/interpretations', {
          params: { id },
          body: { channel: 'manual', body_markdown: text, ...lang },
        });
      }
      removeKey(draftKey);
      toasts.show(t('llm.write.saved'), { tone: 'success' });
      await goto(resolve('/readings/[id]', { id }));
    } catch (err) {
      error = err;
    } finally {
      saving = false;
    }
  }
</script>

<Page title={editId ? t('llm.write.editTitle') : t('llm.write.title')} lead={t('llm.write.lead')}>
  {#snippet actions()}
    <Button variant="ghost" icon="undo" href={resolve('/readings/[id]', { id })}>{t('llm.backToReading')}</Button>
  {/snippet}

  {#if detail.error}
    <ErrorState error={detail.error} onretry={detail.retry} />
  {:else if !detail.data}
    <Skeleton lines={6} />
  {:else if editId && !editing}
    <EmptyState title={t('llm.write.notEditable')} body={t('llm.write.notEditableBody')}>
      {#snippet actions()}
        <Button href={resolve('/readings/[id]/write', { id })} icon="edit">{t('llm.actions.write')}</Button>
      {/snippet}
    </EmptyState>
  {:else}
    <form class="stack" onsubmit={save} novalidate>
      <p class="question serif">{detail.data.reading.question.trim() || t('reading.noQuestion')}</p>
      <p><Badge icon="edit">{t('human.badge')}</Badge></p>
      <Tabs
        label={t('llm.write.tabs')}
        tabs={[
          { id: 'write', label: t('llm.write.tabWrite') },
          { id: 'preview', label: t('llm.write.tabPreview') },
        ]}
        bind:selected={tab}
      >
        {#snippet panel(which)}
          {#if which === 'write'}
            <TextArea
              label={t('llm.write.text')}
              hint={t('llm.write.hint')}
              bind:value={text}
              rows={14}
              maxlength={200000}
              error={textError}
            />
          {:else if text.trim()}
            <div class="preview"><Markdown source={text} headingOffset={1} /></div>
          {:else}
            <p class="meta">{t('llm.write.previewEmpty')}</p>
          {/if}
        {/snippet}
      </Tabs>
      <Select
        label={t('llm.paste.language')}
        bind:value={language}
        options={[
          { value: 'auto', label: t('llm.paste.languageAuto') },
          ...LANGUAGES.map((l) => ({ value: l, label: languageName(l) })),
        ]}
      />
      {#if error && !server.size}<ErrorState compact {error} />{/if}
      <div class="cluster">
        <Button variant="primary" type="submit" icon="check" loading={saving}>{t('common.save')}</Button>
        <Button variant="ghost" href={resolve('/readings/[id]', { id })}>{t('common.cancel')}</Button>
      </div>
    </form>
  {/if}
</Page>

<style>
  .question {
    margin: 0;
    font-size: var(--fs-md);
  }
  p {
    margin: 0;
  }
  .preview {
    min-height: 10rem;
    padding: var(--sp-3);
    font-family: var(--font-serif);
  }
</style>
