<script lang="ts">
  // Paste a model's reply back (SPEC §8.6, §10.2). The preview of the trailer runs in the browser with
  // the same pure core functions the server uses; the server parses again on save. A missing or
  // broken trailer never blocks saving: the text is kept exactly as pasted.
  import {
    crossCheckCards,
    detectLanguage,
    extractTrailer,
    ModelId,
    type PredictionDraft,
    ProviderId,
    predictionDrafts,
  } from '@seshatlas/core';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import Chip from '#lib/components/Chip.svelte';
  import Combobox from '#lib/components/Combobox.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Page from '#lib/components/Page.svelte';
  import Select from '#lib/components/Select.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import TextArea from '#lib/components/TextArea.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import { fieldErrors } from '#lib/errors.js';
  import { formatWhen, t } from '#lib/i18n/index.svelte.js';
  import { authorLabel, horizonLabel, LANGUAGES, languageName } from '#lib/llm/labels.js';
  import { recentModels, rememberModel } from '#lib/llm/recent.js';
  import { readJson, removeKey, writeJson } from '#lib/storage.js';
  import { toasts } from '#lib/toast.svelte.js';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const PROVIDERS = ['anthropic', 'openai', 'google', 'mistral', 'local', 'other'];
  const MAX_CHARS = 200_000;

  const id = $derived(page.params.id ?? '');
  const detail = resource((signal) => call('GET /api/readings/:id', { params: { id }, signal }));
  const exports = resource((signal) =>
    call('GET /api/readings/:id/exports', { params: { id }, signal }),
  );

  const recent = recentModels();
  const draftKey = $derived(`draft:paste:${id}`);
  const initial = readJson<string>(`draft:paste:${page.params.id ?? ''}`) ?? '';
  let text = $state(initial);
  let provider = $state(recent.providers[0] ?? '');
  let model = $state(recent.models.find((m) => m.provider === recent.providers[0])?.model ?? '');
  let name = $state('');
  let language = $state<string>('auto');
  let exportChoice = $state<string | undefined>(undefined);
  let tried = $state(false);
  let saving = $state(false);
  let error = $state.raw<unknown>(undefined);

  const providers = [...new Set([...recent.providers, ...PROVIDERS])];
  const models = $derived([
    ...new Set([
      ...recent.models
        .filter((m) => m.provider === provider.trim().toLowerCase())
        .map((m) => m.model),
      ...recent.models.map((m) => m.model),
    ]),
  ]);

  // The export this reply answers: the most recent one, unless the person picks another or none.
  $effect(() => {
    if (exportChoice === undefined && exports.data) exportChoice = exports.data[0]?.id ?? 'none';
  });

  // Parse after a pause in typing; long replies stay responsive. Also keeps the draft.
  let settled = $state(initial);
  $effect(() => {
    const value = text;
    const key = draftKey;
    const timer = setTimeout(() => {
      settled = value;
      if (value.trim()) writeJson(key, value);
      else removeKey(key);
    }, 250);
    return () => clearTimeout(timer);
  });

  const extraction = $derived(settled.trim() ? extractTrailer(settled) : null);
  const structured = $derived(extraction?.structured ?? null);
  const detected = $derived(extraction ? detectLanguage(extraction.body) : null);
  const drafts = $derived.by((): PredictionDraft[] => {
    const d = detail.data;
    if (!structured || !d) return [];
    try {
      return predictionDrafts(structured, { occurred_at: d.reading.occurred_at, tz: d.reading.tz });
    } catch {
      return [];
    }
  });
  const invented = $derived.by(() => {
    const d = detail.data;
    if (!structured || !d) return [];
    const drawn = d.placements.map((p) => ({
      card_ref: p.card_ref,
      canonical: p.card?.canonical,
      names: Object.values(p.card?.name_i18n ?? {}),
    }));
    return crossCheckCards(structured, drawn).invented_cards;
  });

  const cleanProvider = $derived(provider.trim().toLowerCase());
  const cleanModel = $derived(model.trim());
  const server = $derived(fieldErrors(error));
  const errors = $derived({
    text:
      tried && !text.trim()
        ? t('llm.paste.textRequired')
        : text.length > MAX_CHARS
          ? t('llm.paste.textTooLong')
          : server.get('body_markdown'),
    provider:
      tried && !cleanProvider
        ? t('llm.paste.providerRequired')
        : cleanProvider && !ProviderId.safeParse(cleanProvider).success
          ? t('llm.paste.providerInvalid')
          : server.get('author/provider'),
    model:
      tried && !cleanModel
        ? t('llm.paste.modelRequired')
        : cleanModel && !ModelId.safeParse(cleanModel).success
          ? t('llm.paste.modelInvalid')
          : server.get('author/model'),
  });
  const author = $derived(
    cleanProvider && cleanModel
      ? authorLabel({
          type: 'llm',
          provider: cleanProvider,
          model: cleanModel,
          name: name.trim() || cleanModel,
          client_id: null,
        })
      : null,
  );

  async function save(e: SubmitEvent) {
    e.preventDefault();
    tried = true;
    if (errors.text || errors.provider || errors.model) {
      const first = errors.text ? 'paste-text' : errors.provider ? 'paste-provider' : 'paste-model';
      document.querySelector<HTMLElement>(`[data-field="${first}"] .control`)?.focus();
      return;
    }
    saving = true;
    error = undefined;
    try {
      const created = await call('POST /api/readings/:id/interpretations', {
        params: { id },
        body: {
          channel: 'paste',
          body_markdown: text,
          author: {
            provider: cleanProvider,
            model: cleanModel,
            ...(name.trim() ? { name: name.trim() } : {}),
          },
          ...(language !== 'auto' ? { language } : {}),
          export_record_id: exportChoice && exportChoice !== 'none' ? exportChoice : null,
        },
      });
      rememberModel(cleanProvider, cleanModel);
      removeKey(draftKey);
      toasts.show(t('llm.paste.saved', { count: created.predictions.length }), { tone: 'success' });
      await goto(resolve('/readings/[id]', { id }));
    } catch (err) {
      error = err;
    } finally {
      saving = false;
    }
  }
</script>

<Page title={t('llm.paste.title')} lead={t('llm.paste.lead')} help="app:trailer" width="wide">
  {#snippet actions()}
    <Button variant="ghost" icon="undo" href={resolve('/readings/[id]', { id })}>{t('llm.backToReading')}</Button>
  {/snippet}

  {#if detail.error}
    <ErrorState error={detail.error} onretry={detail.retry} />
  {:else if !detail.data}
    <Skeleton lines={6} />
  {:else}
    {@const reading = detail.data.reading}
    <div class="grid">
      <form class="stack" onsubmit={save} novalidate aria-labelledby="paste-form">
        <h2 id="paste-form" class="visually-hidden">{t('llm.paste.formTitle')}</h2>
        <p class="question serif">{reading.question.trim() || t('reading.noQuestion')}</p>
        <div data-field="paste-text">
          <TextArea
            label={t('llm.paste.text')}
            hint={t('llm.paste.textHint')}
            bind:value={text}
            rows={14}
            spellcheck="false"
            error={errors.text}
          />
        </div>
        <div class="row">
          <div data-field="paste-provider">
            <Combobox
              label={t('llm.paste.provider')}
              hint={t('llm.paste.providerHint')}
              items={providers}
              getKey={(p) => p}
              getLabel={(p) => p}
              bind:query={provider}
              showAllWhenEmpty
              onselect={(p) => (provider = p)}
              onfreetext={(p) => (provider = p)}
              error={errors.provider}
            />
          </div>
          <div data-field="paste-model">
            <Combobox
              label={t('llm.paste.model')}
              hint={t('llm.paste.modelHint')}
              items={models}
              getKey={(m) => m}
              getLabel={(m) => m}
              bind:query={model}
              showAllWhenEmpty
              onselect={(m) => (model = m)}
              onfreetext={(m) => (model = m)}
              error={errors.model}
            />
          </div>
        </div>
        <TextInput label={t('llm.paste.name')} hint={t('llm.paste.nameHint')} optional bind:value={name} maxlength={100} />
        <div class="row">
          <Select
            label={t('llm.paste.language')}
            bind:value={language}
            options={[
              { value: 'auto', label: detected && detected !== 'und' ? t('llm.paste.languageAutoFound', { language: languageName(detected) }) : t('llm.paste.languageAuto') },
              ...LANGUAGES.map((l) => ({ value: l, label: languageName(l) })),
            ]}
          />
          {#if exports.error}
            <ErrorState compact error={exports.error} onretry={exports.retry} title={t('llm.paste.exportsFailed')} />
          {:else if !exports.data}
            <Skeleton lines={1} />
          {:else}
            <Select
              label={t('llm.paste.export')}
              hint={t('llm.paste.exportHint')}
              bind:value={exportChoice}
              options={[
                ...exports.data.map((x) => ({
                  value: x.id,
                  label: t('llm.paste.exportOption', {
                    when: formatWhen(x.created_at, reading.tz),
                    variant: t('llm.variant', { variant: x.variant }),
                  }),
                })),
                { value: 'none', label: t('llm.paste.exportNone') },
              ]}
            />
          {/if}
        </div>
        {#if error && !server.size}<ErrorState compact {error} />{/if}
        <div class="cluster">
          <Button variant="primary" type="submit" icon="check" loading={saving}>{t('llm.paste.save')}</Button>
          {#if author}<span class="meta">{t('llm.paste.willBeLabelled', { label: author })}</span>{/if}
        </div>
      </form>

      <section class="found stack" aria-labelledby="paste-found">
        <h2 id="paste-found">{t('llm.paste.found')}</h2>
        <p class="meta">{t('llm.paste.foundLead')}</p>
        {#if !extraction}
          <p class="meta">{t('llm.paste.nothingYet')}</p>
        {:else}
          {#if extraction.trailer_error}
            <div class="note" role="note">
              <Icon name="info" size={16} />
              <div>
                <p>{t('llm.trailer.broken')}</p>
                <details>
                  <summary>{t('llm.trailer.details')}</summary>
                  <p class="meta">{extraction.trailer_error}</p>
                </details>
              </div>
            </div>
          {:else if !structured}
            <p class="note" role="note"><Icon name="info" size={16} /> <span>{t('llm.trailer.none')}</span></p>
          {/if}
          {#if invented.length}
            <p class="note warn" role="alert">
              <Icon name="alert" size={16} />
              <span>{t('llm.invented', { count: invented.length, cards: invented.join(', ') })}</span>
            </p>
          {/if}
          {#if structured}
            {#if structured.summary}
              <div>
                <h3>{t('llm.trailer.summary')}</h3>
                <p>{structured.summary}</p>
              </div>
            {/if}
            {#if structured.themes?.length}
              <div>
                <h3>{t('llm.trailer.themes')}</h3>
                <ul class="chips">
                  {#each structured.themes as theme, i (i)}<li><Chip label={theme} /></li>{/each}
                </ul>
              </div>
            {/if}
            <div>
              <h3>{t('llm.trailer.predictions', { count: drafts.length })}</h3>
              {#if drafts.length}
                <ul class="drafts">
                  {#each drafts as d, i (i)}
                    <li>
                      <p class="serif">{d.text}</p>
                      <p class="meta">
                        {horizonLabel(d.horizon)} ·
                        {t('llm.checkIn', { date: formatWhen(d.check_in_at, reading.tz, { dateStyle: 'medium' }) })}
                      </p>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="meta">{t('llm.trailer.noPredictions')}</p>
              {/if}
            </div>
            {#if structured.questions_for_querent?.length}
              <div>
                <h3>{t('llm.trailer.questions')}</h3>
                <ul>
                  {#each structured.questions_for_querent as q, i (i)}<li>{q}</li>{/each}
                </ul>
              </div>
            {/if}
            {#if structured.flags?.length}
              <div>
                <h3>{t('llm.trailer.flags')}</h3>
                <p class="cluster">
                  {#each structured.flags as f (f)}<Badge tone="warning">{t('llm.flag', { flag: f })}</Badge>{/each}
                </p>
              </div>
            {/if}
          {/if}
        {/if}
      </section>
    </div>
  {/if}
</Page>

<style>
  .grid {
    display: grid;
    gap: var(--sp-6);
    align-items: start;
  }
  @media (min-width: 60rem) {
    .grid {
      grid-template-columns: minmax(0, 3fr) minmax(18rem, 2fr);
    }
    .found {
      position: sticky;
      top: var(--sp-4);
    }
  }
  .row {
    display: grid;
    gap: var(--sp-4);
    grid-template-columns: repeat(auto-fit, minmax(14rem, 1fr));
  }
  .question {
    margin: 0;
    font-size: var(--fs-md);
  }
  h2 {
    margin: 0;
    font-size: var(--fs-lg);
  }
  h3 {
    margin: 0 0 var(--sp-1);
    font-size: var(--fs-base);
  }
  .found p {
    margin: 0;
  }
  .note {
    display: flex;
    gap: var(--sp-2);
    align-items: flex-start;
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-sm);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .note.warn {
    background: var(--c-warning-soft);
  }
  .note :global(svg) {
    flex: none;
    margin-top: 0.15em;
  }
  details summary {
    min-height: var(--tap);
    display: flex;
    align-items: center;
    cursor: pointer;
  }
  .chips,
  .drafts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .drafts {
    flex-direction: column;
  }
  .drafts li {
    padding: var(--sp-2) var(--sp-3);
    border-inline-start: 3px solid var(--c-accent);
    background: var(--c-paper-raised);
    border-radius: var(--r-sm);
  }
</style>
