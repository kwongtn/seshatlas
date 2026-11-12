<script lang="ts">
  // What comes before a search (plan 6.5.4): where it runs, that it may heat a phone and drain a battery, and that stopping it loses
  // nothing. The level comes from the estimate (R3): `auto` starts by itself, so it only says so; `run` waits for Run after this
  // warning; `confirm` is the stronger one, which repeats the estimate next to the button, offers narrowing first, and offers the
  // server when it is on. It starts nothing itself: the panel passes what a press does. Arithmetic and mechanics only (P2).
  import type { Estimate } from '@seshatlas/core';
  import Button from '../../components/Button.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import EstimateBox from '../shared/EstimateBox.svelte';

  interface Props {
    estimate: Estimate;
    /** At the `auto` level a button is shown only after a stop or a failure (otherwise it starts by itself). */
    showRun?: boolean;
    /** The last try of this input failed: the button says "Try again". */
    retry?: boolean;
    /** The strong confirmation also offers the server (it is on, and this search is not already there). */
    serverOffer?: boolean;
    setupHref: string;
    questionsHref: string;
    onrun: (confirmed: boolean) => void;
    onserver: () => void;
    /** The warning is for the soft stage (counting the rules of the pack on the windows): its own words for the title, the button and the narrowing. */
    soft?: boolean;
  }
  let {
    estimate,
    showRun = false,
    retry = false,
    serverOffer = false,
    setupHref,
    questionsHref,
    onrun,
    onserver,
    soft = false,
  }: Props = $props();

  const uid = $props.id();
  const strong = $derived(estimate.level === 'confirm');
  const label = $derived(
    retry ? t('rectify.run.retry') : soft ? t('rectify.run.soft.run') : t('rectify.run.run'),
  );
</script>

{#if estimate.level === 'auto'}
  <p class="meta">{soft ? t('rectify.run.soft.auto') : t('rectify.run.auto')}</p>
  {#if showRun}
    <div class="actions">
      <Button onclick={() => onrun(false)}>{label}</Button>
    </div>
  {/if}
{:else}
  <div class="warn" class:strong role="note" aria-labelledby="warn-{uid}" data-level={estimate.level}>
    <p>
      <strong id="warn-{uid}">
        {strong
          ? soft
            ? t('rectify.run.soft.confirm.title')
            : t('rectify.run.confirm.title')
          : soft
            ? t('rectify.run.soft.warn.title')
            : t('rectify.run.warn.title')}
      </strong>
    </p>
    <ul>
      <li>{t(`rectify.run.warn.where.${estimate.runner}`)}</li>
      {#if estimate.runner === 'browser-worker'}<li>{t('rectify.run.warn.battery')}</li>{/if}
      <li>{t('rectify.run.warn.cancel')}</li>
    </ul>
    {#if strong}
      <!-- The estimate again, at the point of decision. -->
      <div id="est-{uid}"><EstimateBox {estimate} /></div>
      <p>{soft ? t('rectify.run.soft.confirm.narrow') : t('rectify.run.confirm.narrow')}</p>
      <ul>
        <li>
          <a href={setupHref}>
            {soft ? t('rectify.run.soft.confirm.toSetup') : t('rectify.run.confirm.toSetup')}
          </a>
        </li>
        <li>
          <a href={questionsHref}>
            {soft ? t('rectify.run.soft.confirm.toQuestions') : t('rectify.run.confirm.toQuestions')}
          </a>
        </li>
      </ul>
    {/if}
    <div class="actions">
      <Button
        variant="primary"
        aria-describedby={strong ? `est-${uid}` : undefined}
        onclick={() => onrun(strong)}
      >
        {strong ? (soft ? t('rectify.run.soft.confirm.go') : t('rectify.run.confirm.go')) : label}
      </Button>
      {#if strong && serverOffer}
        <Button onclick={onserver}>{t('rectify.run.confirm.server')}</Button>
      {/if}
    </div>
  </div>
{/if}

<style>
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .warn {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    color: var(--c-ink);
  }
  /* The stronger one has a heavier edge, not only another tint. */
  .warn.strong {
    border-width: 2px;
    border-inline-start-width: 6px;
    border-color: var(--c-warning);
  }
  ul {
    margin: 0;
    padding-inline-start: 1.25rem;
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
</style>
