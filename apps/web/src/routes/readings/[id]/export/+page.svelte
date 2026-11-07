<script lang="ts">
  // Export a context bundle for a model (SPEC §10.1). The preview writes nothing; Copy and Download go
  // through `POST /exports`, which records an ExportRecord (P7), and use exactly the content it returns.
  import {
    type BundleOptions,
    type BundleRender,
    type BundleToggles,
    type BundleVariant,
    defaultTemplateFor,
    type EntityDetail,
    type RedactionProfile,
  } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import Page from '#lib/components/Page.svelte';
  import Segmented from '#lib/components/Segmented.svelte';
  import Select from '#lib/components/Select.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import Switch from '#lib/components/Switch.svelte';
  import TextArea from '#lib/components/TextArea.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import Titled from '#lib/components/Titled.svelte';
  import { formatNumber, formatWhen, t } from '#lib/i18n/index.svelte.js';
  import Composer from '#lib/llm/composer/Composer.svelte';
  import type { Draft } from '#lib/llm/composer/order.js';
  import { blockedEntityIds, profileReason } from '#lib/llm/consent.js';
  import { authorLabel, destinationLabel, isToolCall } from '#lib/llm/labels.js';
  import { entityNames } from '#lib/mentions/names.svelte.js';
  import { settings } from '#lib/settings.svelte.js';
  import { toasts } from '#lib/toast.svelte.js';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  type Flag = Exclude<keyof BundleToggles, 'history'>;
  type Format = 'markdown' | 'markdown_json' | 'json';

  const VARIANTS: readonly BundleVariant[] = ['full', 'minimal', 'continue', 'history'];
  const PROFILES: readonly RedactionProfile[] = ['none', 'pseudonymize', 'strip'];
  const FLAGS: readonly Flag[] = [
    'deck_meanings',
    'spread_meanings',
    'orientation_hints',
    'querent',
    'entities',
    'astro',
    'charts',
  ];
  // Used only where a template leaves a toggle out (SPEC §10.1 defaults).
  const DEFAULTS: Record<Flag, boolean> & { history: number } = {
    deck_meanings: true,
    spread_meanings: true,
    orientation_hints: true,
    querent: true,
    entities: true,
    astro: false,
    charts: false,
    history: 3,
  };

  const id = $derived(page.params.id ?? '');
  const detail = resource((signal) => call('GET /api/readings/:id', { params: { id }, signal }));
  const prompts = resource((signal) => call('GET /api/prompts', { signal }));
  const personal = resource((signal) => call('GET /api/prompts/personal', { signal }));
  const history = resource((signal) =>
    call('GET /api/readings/:id/exports', { params: { id }, signal }),
  );

  // Who this bundle names (querent, reader, mentions) and what each one's consent allows (SPEC §9).
  type Role = 'querent' | 'reader' | 'mentioned';
  const included = resource(async (signal) => {
    const r = detail.data?.reading;
    if (!r) return [];
    const roles = new Map<string, Role>();
    if (r.querent.type === 'entity') roles.set(r.querent.id, 'querent');
    if (r.reader.type === 'entity' && !roles.has(r.reader.id)) roles.set(r.reader.id, 'reader');
    for (const m of r.mentions) if (!roles.has(m)) roles.set(m, 'mentioned');
    return Promise.all(
      [...roles].map(async ([eid, role]) => ({
        id: eid,
        role,
        entity: await call('GET /api/entities/:id', {
          params: { id: eid },
          query: { limit: 1 },
          signal,
        }).catch((): EntityDetail | null => null),
      })),
    );
  });

  let settingsReady = $state(false);
  void settings
    .load()
    .catch(() => {})
    .finally(() => (settingsReady = true));

  let variant = $state<BundleVariant>('full');
  let templateId = $state<string | undefined>(undefined);
  let toggles = $state({ ...DEFAULTS });
  let redaction = $state<RedactionProfile>('none');
  let maxTokens = $state<number | null>(8000);
  let question = $state('');
  let recapId = $state<string | undefined>(undefined);
  let nonce = $state(0);
  // The composer's edits to the template (SPEC §10.3): previewed and exported before they are saved.
  let draft = $state<Draft>({ blocks: [], order_mode: 'category', variables: {} });

  // Newest version of each template.
  const templates = $derived.by(() => {
    const byId = new Map<string, NonNullable<typeof prompts.data>['templates'][number]>();
    for (const tpl of prompts.data?.templates ?? []) {
      const seen = byId.get(tpl.id);
      if (!seen || seen.version < tpl.version) byId.set(tpl.id, tpl);
    }
    return [...byId.values()];
  });
  const interpretations = $derived(detail.data?.interpretations ?? []);

  function applyTemplate(tplId: string) {
    const tpl = templates.find((x) => x.id === tplId);
    templateId = tpl?.id;
    const d = tpl?.default_toggles ?? {};
    const next = { ...DEFAULTS };
    for (const f of FLAGS) if (typeof d[f] === 'boolean') next[f] = d[f];
    if (typeof d.history === 'number')
      next.history = Math.min(20, Math.max(0, Math.trunc(d.history)));
    toggles = next;
    draft = {
      blocks: [...(tpl?.blocks ?? [])],
      order_mode: tpl?.order_mode ?? 'category',
      variables: { ...(tpl?.variables ?? {}) },
    };
  }
  // Your pack changed (a block or template saved, deleted or restored): reload what the composer shows.
  function reloadPrompts() {
    prompts.retry();
    personal.retry();
  }

  // Once the catalog and settings are in: the settings' template, else the first; its defaults.
  let started = $state(false);
  $effect(() => {
    if (started || !settingsReady || !detail.data || (!prompts.data && !prompts.error)) return;
    started = true;
    // Your default from Settings; otherwise the standard template of the reading's method (tarot: the original).
    const preferred =
      settings.current?.bundle_defaults.template_id ??
      defaultTemplateFor(detail.data.reading.method);
    const tpl = templates.find((x) => x.id === preferred) ?? templates[0];
    if (tpl) {
      applyTemplate(tpl.id);
      variant = tpl.default_variant;
    }
    if (settings.current) maxTokens = settings.current.bundle_defaults.max_tokens;
  });
  $effect(() => {
    if (recapId === undefined && interpretations.length) recapId = interpretations.at(-1)?.id;
  });

  const tokensError = $derived(
    maxTokens === null || !Number.isInteger(maxTokens) || maxTokens < 500 || maxTokens > 60000
      ? t('llm.export.maxTokensInvalid')
      : undefined,
  );
  const historyError = $derived(
    !Number.isInteger(toggles.history) || toggles.history < 0 || toggles.history > 20
      ? t('llm.export.historyInvalid')
      : undefined,
  );

  /** The options as the server takes them; null while something is missing or invalid. */
  const body = $derived.by((): BundleOptions | null => {
    if (!detail.data || !started || tokensError || historyError) return null;
    if (variant === 'continue' && !question.trim()) return null;
    if (!draft.blocks.length) return null;
    return {
      variant,
      ...(templateId ? { template_id: templateId } : {}),
      template_draft: {
        blocks: draft.blocks,
        order_mode: draft.order_mode,
        variables: draft.variables,
      },
      toggles: { ...toggles },
      max_tokens: maxTokens ?? undefined,
      redaction_profile: redaction,
      ...(variant === 'continue'
        ? { question: question.trim(), ...(recapId ? { interpretation_id: recapId } : {}) }
        : {}),
    };
  });

  let preview = $state.raw<BundleRender | null>(null);
  let previewError = $state.raw<unknown>(undefined);
  let previewing = $state(false);

  // Debounced live preview; a newer change aborts the request in flight.
  $effect(() => {
    nonce;
    const b = body;
    const rid = id;
    if (!b) return;
    const ctrl = new AbortController();
    previewing = true;
    const timer = setTimeout(async () => {
      try {
        preview = await call('POST /api/readings/:id/bundle-preview', {
          params: { id: rid },
          body: b,
          signal: ctrl.signal,
        });
        previewError = undefined;
      } catch (e) {
        if (!ctrl.signal.aborted) previewError = e;
      } finally {
        if (!ctrl.signal.aborted) previewing = false;
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
      previewing = false;
    };
  });

  let busy = $state<string | null>(null);
  let actionError = $state.raw<unknown>(undefined);
  let fallback = $state<string | null>(null);
  let fallbackEl = $state<HTMLTextAreaElement>();

  function download(content: string, type: string, filename: string) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.hidden = true;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function exportAs(destination: 'clipboard' | 'file', format: Format) {
    const b = body;
    if (!b || busy) return;
    busy = `${destination}:${format}`;
    actionError = undefined;
    fallback = null;
    try {
      const r = await call('POST /api/readings/:id/exports', {
        params: { id },
        body: { ...b, destination, format },
      });
      history.retry();
      if (destination === 'file') {
        download(r.content, r.content_type, r.filename);
        toasts.show(t('llm.export.downloaded'), { tone: 'success' });
        return;
      }
      try {
        await navigator.clipboard.writeText(r.content);
        toasts.show(t('llm.export.copied'), { tone: 'success' });
      } catch {
        // No clipboard here (insecure context, permission): offer the recorded text to copy by hand.
        fallback = r.content;
        await tick();
        fallbackEl?.focus();
        fallbackEl?.select();
      }
    } catch (e) {
      actionError = e;
    } finally {
      busy = null;
    }
  }

  // A refused bundle: who blocks it (ids from the problem), named, each with a way to their consent form.
  const previewBlocked = $derived(blockedEntityIds(previewError));
  const blocked = $derived(previewBlocked.length ? previewBlocked : blockedEntityIds(actionError));
  $effect(() => {
    void entityNames.load(blocked);
  });
  const blockedRows = $derived(
    blocked.map((bid) => {
      const known = included.data?.find((x) => x.id === bid)?.entity;
      return {
        id: bid,
        name: known?.entity.name ?? entityNames.get(bid)?.name ?? '…',
        status: known?.consent.status ?? null,
      };
    }),
  );
  const reason = $derived.by(() => {
    if (!preview) return null;
    const floors = (included.data ?? []).flatMap((x) =>
      x.entity
        ? [
            {
              name: x.entity.entity.name,
              is_client: x.entity.entity.is_client,
              floor: x.entity.consent.redaction_min,
            },
          ]
        : [],
    );
    const r = profileReason(
      preview.redaction_profile,
      redaction,
      settings.current?.redaction_defaults.clipboard,
      floors,
    );
    return r.kind === 'entity'
      ? t(r.client ? 'llm.export.reason.client' : 'llm.export.reason.entity', { name: r.name })
      : t(`llm.export.reason.${r.kind}`);
  });
</script>

{#snippet refusal()}
  <div class="refused" role="alert">
    <p class="refused-title"><Icon name="shield" size={18} /> {t('llm.export.refusedTitle')}</p>
    <p>{t('llm.export.refusedBody')}</p>
    <ul>
      {#each blockedRows as b (b.id)}
        <li>
          <strong>{b.name}</strong>
          {t('llm.export.refusedWhy', { status: b.status ?? 'missing' })}
          <a href="{resolve('/entities/[id]', { id: b.id })}#consent">{t('llm.export.refusedLink', { name: b.name })}</a>
        </li>
      {/each}
    </ul>
    <p class="meta">{t('llm.export.refusedNoOverride')}</p>
  </div>
{/snippet}

<Page
  title={t('llm.export.title')}
  eyebrow={detail.data ? formatWhen(detail.data.reading.occurred_at, detail.data.reading.tz) : undefined}
  lead={t('llm.export.lead')}
  help="app:bundle"
  width="wide"
>
  {#snippet actions()}
    <Button variant="ghost" icon="undo" href={resolve('/readings/[id]', { id })}>{t('llm.backToReading')}</Button>
  {/snippet}

  {#if detail.error}
    <ErrorState error={detail.error} onretry={detail.retry} />
  {:else if !detail.data}
    <Skeleton lines={6} />
  {:else}
    {@const reading = detail.data.reading}
    {#if prompts.error}
      <ErrorState compact error={prompts.error} onretry={prompts.retry} title={t('llm.export.templatesFailed')} />
    {:else if !prompts.data}
      <Skeleton lines={4} />
    {:else}
      <Composer
        catalog={prompts.data}
        personal={personal.data ?? { blocks: [], templates: [] }}
        method={reading.method}
        {templateId}
        bind:draft
        variables={previewError ? null : (preview?.variables ?? null)}
        tokens={preview && body && !previewError ? t('composer.tokens', { estimate: formatNumber(preview.token_estimate), budget: formatNumber(preview.token_budget) }) : undefined}
        defaults={{ toggles: { ...toggles }, variant }}
        onselect={applyTemplate}
        onchanged={reloadPrompts}
        onsaved={(tpl) => {
          templateId = tpl.id;
          reloadPrompts();
        }}
      >
        {#if variant === 'full' || variant === 'continue'}
          <fieldset class="toggles">
            <legend>{t('llm.export.sections')}</legend>
            {#each FLAGS as f (f)}
              <Switch label={t('llm.toggle', { toggle: f })} bind:checked={toggles[f]} />
            {/each}
          </fieldset>
        {/if}
      </Composer>
    {/if}

    <div class="grid">
      <section class="options stack" aria-labelledby="ex-options">
        <h2 id="ex-options">{t('llm.export.options')}</h2>
        <p class="question serif">{reading.question.trim() || t('reading.noQuestion')}</p>

        <div class="stack tight">
          <Segmented
            label={t('llm.export.variant')}
            bind:value={variant}
            options={VARIANTS.map((v) => ({ value: v, label: t('llm.variant', { variant: v }) }))}
          />
          <p class="meta">{t('llm.variantHint', { variant })}</p>
        </div>

        {#if variant === 'continue'}
          <TextArea
            label={t('llm.export.question')}
            hint={t('llm.export.questionHint')}
            bind:value={question}
            rows={3}
            maxlength={2000}
            required
            error={question.trim() ? undefined : t('llm.export.questionRequired')}
          />
          {#if interpretations.length}
            <Select
              label={t('llm.export.recap')}
              bind:value={recapId}
              options={interpretations.map((i) => ({
                value: i.id,
                label: `${authorLabel(i.author)} · ${formatWhen(i.created_at, reading.tz, { dateStyle: 'medium' })}`,
              }))}
            />
          {:else}
            <p class="meta">{t('llm.export.recapNone')}</p>
          {/if}
        {/if}

        {#if variant !== 'minimal'}
          <TextInput
            label={t('llm.export.history')}
            hint={t('llm.export.historyHint')}
            type="number"
            min={0}
            max={20}
            step={1}
            inputmode="numeric"
            bind:value={toggles.history}
            error={historyError}
          />
          <p class="meta">{t('llm.export.historyConsent')}</p>
        {/if}

        <section class="who stack tight" aria-labelledby="ex-who">
          <Titled term="app:reading-roles">
            <h3 id="ex-who">{t('llm.export.who')}</h3>
          </Titled>
          {#if included.loading}
            <Skeleton lines={2} />
          {:else if !included.data?.length}
            <p class="meta">{t('llm.export.whoNone')}</p>
          {:else}
            <ul class="people">
              {#each included.data as x (x.id)}
                <li>
                  <span class="person">
                    <a href={resolve('/entities/[id]', { id: x.id })}>{x.entity?.entity.name ?? entityNames.get(x.id)?.name ?? t('detail.entityGone')}</a>
                    <span class="meta">{t('llm.export.role', { role: x.role })}</span>
                  </span>
                  {#if x.entity}
                    {@const status = x.entity.consent.status}
                    <Badge tone={status === 'granted' ? 'success' : status === 'missing' ? 'warning' : status === 'refused' ? 'danger' : 'neutral'} icon="shield">{t('llm.consent', { status })}</Badge>
                    {#if preview && !previewError && preview.redaction_profile === 'pseudonymize'}
                      <span class="meta">{t('llm.export.appearsAs', { pseudonym: x.entity.entity.pseudonym })}</span>
                    {:else if preview && !previewError && preview.redaction_profile === 'strip'}
                      <span class="meta">{t('llm.export.appearsStripped')}</span>
                    {/if}
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </section>

        <Select
          label={t('llm.export.redaction')}
          help="app:redaction"
          hint={t('llm.export.redactionHint')}
          bind:value={redaction}
          options={PROFILES.map((p) => ({ value: p, label: t('llm.redaction', { profile: p }) }))}
        />
        <TextInput
          label={t('llm.export.maxTokens')}
          help="app:tokens"
          type="number"
          min={500}
          max={60000}
          step={500}
          inputmode="numeric"
          bind:value={maxTokens}
          error={tokensError}
        />
      </section>

      <section class="preview stack" aria-labelledby="ex-preview">
        <h2 id="ex-preview">{t('llm.export.preview')}</h2>
        <p class="private"><Icon name="lock" size={16} /> {t('llm.export.private')}</p>

        <span class="visually-hidden" role="status">{previewing ? t('llm.export.updating') : ''}</span>
        {#if !body}
          <p class="meta">{variant === 'continue' && !question.trim() ? t('llm.export.needsQuestion') : !draft.blocks.length ? t('composer.listEmpty') : t('llm.export.fixOptions')}</p>
        {:else if previewBlocked.length}
          {@render refusal()}
        {:else if previewError}
          <ErrorState compact error={previewError} onretry={() => nonce++} title={t('llm.export.previewFailed')} />
        {:else if !preview}
          <Skeleton lines={8} />
        {/if}

        {#if preview && body && !previewError}
          <div class="facts" class:stale={previewing}>
            <p>
              {t('llm.export.tokens', { estimate: formatNumber(preview.token_estimate), budget: formatNumber(preview.token_budget) })}
              {#if preview.token_estimate > preview.token_budget}<Badge tone="warning">{t('llm.export.overBudget')}</Badge>{/if}
            </p>
            <p>
              {t('llm.export.effectiveRedaction', { profile: t('llm.redaction', { profile: preview.redaction_profile }) })}
              {#if reason}<span class="meta">{reason}</span>{/if}
            </p>
            {#if preview.trimmed.length}
              <p class="notice"><Icon name="info" size={16} /> {t('llm.export.trimmed', { list: preview.trimmed.join(', ') })}</p>
            {/if}
            {#each preview.warnings as w, i (i)}
              <p class="notice warn"><Icon name="alert" size={16} /> {w}</p>
            {/each}
          </div>
          <!-- A scrolling region must take focus so a keyboard can scroll it (WCAG 2.1.1). -->
          <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
          <div class="raw" role="region" aria-labelledby="ex-preview" tabindex="0">
            <pre>{preview.markdown}</pre>
          </div>
        {/if}

        <div class="cluster">
          <Button variant="primary" icon="copy" disabled={!body || previewBlocked.length > 0} loading={busy === 'clipboard:markdown'} onclick={() => exportAs('clipboard', 'markdown')}>
            {t('llm.export.copy')}
          </Button>
          <Button icon="copy" disabled={!body || previewBlocked.length > 0} loading={busy === 'clipboard:markdown_json'} onclick={() => exportAs('clipboard', 'markdown_json')}>
            {t('llm.export.copyJson')}
          </Button>
          <Button variant="ghost" icon="download" disabled={!body || previewBlocked.length > 0} loading={busy === 'file:markdown'} onclick={() => exportAs('file', 'markdown')}>
            {t('llm.export.downloadMd')}
          </Button>
          <Button variant="ghost" icon="download" disabled={!body || previewBlocked.length > 0} loading={busy === 'file:json'} onclick={() => exportAs('file', 'json')}>
            {t('llm.export.downloadJson')}
          </Button>
        </div>
        {#if actionError && blockedEntityIds(actionError).length && !previewBlocked.length}
          {@render refusal()}
        {:else if actionError}
          <ErrorState compact error={actionError} />
        {/if}
        {#if fallback !== null}
          <TextArea
            label={t('llm.export.fallbackLabel')}
            hint={t('llm.export.fallbackHint')}
            value={fallback}
            readonly
            rows={8}
            bind:element={fallbackEl}
          />
        {/if}
      </section>
    </div>

    <section class="history stack" aria-labelledby="ex-history">
      <Titled term="app:export-record">
        <h2 id="ex-history">{t('llm.export.historyTitle')}</h2>
      </Titled>
      {#if history.error}
        <ErrorState compact error={history.error} onretry={history.retry} />
      {:else if !history.data}
        <Skeleton lines={2} />
      {:else if history.data.length === 0}
        <p class="meta">{t('llm.export.historyEmpty')}</p>
      {:else}
        <ul class="records">
          {#each history.data as rec (rec.id)}
            <li>
              <time datetime={rec.created_at}>{formatWhen(rec.created_at, reading.tz)}</time>
              <span>{destinationLabel(rec)}</span>
              {#if !isToolCall(rec)}<span class="meta">{t('llm.variant', { variant: rec.variant })}</span>{/if}
              <span class="meta">{t('llm.export.redactionUsed', { profile: t('llm.redaction', { profile: rec.redaction_profile }) })}</span>
              {#if rec.prompt_ref}<span class="meta">{rec.prompt_ref.template_id}@{rec.prompt_ref.template_version}</span>{/if}
              {#if rec.reading_revision !== null && rec.reading_revision < reading.revision}
                <Badge tone="warning">{t('llm.staleRevision', { n: rec.reading_revision })}</Badge>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>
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
      grid-template-columns: minmax(18rem, 2fr) minmax(0, 3fr);
    }
    .preview {
      position: sticky;
      top: var(--sp-4);
    }
  }
  h2 {
    margin: 0;
    font-size: var(--fs-lg);
  }
  .tight {
    --stack-gap: var(--sp-1);
  }
  .question {
    margin: 0;
    font-size: var(--fs-md);
  }
  .toggles {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    margin: 0;
    padding: 0;
    border: 0;
  }
  .toggles legend {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .private,
  .notice {
    display: flex;
    gap: var(--sp-2);
    align-items: flex-start;
    margin: 0;
    font-size: var(--fs-sm);
  }
  .private {
    color: var(--c-ink-muted);
  }
  .private :global(svg),
  .notice :global(svg) {
    flex: none;
    margin-top: 0.15em;
  }
  .notice {
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-sm);
    background: var(--c-paper-sunken);
  }
  .notice.warn {
    background: var(--c-warning-soft);
  }
  .facts {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    transition: opacity var(--dur-2) var(--ease-out);
  }
  .facts p {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    align-items: center;
    margin: 0;
  }
  .facts.stale {
    opacity: 0.6;
  }
  .raw {
    max-height: 60vh;
    overflow: auto;
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .raw pre {
    margin: 0;
    padding: var(--sp-3);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: var(--fs-sm);
    line-height: var(--lh-snug);
  }
  .history {
    margin-top: var(--sp-7);
  }
  .records {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .records li {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-1) var(--sp-3);
    align-items: center;
    padding: var(--sp-2) 0;
    border-bottom: 1px solid var(--c-line);
  }
  .who h3 {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .people {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .people li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-2);
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  .person {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2);
    margin-inline-end: auto;
  }
  .person a {
    font-family: var(--font-serif);
    font-size: var(--fs-md);
  }
  .refused {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4);
    border: 1px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
  }
  .refused-title {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    font-weight: var(--fw-semibold);
  }
  .refused ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
  }
  .refused li + li {
    margin-top: var(--sp-1);
  }
</style>
