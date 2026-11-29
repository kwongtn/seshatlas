<script lang="ts">
  // Pack zip upload: size guard here, full validation on the server (nothing installs unless all of
  // it passes). A conflict with an installed pack is answered with replace or rename and resent.
  // A diagram pack (CP phase 3, SPEC 12.18) is reviewed first: the zip is sent to the validate route when it is chosen, and a pack that is one
  // shows its credits and the importer's responsibility; the import is sent with `ack=true` only after the box is ticked, and never while the
  // pack is refused. Any other zip takes the plain flow below, with no extra step; so does a zip whose review could not be had, or that holds a
  // diagram pack beside other packs (the server still requires the acknowledgement of a diagram pack, and the answer says to import it alone).
  import {
    type DiagramImportReview,
    isAppError,
    LIMITS,
    type PackImportResult,
  } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import { diagramPacks } from '../charts/diagram-packs.svelte.js';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Field from '../components/Field.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import DiagramReview from './DiagramReview.svelte';
  import PackReport, { issueFromProblem } from './PackReport.svelte';

  interface Props {
    oninstalled?: (result: PackImportResult) => void;
  }
  let { oninstalled }: Props = $props();

  let input = $state<HTMLInputElement>();
  let outcome = $state<HTMLElement>();
  let file = $state.raw<File | null>(null);
  let fileError = $state<string>();
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let result = $state.raw<PackImportResult | null>(null);
  let review = $state.raw<DiagramImportReview | null>(null);
  let checking = $state(false);
  let acked = $state(false);
  let importedDiagram = $state(false);
  let asked = 0;
  let pending: Promise<void> = Promise.resolve();

  const megabytes = (bytes: number) =>
    new Intl.NumberFormat(i18n.locale, {
      style: 'unit',
      unit: 'megabyte',
      maximumFractionDigits: 1,
    }).format(bytes / 2 ** 20);
  const maxSize = $derived(megabytes(LIMITS.pack_zip_bytes));

  // `review.diagram` is the server's own word for "this zip is a diagram pack" (it also holds for one that does not read); without it the zip takes
  // the ordinary flow, exactly as before. A diagram pack that passes (`ok`) is acknowledged, one that does not is refused.
  const diagram = $derived(review?.diagram === true && review.ok);
  const refused = $derived(review?.diagram === true && !review.ok);
  /** The one condition for the button and for the submit: a refused pack never goes, a diagram pack goes with the box ticked. */
  const blocked = $derived(refused || (diagram && !acked));

  function choose() {
    file = input?.files?.[0] ?? null;
    failure = null;
    result = null;
    review = null;
    acked = false;
    importedDiagram = false;
    fileError =
      file && file.size > LIMITS.pack_zip_bytes
        ? t('settings.packs.tooLarge', { size: megabytes(file.size), max: maxSize })
        : undefined;
    asked += 1;
    checking = false;
    if (file && !fileError) pending = check(file, asked);
  }

  /** Asks the server what the zip is. An answer for a file that is no longer the chosen one is dropped; a failed ask leaves the plain flow. */
  async function check(f: File, mine: number) {
    checking = true;
    try {
      const r = await call('POST /api/chart-diagrams/validate', { body: { file: f } });
      if (mine === asked) review = r;
    } catch {
      // No review: the import itself still checks everything (and asks for the acknowledgement of a diagram pack).
    } finally {
      if (mine === asked) checking = false;
    }
  }

  async function submit(onConflict?: 'replace' | 'rename') {
    if (!file) fileError = t('settings.packs.chooseFile');
    if (!file || fileError) {
      input?.focus();
      return;
    }
    await pending; // a review that is still running decides first
    if (blocked) return;
    busy = true;
    failure = null;
    result = null;
    try {
      result = await call('POST /api/packs/import', {
        body: {
          file,
          ...(onConflict && { on_conflict: onConflict }),
          ...(diagram && { ack: 'true' as const }),
        },
      });
      toasts.show(t('settings.packs.done', { count: result.installed.length }), {
        tone: 'success',
      });
      importedDiagram = diagram;
      diagramPacks.reset();
      oninstalled?.(result);
      file = null;
      review = null;
      acked = false;
      if (input) input.value = '';
    } catch (e) {
      failure = e;
    } finally {
      busy = false;
    }
    await tick();
    outcome?.focus();
  }

  const code = $derived(isAppError(failure) ? failure.code : undefined);
  const problemIssues = $derived(
    isAppError(failure) && failure.code === 'PACK_INVALID'
      ? failure.errors.map(issueFromProblem)
      : [],
  );
</script>

<form
  class="stack"
  novalidate
  onsubmit={(e) => {
    e.preventDefault();
    void submit();
  }}
>
  <Field label={t('settings.packs.file')} hint={t('settings.packs.fileHint', { max: maxSize })} error={fileError}>
    {#snippet children({ id, describedby, invalid })}
      <input
        bind:this={input}
        class="control"
        {id}
        type="file"
        accept=".zip,application/zip"
        aria-describedby={describedby}
        aria-invalid={invalid || undefined}
        onchange={choose}
      />
    {/snippet}
  </Field>
  {#if checking}<p class="meta" role="status">{t('settings.dp.review.checking')}</p>{/if}
  {#if review && (diagram || refused)}<DiagramReview {review} bind:acked />{/if}
  <div class="cluster">
    <Button type="submit" variant="primary" icon="upload" loading={busy} disabled={blocked}>{t('settings.packs.submit')}</Button>
  </div>
</form>

<div class="outcome" bind:this={outcome} tabindex="-1">
  {#if result}
    <div class="box ok">
      <h3>{t('settings.packs.installedTitle', { count: result.installed.length })}</h3>
      <ul class="installed">
        {#each result.installed as p (p.ref)}
          <li><span class="serif">{p.name}</span> <code>{p.ref}</code> <span class="meta">{t(`settings.packs.kindOne.${p.kind}`)}</span></li>
        {/each}
      </ul>
      {#if importedDiagram}<p>{t('settings.dp.review.after')}</p>{/if}
      {#if result.warnings.length}
        <h3>{t('settings.packs.warningsTitle')}</h3>
        <PackReport issues={result.warnings} />
      {/if}
    </div>
  {:else if code === 'PACK_INVALID'}
    <div class="box bad" role="alert">
      <h3>{t('settings.packs.invalidTitle')}</h3>
      <p>{t('settings.packs.invalidLead')}</p>
    </div>
    <PackReport issues={problemIssues} />
  {:else if code === 'PACK_CONFLICT' && isAppError(failure)}
    <div class="box warn" role="alert">
      <h3>{t('settings.packs.conflictTitle')}</h3>
      <ul class="conflicts">
        {#each failure.errors as d, n (n)}
          <li>{d.detail}{#if d.file} <code>{d.file}</code>{/if}</li>
        {/each}
      </ul>
      <p>{t('settings.packs.conflictLead')}</p>
      <div class="choices">
        <div class="choice">
          <Button loading={busy} onclick={() => submit('replace')}>{t('settings.packs.replace')}</Button>
          <p class="meta">{t('settings.packs.replaceHint')}</p>
        </div>
        {#if !diagram}
          <div class="choice">
            <Button loading={busy} onclick={() => submit('rename')}>{t('settings.packs.rename')}</Button>
            <p class="meta">{t('settings.packs.renameHint')}</p>
          </div>
        {/if}
      </div>
    </div>
  {:else if code === 'DIAGRAM_ACK_REQUIRED'}
    <p class="box warn" role="alert">{t('settings.dp.review.alone')}</p>
  {:else if code === 'PACK_ALREADY_INSTALLED' || code === 'UNSUPPORTED_MEDIA_TYPE'}
    <p class="box warn" role="alert">{t(code === 'PACK_ALREADY_INSTALLED' ? 'settings.packs.already' : 'settings.packs.notZip')}</p>
  {:else if failure}
    <ErrorState error={failure} compact />
  {/if}
</div>

<style>
  .outcome {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .outcome:focus {
    outline: none;
  }
  .box {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .ok {
    border-color: color-mix(in srgb, var(--c-success) 40%, transparent);
    background: var(--c-success-soft);
  }
  .bad {
    border-color: color-mix(in srgb, var(--c-danger) 35%, transparent);
    background: var(--c-danger-soft);
  }
  .warn {
    border-color: color-mix(in srgb, var(--c-warning) 40%, transparent);
    background: var(--c-warning-soft);
  }
  h3 {
    font-size: var(--fs-md);
  }
  ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
  }
  code {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .choices {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
    gap: var(--sp-3);
  }
  .choice {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-1);
  }
</style>
