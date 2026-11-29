<script lang="ts">
  // The review of a diagram pack before it is installed (CP phase 3, ADR-0134 item 6; SPEC 12.18 "Import and choice"): the credits of the pack
  // (what, licence, author, source, attribution, use), the importer's responsibility sentence, the notes of the P2 lint over the pack's words
  // (listed, never blocking) and, when the pack is refused, its findings. The pack's own words are always TEXT here, never markup, and an
  // address is shown and never followed. The checkbox is the importer's acknowledgement; the screen that holds this panel decides what it enables.
  import type { DiagramImportReview } from '@seshatlas/core';
  import { diagramNameText } from '@seshatlas/core/chartviz';
  import { i18n, t } from '../i18n/index.svelte.js';
  import ScrollRegion from '../methods/ScrollRegion.svelte';
  import { PROVIDER_KEY } from './diagram-provider.js';

  let {
    review,
    acked = $bindable(false),
  }: {
    review: DiagramImportReview;
    /** The importer has read the credits and takes responsibility. */
    acked?: boolean;
  } = $props();

  const summary = $derived(review.ok ? review.summary : null);
</script>

<section class="review" aria-labelledby="dp-review-h">
  {#if summary}
    <h3 id="dp-review-h">{t('settings.dp.review.title')}</h3>
    <p>
      {t('settings.dp.review.pack', {
        name: diagramNameText(summary.name, i18n.locale) ?? summary.id,
        ref: `${summary.id}@${summary.version}`,
        provider: t(PROVIDER_KEY[summary.provider]),
      })}
    </p>
    <p class="meta">{t('settings.dp.review.scope')}</p>
    <ScrollRegion label={t('settings.dp.review.credits')}>
      <table>
        <caption class="visually-hidden">{t('settings.dp.review.credits')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('settings.dp.review.what')}</th>
            <th scope="col">{t('settings.dp.review.licence')}</th>
            <th scope="col">{t('settings.dp.review.author')}</th>
            <th scope="col">{t('settings.dp.review.source')}</th>
            <th scope="col">{t('settings.dp.review.attribution')}</th>
            <th scope="col">{t('settings.dp.review.use')}</th>
          </tr>
        </thead>
        <tbody>
          {#each summary.credits as c, n (n)}
            <tr>
              <th scope="row">{t(`settings.dp.what.${c.what}`)}</th>
              <td>{c.licence}</td>
              <td>{c.author}</td>
              <td>{c.source ?? t('settings.dp.review.notGiven')}</td>
              <td>{c.attribution}</td>
              <td>{t(`settings.dp.use.${c.use}`)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </ScrollRegion>
    <p class="meta">{t('settings.dp.review.sourceNote')}</p>
    {#if !summary.shareable}<p class="notice" role="note">{t('settings.dp.review.personalNote')}</p>{/if}
    {#if review.warnings.length > 0}
      <div class="warnings">
        <h4>{t('settings.dp.review.warnTitle', { count: review.warnings.length })}</h4>
        <p class="meta">{t('settings.dp.review.warnLead')}</p>
        <ul>
          {#each review.warnings as w, n (n)}
            <li>
              {t('settings.dp.review.warn', {
                file: w.file,
                pointer: w.pointer,
                category: t(`settings.dp.p2.${w.category}`),
                word: w.word,
              })}
            </li>
          {/each}
        </ul>
      </div>
    {/if}
    <p class="responsible">{t(review.responsibility)}</p>
    <label class="check">
      <input type="checkbox" bind:checked={acked} />
      <span>{t('settings.dp.review.ack')}</span>
    </label>
  {:else}
    <h3 id="dp-review-h">{t('settings.dp.review.problemsTitle')}</h3>
    <p class="meta">{t('settings.dp.review.problemsLead')}</p>
    <ul class="problems">
      {#each review.problems as p, n (n)}
        <li>{#if p.file}<code>{p.file}</code>: {/if}{p.message}</li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .review {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  h3,
  h4,
  p {
    margin: 0;
  }
  h3 {
    font-size: var(--fs-md);
  }
  h4 {
    font-size: var(--fs-sm);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  table {
    min-width: 36rem;
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  th,
  td {
    padding: var(--sp-2) var(--sp-3);
    border-bottom: 1px solid var(--c-line);
    text-align: start;
    vertical-align: top;
    overflow-wrap: anywhere;
  }
  .notice {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    font-size: var(--fs-sm);
  }
  .warnings,
  ul {
    min-width: 0;
  }
  ul {
    margin: 0;
    padding-inline-start: var(--sp-5);
    font-size: var(--fs-sm);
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
