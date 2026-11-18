<script lang="ts">
  // M9 Professional (docs/handoffs/m9-contracts.md D5, D7, D8): the versions of the consent text. A version is policy, never edited
  // or deleted; a new version is a new row, and a client's consent stays tied to the version they accepted.
  import { tick, untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import Disclosure from '../components/Disclosure.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Page from '../components/Page.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import TextArea from '../components/TextArea.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorCode } from '../errors.js';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';

  // untrack: load() reads settings.current; the page needs the document only for the zone and the switch.
  const prefs = resource(() => untrack(() => settings.load()));
  const texts = resource((signal) =>
    call('GET /api/consent-texts', { signal }).then((r) => r.items),
  );

  let title = $state('');
  let body = $state('');
  let submitted = $state(false);
  let confirming = $state(false);
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let unchanged = $state(false);
  let status = $state('');
  let bodyField = $state<HTMLTextAreaElement>();

  const items = $derived(texts.data ?? []);
  const next = $derived((items[0]?.version ?? 0) + 1);
  const off = $derived(prefs.data !== undefined && !(prefs.data.professional?.enabled ?? false));
  const titleError = $derived(
    submitted && !title.trim() ? t('professionalSettings.ct.form.titleRequired') : undefined,
  );
  const bodyError = $derived(
    unchanged
      ? t('professionalSettings.ct.unchanged')
      : submitted && !body.trim()
        ? t('professionalSettings.ct.form.bodyRequired')
        : undefined,
  );

  async function ask(e: SubmitEvent) {
    e.preventDefault();
    const form = e.currentTarget as HTMLFormElement; // currentTarget is gone after an await
    submitted = true;
    unchanged = false;
    failure = null;
    if (!title.trim() || !body.trim()) {
      await tick(); // aria-invalid is set when the DOM updates
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    confirming = true;
  }

  async function create() {
    confirming = false;
    busy = true;
    failure = null;
    try {
      const made = await call('POST /api/consent-texts', {
        body: { title: title.trim(), body: body.trim() },
      });
      texts.set([made, ...items]);
      title = '';
      body = '';
      submitted = false;
      status = t('professionalSettings.ct.saved', { n: made.version });
      await tick();
      document.getElementById(`ct-${made.id}`)?.focus();
    } catch (e) {
      if (errorCode(e) === 'CONSENT_TEXT_UNCHANGED') {
        unchanged = true;
        await tick();
        bodyField?.focus();
      } else failure = e;
    } finally {
      busy = false;
    }
  }
</script>

<Page title={t('professionalSettings.ct.title')} lead={t('professionalSettings.ct.lead')} width="narrow">
  {#snippet actions()}
    <Button href="{resolve('/settings')}#professional" icon="chevron-left">{t('professionalSettings.ct.back')}</Button>
  {/snippet}

  {#if prefs.loading || texts.loading}
    <Skeleton lines={6} />
  {:else if prefs.error || texts.error}
    <ErrorState
      error={prefs.error ?? texts.error}
      onretry={() => {
        prefs.retry();
        texts.retry();
      }}
    />
  {:else}
    <div class="stack">
      {#if off}
        <p class="note meta">
          {t('professionalSettings.ct.off')}
          <a href="{resolve('/settings')}#professional">{t('professionalSettings.ct.offLink')}</a>
        </p>
      {/if}

      <section class="never surface" aria-labelledby="ct-never-h">
        <h2 id="ct-never-h">{t('professionalSettings.ct.never.title')}</h2>
        <p>{t('professionalSettings.ct.never.body')}</p>
      </section>

      {#if items.length === 0}
        <EmptyState
          icon="file"
          title={t('professionalSettings.ct.emptyTitle')}
          body={t('professionalSettings.ct.emptyBody')}
        />
      {:else}
        <section aria-labelledby="ct-list-h">
          <h2 id="ct-list-h" class="count">{t('professionalSettings.ct.count', { count: items.length })}</h2>
          <ol class="versions" aria-label={t('professionalSettings.ct.list')}>
            {#each items as item, i (item.id)}
              <li class="surface">
                <div class="head">
                  <span class="ver">{t('professionalSettings.ct.version', { n: item.version })}</span>
                  <h3>{item.title}</h3>
                  {#if i === 0}<Badge tone="accent">{t('professionalSettings.ct.latest')}</Badge>{/if}
                </div>
                <p class="meta">
                  {t('professionalSettings.ct.written', { date: formatWhen(item.created_at, settings.current?.tz ?? 'UTC', { dateStyle: 'medium' }) })}
                  ·
                  <span class="hash">{t('professionalSettings.ct.hash', { hash: item.text_hash.slice(0, 8) })}</span>
                </p>
                <Disclosure id="ct-{item.id}" label={t('professionalSettings.ct.show', { n: item.version })}>
                  <div class="text">{item.body}</div>
                  <p class="meta hash">{t('professionalSettings.ct.fullHash', { hash: item.text_hash })}</p>
                </Disclosure>
              </li>
            {/each}
          </ol>
        </section>
      {/if}

      <form class="write surface stack" novalidate onsubmit={ask}>
        <h2>{t('professionalSettings.ct.form.title', { n: next })}</h2>
        <TextInput
          label={t('professionalSettings.ct.form.titleLabel')}
          hint={t('professionalSettings.ct.form.titleHint')}
          error={titleError}
          maxlength={200}
          autocomplete="off"
          bind:value={title}
        />
        <TextArea
          label={t('professionalSettings.ct.form.bodyLabel')}
          hint={t('professionalSettings.ct.form.bodyHint')}
          error={bodyError}
          rows={12}
          maxlength={20000}
          bind:value={body}
          bind:element={bodyField}
          oninput={() => (unchanged = false)}
        />
        {#if failure}<ErrorState error={failure} compact />{/if}
        <div class="cluster">
          <Button type="submit" variant="primary" loading={busy}>
            {t('professionalSettings.ct.form.submit', { n: next })}
          </Button>
        </div>
      </form>
      <p class="visually-hidden" role="status">{status}</p>
    </div>
  {/if}
</Page>

<Dialog bind:open={confirming} title={t('professionalSettings.ct.confirm.title', { n: next })} size="sm">
  {#snippet children()}
    <p>
      {next === 1
        ? t('professionalSettings.ct.confirm.first')
        : t('professionalSettings.ct.confirm.next', { n: next })}
    </p>
  {/snippet}
  {#snippet footer()}
    <Button onclick={() => (confirming = false)}>{t('common.cancel')}</Button>
    <Button variant="primary" onclick={create}>{t('professionalSettings.ct.confirm.save', { n: next })}</Button>
  {/snippet}
</Dialog>

<style>
  .note {
    margin: 0;
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .never {
    padding: var(--sp-4) var(--sp-5);
  }
  .never h2,
  .write h2,
  .count {
    font-size: var(--fs-md);
    font-family: var(--font-serif);
    font-weight: var(--fw-regular);
  }
  .never p {
    margin-top: var(--sp-2);
    max-width: var(--measure);
  }
  .count {
    margin-bottom: var(--sp-3);
    color: var(--c-ink-muted);
  }
  .versions {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .versions li {
    padding: var(--sp-4) var(--sp-5);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
  }
  .ver {
    font-weight: var(--fw-semibold);
    font-variant-numeric: tabular-nums;
  }
  h3 {
    min-width: 0;
    font-size: var(--fs-base);
    font-family: var(--font-sans);
    font-weight: var(--fw-medium);
    overflow-wrap: anywhere;
  }
  .hash {
    font-family: var(--font-mono);
    overflow-wrap: anywhere;
  }
  .text {
    margin: var(--sp-2) 0;
    max-width: var(--measure);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .write {
    padding: var(--sp-5);
  }
</style>
