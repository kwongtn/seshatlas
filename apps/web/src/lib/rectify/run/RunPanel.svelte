<script lang="ts">
  // The run panel of a case (MRE.3 U3, plan 6.5.4), mounted by the case frame above every step. It reads the run store and shows, in
  // this order of need: the search while it runs (step, bar, time left, Cancel); a reason when nothing can run; the way a search
  // ended without a result; the one-line estimate; the warning before a search (where it runs, battery, stopping loses nothing) at
  // the level the estimate gives, the strong confirmation above 30 s; and, when it applies, the notes on civil-time data, the
  // connection, an out-of-date result, the whole-span offer for a case with no date range, and what cannot run here. It starts
  // nothing by itself except through the store's own `auto` level. Mechanics only: it never says what a result means (P2).
  import { RECTIFY_LIMITS } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import Button from '../../components/Button.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { datedEvents } from '../case/events.js';
  import { useCaseStore } from '../case/store.svelte.js';
  import EstimateBox from '../shared/EstimateBox.svelte';
  import EstimateWarning from './EstimateWarning.svelte';
  import { eventsLine, failureKey, mergeUnavailable } from './panel.js';
  import RunProgress from './RunProgress.svelte';
  import { type RunStatus, type SoftStatus, useRunStore } from './run.svelte.js';
  import UnavailableList from './UnavailableList.svelte';

  const run = useRunStore();
  const cases = useCaseStore();

  const SPAN = RECTIFY_LIMITS.span;
  const setupHref = $derived(resolve('/rectify/[id]/setup', { id: cases.id }));
  const questionsHref = $derived(resolve('/rectify/[id]/questions', { id: cases.id }));

  const status = $derived(run.status);
  const estimate = $derived(run.estimate);
  const failure = $derived(run.failure);
  const blocked = $derived(run.blockedBy);
  // The server is an option only when it is on for the operator and the person and answered the capabilities.
  const serverOn = $derived(
    run.capabilities?.compute.server.available === true && run.serverOff === null,
  );
  const unavailable = $derived(
    mergeUnavailable(run.unavailable, run.resultCurrent ? (run.result?.unavailable ?? []) : []),
  );

  // The soft stage (MRE.6 SW) is counted after the search, on the windows it left; it has its own estimate, warning and progress.
  const softStatus = $derived(run.softStatus);
  const softEstimate = $derived(run.softEstimate);
  const softFailure = $derived(run.softFailure);
  const softShown = $derived(softStatus !== 'off' && softStatus !== 'waiting');

  // The one line on the life events (MRE.6 B2): how many were entered, and what ranks the windows with them, or why nothing does.
  const events = $derived.by(() => {
    const pack = run.pack;
    const c = cases.case;
    if (!pack || !c) return null;
    const line = eventsLine({
      events: datedEvents(c.answers, pack, c.settings.ignored_answers).length,
      soft: c.settings.soft,
      pack,
      plan: run.plan,
    });
    return {
      key: line.key,
      values: {
        n: line.n ?? 0,
        m: line.m ?? 0,
        k: line.k ?? 0,
        reason: line.reason ? t(line.reason) : '',
      },
    };
  });

  // A stopped search does not start again by itself at the `auto` level, so Run is shown for it.
  let cancelled = $state(false);
  $effect(() => {
    if (run.status === 'running') cancelled = false;
  });
  function cancel() {
    cancelled = true;
    run.cancel();
  }

  function wholeSpan() {
    cases.patchSettings({ range: { from: SPAN.from, to: SPAN.to, entered_as: 'solar' } });
  }

  // The status line says that a search of any length started and how it ended; a short `auto` search stays quiet, because it runs
  // at every answer. A failure is announced by its own alert. The soft count is told the same way.
  let announce = $state('');
  let before: RunStatus | null = null;
  let loud = false;
  $effect(() => {
    const s = run.status;
    untrack(() => {
      if (s === 'running') {
        loud = run.level !== 'auto';
        if (loud) announce = t('rectify.run.live.running');
      } else if (before === 'running' && loud) {
        announce =
          s === 'done'
            ? t('rectify.run.live.done')
            : s === 'failed'
              ? ''
              : t('rectify.run.live.stopped');
      }
      before = s;
    });
  });
  let softBefore: SoftStatus | null = null;
  let softLoud = false;
  $effect(() => {
    const s = run.softStatus;
    untrack(() => {
      if (s === 'running') {
        softLoud = run.softLevel !== 'auto';
        if (softLoud) announce = t('rectify.run.soft.live.running');
      } else if (softBefore === 'running' && softLoud) {
        announce =
          s === 'done'
            ? t('rectify.run.soft.live.done')
            : s === 'failed'
              ? ''
              : t('rectify.run.soft.live.stopped');
      }
      softBefore = s;
    });
  });
</script>

<section class="run" aria-label={t('rectify.run.region')} data-run-panel data-status={status}>
  <!-- A live region without a role: the frame already has one status (Saved), and e2e names it by role. -->
  <p class="visually-hidden" aria-live="polite" aria-atomic="true" data-run-live>{announce}</p>

  {#if status === 'running'}
    <RunProgress
      progress={run.progress}
      remainingMs={run.remainingMs}
      runner={run.runner}
      oncancel={cancel}
    />
  {:else}
    {#if blocked}
      <div class="note" role="note">
        <p>{t(`rectify.run.blocked.${blocked}`, { from: SPAN.from, to: SPAN.to })}</p>
        {#if blocked === 'range_out_of_span' || blocked === 'too_many_variants'}
          <a href={setupHref}>{t('rectify.run.setup')}</a>
        {:else if blocked !== 'unsaved'}
          <div><Button onclick={() => run.retry()}>{t('rectify.run.retry')}</Button></div>
        {/if}
      </div>
    {/if}

    {#if failure}
      <div class="note fail" role="alert">
        <p><strong>{t('rectify.run.fail.title')}</strong></p>
        <p>{t(failureKey(failure))}</p>
        <p>{t('rectify.run.fail.kept')}</p>
        {#if failure.runner === 'server' && run.runner !== 'browser-worker'}
          <div><Button onclick={() => run.use('browser-worker')}>{t('rectify.run.fail.useBrowser')}</Button></div>
        {:else if failure.runner === 'browser-worker' && run.runner !== 'server' && serverOn}
          <div><Button onclick={() => run.use('server')}>{t('rectify.run.fail.useServer')}</Button></div>
        {/if}
      </div>
    {/if}

    {#if !blocked}
      {#if estimate}
        <EstimateBox {estimate} busy={status === 'preparing'} />
        {#if status === 'done'}
          <p class="meta">{t('rectify.run.done', { where: t(`rectify.run.where.${run.ranOn ?? estimate.runner}`) })}</p>
        {:else if status !== 'preparing'}
          {#if run.result && !run.resultCurrent}<p class="meta">{t('rectify.run.earlier')}</p>{/if}
          <EstimateWarning
            {estimate}
            showRun={cancelled || status === 'failed'}
            retry={failure !== null}
            serverOffer={serverOn && estimate.runner !== 'server'}
            {setupHref}
            {questionsHref}
            onrun={(confirmed) => void run.run({ confirmed })}
            onserver={() => run.use('server')}
          />
        {/if}
      {:else if status === 'preparing'}
        <p class="meta" aria-busy="true">{t('rectify.run.preparing')}</p>
      {/if}

      {#if estimate?.notes.includes('no_range')}
        <div class="note" role="note">
          <p>{t('rectify.run.span.line', { from: SPAN.from, to: SPAN.to })}</p>
          <div>
            <Button onclick={wholeSpan}>
              {t('rectify.run.span.button', { from: SPAN.from, to: SPAN.to })}
            </Button>
          </div>
        </div>
      {/if}
    {/if}

  {/if}

  {#if events}<p class="meta" data-run-events>{t(events.key, events.values)}</p>{/if}

  {#if softShown}
    <div class="soft" data-soft-status={softStatus}>
      {#if softStatus === 'running'}
        <RunProgress
          soft
          progress={run.progress}
          remainingMs={run.remainingMs}
          runner={softEstimate?.runner ?? null}
          oncancel={() => run.cancel()}
        />
      {:else if softStatus === 'none'}
        <p class="meta">{t('rectify.run.soft.none')}</p>
      {:else if softStatus === 'preparing'}
        <p class="meta" aria-busy="true">{t('rectify.run.soft.preparing')}</p>
      {:else if softEstimate}
        <p class="meta"><strong>{t('rectify.run.soft.title')}</strong></p>
        {#if softFailure}
          <div class="note fail" role="alert">
            <p><strong>{t('rectify.run.soft.fail.title')}</strong></p>
            <p>{t(failureKey(softFailure))}</p>
            <p>{t('rectify.run.soft.fail.kept')}</p>
          </div>
        {/if}
        <EstimateBox estimate={softEstimate} />
        {#if softStatus === 'done'}
          <p class="meta">
            {t('rectify.run.soft.done', { where: t(`rectify.run.where.${softEstimate.runner}`) })}
          </p>
        {:else}
          {#if run.softResult && !run.softCurrent}<p class="meta">{t('rectify.run.soft.earlier')}</p>{/if}
          <EstimateWarning
            soft
            estimate={softEstimate}
            showRun={run.softCancelled || softStatus === 'failed'}
            retry={softFailure !== null}
            serverOffer={serverOn && softEstimate.runner !== 'server'}
            {setupHref}
            {questionsHref}
            onrun={(confirmed) => void run.runSoft({ confirmed })}
            onserver={() => run.use('server')}
          />
        {/if}
      {/if}
    </div>
  {/if}

  {#if run.offline}
    <div class="note" role="note">
      <p>{t('rectify.run.offline')}</p>
      <div><Button onclick={() => run.retry()}>{t('rectify.run.retry')}</Button></div>
    </div>
  {/if}
  {#if run.tzDiffers}<p class="note" role="note">{t('rectify.run.tzDiffers')}</p>{/if}
  {#each run.stale as reason (reason)}
    <p class="note" role="note">{t(`rectify.run.stale.${reason}`)}</p>
  {/each}
  <UnavailableList items={unavailable} pack={run.pack} />
</section>

<style>
  .run {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  .soft {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .note {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    color: var(--c-ink);
  }
  /* A search that ended without a result: a heavier edge, so it is not told by colour alone. */
  .fail {
    border-width: 2px;
    border-inline-start-width: 6px;
    border-color: var(--c-warning);
  }
</style>
