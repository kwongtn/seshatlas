<script lang="ts">
  // The questions and techniques no runner here can run, each with the plain reason (R4: it knows whether the operator or the person
  // switched the server off, which the engine does not) and the part it needs. Nothing is dropped silently: a part listed here is left
  // out of the result and said so. Names come from the pack in use (pack data, not catalog text). Mechanics only (P2).
  import {
    effectiveLocaleChain,
    type QuestionPack,
    resolveI18n,
    type Unavailable,
  } from '@seshatlas/core';
  import { i18n, t } from '../../i18n/index.svelte.js';
  import { CAPABILITY_KEY } from './panel.js';

  interface Props {
    items: readonly Unavailable[];
    pack: QuestionPack | null;
  }
  let { items, pack }: Props = $props();

  const uid = $props.id();
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  function nameOf(u: Unavailable): string {
    const text =
      u.what === 'question'
        ? pack?.questions.find((q) => q.id === u.id)?.text
        : pack?.techniques.find((x) => x.id === u.id)?.name;
    return (text ? resolveI18n(text, chain) : null) ?? u.id;
  }
</script>

{#if items.length > 0}
  <div class="unavail" role="note" aria-labelledby="unavail-{uid}" data-testid="unavailable-list">
    <p><strong id="unavail-{uid}">{t('rectify.run.unavail.title')}</strong></p>
    <p class="meta">{t('rectify.run.unavail.hint')}</p>
    <ul aria-labelledby="unavail-{uid}">
      {#each items as u (`${u.what}:${u.id}`)}
        <li>
          {t('rectify.run.unavail.row', {
            what: t(`rectify.run.unavail.${u.what}`, { name: nameOf(u) }),
            reason: t(`rectify.run.unavail.reason.${u.reason}`),
            need: t(CAPABILITY_KEY[u.requires]),
          })}
        </li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .unavail {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    color: var(--c-ink);
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  ul {
    margin: 0;
    padding-inline-start: 1.25rem;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
</style>
