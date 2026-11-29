<script lang="ts">
  // Add, replace and delete a set of a person's own day-sign pictures (CP phase 3, T1; docs/GLYPH-SETS.md "Installing a set by upload"), in
  // the glyph choice of the Mesoamerican chart settings. Administrators only: the server refuses anyone else, and this hides it. Two steps:
  // the zip is reviewed first (nothing is written; the credits and the findings are shown as text), then installed with the importer's
  // acknowledgement. An id that is installed already is replaced only after a plain confirm. The pictures are for this page only and never
  // enter a saved file. It sits inside the chart settings form, so it has no form of its own.
  import { type GlyphReview, isAppError } from '@seshatlas/core';
  import { call, isAdmin } from '../api/client.svelte.js';
  import { glyphSets } from '../charts/glyph-sets.svelte.js';
  import Button from '../components/Button.svelte';
  import Disclosure from '../components/Disclosure.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';

  const uid = $props.id();
  let input = $state<HTMLInputElement>();
  let file = $state.raw<File | null>(null);
  let review = $state.raw<GlyphReview | null>(null);
  let acked = $state(false);
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let askReplace = $state(false);
  /** The set whose Delete was pressed and waits for its confirm. */
  let askDelete = $state<string | null>(null);

  const own = $derived(glyphSets.items ?? []);
  const nameOf = (id: string) => own.find((s) => s.id === id)?.name ?? id;
  const sizeText = (r: GlyphReview) =>
    t('settings.glyphUp.sizeValue', {
      files: r.files,
      bytes: new Intl.NumberFormat(i18n.locale).format(r.bytes),
    });
  // The findings of a refused install are the server's own (fixed sentences, never what a file says).
  const findings = $derived(
    isAppError(failure) && failure.code === 'VALIDATION_FAILED'
      ? failure.errors.filter((d) => d.code !== 'GLYPH_SET_EXISTS')
      : [],
  );

  function choose() {
    file = input?.files?.[0] ?? null;
    review = null;
    acked = false;
    failure = null;
    askReplace = false;
  }

  async function check() {
    if (!file) {
      input?.focus();
      return;
    }
    busy = true;
    failure = null;
    askReplace = false;
    try {
      review = await call('POST /api/glyph-sets/validate', { body: { file } });
      acked = false;
    } catch (e) {
      review = null;
      failure = e;
    } finally {
      busy = false;
    }
  }

  async function install(replace = false) {
    // The one condition for the button and for the call: a set with findings never goes, and nothing goes unacknowledged.
    if (!file || !review?.ok || !acked) return;
    busy = true;
    failure = null;
    try {
      const r = await call('POST /api/glyph-sets', {
        body: { file, ack: 'true', ...(replace && { replace: 'true' as const }) },
      });
      toasts.show(
        t(r.replaced ? 'settings.glyphUp.replaced' : 'settings.glyphUp.installed', {
          name: review.name ?? r.id,
        }),
        { tone: 'success' },
      );
      file = null;
      review = null;
      acked = false;
      askReplace = false;
      if (input) input.value = '';
      await glyphSets.load(true).catch(() => {});
    } catch (e) {
      if (isAppError(e) && e.errors.some((d) => d.code === 'GLYPH_SET_EXISTS')) askReplace = true;
      else failure = e;
    } finally {
      busy = false;
    }
  }

  async function remove(id: string) {
    busy = true;
    failure = null;
    const name = nameOf(id);
    try {
      await call('DELETE /api/glyph-sets/:id', { params: { id } });
      toasts.show(t('settings.glyphUp.deleted', { name }), { tone: 'success' });
      askDelete = null;
      await glyphSets.load(true).catch(() => {});
    } catch (e) {
      failure = e;
    } finally {
      busy = false;
    }
  }
</script>

{#if isAdmin()}
  <div class="up">
    <Disclosure id="{uid}-h" label={t('settings.glyphUp.title')}>
      <div class="body" role="group" aria-labelledby="{uid}-h">
        <p class="meta">{t('settings.glyphUp.lead')}</p>
        <label class="file">
          <span>{t('settings.glyphUp.file')}</span>
          <input
            bind:this={input}
            class="control"
            type="file"
            accept=".zip,application/zip"
            onchange={choose}
          />
        </label>
        <div class="cluster">
          <Button loading={busy} onclick={check}>{t('settings.glyphUp.review')}</Button>
        </div>

        {#if review}
          <div class="box" role="group" aria-label={t('settings.glyphUp.review')}>
            <dl>
              {#if review.id}<dt>{t('settings.glyphUp.id')}</dt><dd><code>{review.id}</code></dd>{/if}
              {#if review.name}<dt>{t('settings.glyphUp.name')}</dt><dd>{review.name}</dd>{/if}
              {#if review.licence}<dt>{t('settings.glyphUp.licence')}</dt><dd>{review.licence}</dd>{/if}
              {#if review.attribution}<dt>{t('settings.glyphUp.attribution')}</dt><dd>{review.attribution}</dd>{/if}
              {#if review.source}<dt>{t('settings.glyphUp.source')}</dt><dd>{review.source}</dd>{/if}
              <dt>{t('settings.glyphUp.size')}</dt>
              <dd>{sizeText(review)}</dd>
            </dl>
            {#if review.ok}
              <p class="responsible">{t('diagrams.import.responsible')}</p>
              <label class="check">
                <input type="checkbox" bind:checked={acked} />
                <span>{t('settings.dp.review.ack')}</span>
              </label>
              <div class="cluster">
                <Button variant="primary" loading={busy} disabled={!acked} onclick={() => install()}>
                  {t('settings.glyphUp.install')}
                </Button>
              </div>
            {:else}
              <h4>{t('settings.glyphUp.findings')}</h4>
              <p class="meta">{t('settings.glyphUp.findingsLead')}</p>
              <ul>
                {#each review.findings as f, n (n)}
                  <li>{#if f.file}<code>{f.file}</code>: {/if}{f.detail}</li>
                {/each}
              </ul>
            {/if}
          </div>
        {/if}

        {#if askReplace && review}
          <div class="box" role="alert">
            <p>{t('settings.glyphUp.exists', { id: review.id ?? '' })}</p>
            <div class="cluster">
              <Button variant="primary" loading={busy} onclick={() => install(true)}>{t('settings.glyphUp.replace')}</Button>
              <Button onclick={() => (askReplace = false)}>{t('settings.glyphUp.keep')}</Button>
            </div>
          </div>
        {/if}

        {#if findings.length > 0}
          <div class="box" role="alert">
            <h4>{t('settings.glyphUp.findings')}</h4>
            <ul>
              {#each findings as d, n (n)}
                <li>{#if d.file}<code>{d.file}</code>: {/if}{d.detail}</li>
              {/each}
            </ul>
          </div>
        {:else if failure}
          <ErrorState error={failure} compact />
        {/if}

        <h4>{t('settings.glyphUp.own')}</h4>
        {#if own.length === 0}
          <p class="meta">{t('settings.glyphUp.none')}</p>
        {:else}
          <ul class="sets">
            {#each own as s (s.id)}
              <li>
                <span class="name">{s.name} <code>{s.id}</code></span>
                {#if askDelete === s.id}
                  <p class="meta">{t('settings.glyphUp.deleteConfirm', { name: s.name })}</p>
                  <span class="cluster">
                    <Button variant="danger" size="sm" loading={busy} onclick={() => remove(s.id)}>{t('settings.glyphUp.deleteYes')}</Button>
                    <Button size="sm" onclick={() => (askDelete = null)}>{t('settings.glyphUp.deleteNo')}</Button>
                  </span>
                {:else}
                  <Button
                    size="sm"
                    aria-label={t('settings.glyphUp.deleteLabel', { name: s.name })}
                    onclick={() => (askDelete = s.id)}
                  >
                    {t('settings.glyphUp.delete')}
                  </Button>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </div>
    </Disclosure>
  </div>
{/if}

<style>
  .up {
    min-width: 0;
  }
  .body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    padding-block: var(--sp-2);
  }
  h4,
  p {
    margin: 0;
  }
  h4 {
    font-size: var(--fs-sm);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .file {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    min-width: 0;
  }
  .box {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  dl {
    display: grid;
    grid-template-columns: max-content minmax(0, 1fr);
    gap: var(--sp-1) var(--sp-4);
    margin: 0;
    font-size: var(--fs-sm);
  }
  dt {
    color: var(--c-ink-muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .sets {
    padding: 0;
    list-style: none;
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .sets li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2) var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
  }
  .sets li + li {
    border-top: 1px solid var(--c-line);
  }
  .name {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  code {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  .responsible {
    font-weight: var(--fw-medium);
  }
  .check {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--tap);
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    flex: none;
  }
</style>
