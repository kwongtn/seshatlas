<script lang="ts">
  // The Candidates screen of a case (plan 6.7 and 8, MRE.3 U5): the windows the last search left, how narrow they are, the answers that
  // cannot all be true together, what would settle it, a choice of one window (saved as the case's selection), a compare of two or three
  // windows, the soft evidence when it is on, and Adopt. It runs nothing: the run store (the case layout's run panel) does. Everything
  // here is arithmetic and wording of what was counted (P2); no line says what a time implies.
  import { effectiveLocaleChain, resolveI18n, type TimeWindow } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import Button from '../../components/Button.svelte';
  import EmptyState from '../../components/EmptyState.svelte';
  import ErrorState from '../../components/ErrorState.svelte';
  import Page from '../../components/Page.svelte';
  import Segmented from '../../components/Segmented.svelte';
  import Skeleton from '../../components/Skeleton.svelte';
  import { formatNumber, i18n, loadArea, t } from '../../i18n/index.svelte.js';
  import { readJson, writeJson } from '../../storage.js';
  import AdoptDialog from '../adopt/AdoptDialog.svelte';
  import AdoptRestore from '../adopt/AdoptRestore.svelte';
  import { type CaseStore, useCaseStore } from '../case/store.svelte.js';
  import ChartCompare from '../compare/ChartCompare.svelte';
  import { COMPARE_MAX } from '../compare/model.js';
  import { type RunStore, useRunStore } from '../run/run.svelte.js';
  import Meter from '../shared/Meter.svelte';
  import SoftPanel from '../soft/SoftPanel.svelte';
  import { CAPABILITY_KEY, hasCounts } from '../soft/soft.js';
  import ConflictList from './ConflictList.svelte';
  import {
    answerLabel,
    durationParts,
    isSelected,
    SHOWN_FIRST,
    selectionOf,
    spanText,
    spread,
  } from './candidates.js';
  import {
    datedEvents,
    ruleGroups,
    type Sort,
    sortWindows,
    standing,
    withSupport,
  } from './support.js';
  import WindowRow from './WindowRow.svelte';

  interface Props {
    /** The `[id]` layout provides both; a test passes them. */
    store?: CaseStore;
    run?: Pick<RunStore, 'result' | 'resultCurrent' | 'pack' | 'plan' | 'unavailable'> &
      Partial<Pick<RunStore, 'softResult' | 'softCurrent'>>;
  }
  let { store = useCaseStore(), run = useRunStore() }: Props = $props();

  // The wording of an unavailable need is the soft panel's (capability names, the three reasons).
  void Promise.all([loadArea('rectify'), loadArea('rectifySoft')]);

  const c = $derived(store.view);
  const settings = $derived(store.settings);
  const result = $derived(run.result);
  const pack = $derived(run.pack);
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  // The hard windows, each with the soft counts for the same id when the soft stage has run: one set, whatever the order or the toggle.
  const windows = $derived(withSupport(result?.windows ?? [], run.softResult?.windows));
  const gap = $derived(spread(windows));
  const locked = $derived(!run.resultCurrent);

  // Order by support (the default once there are counts) or by time; a per-viewer convenience kept in this browser only.
  const SORT_KEY = 'rectify:candidates:sort';
  let sort = $state<Sort>(readJson<string>(SORT_KEY) === 'time' ? 'time' : 'support');
  const counted = $derived(hasCounts(windows));
  const ordered = $derived(counted ? sortWindows(windows, sort) : windows);
  const standings = $derived(counted ? standing(windows) : null);
  const events = $derived(c ? datedEvents({ answers: c.answers, settings: c.settings, pack }) : []);
  const groups = $derived(
    c ? ruleGroups({ answers: c.answers, settings: c.settings, pack, chain }) : [],
  );
  const packName = $derived(pack ? (resolveI18n(pack.name, chain) ?? pack.ref) : '');
  const sortOptions = $derived([
    { value: 'support' as const, label: t('rectify.cand.sort.support') },
    { value: 'time' as const, label: t('rectify.cand.sort.time') },
  ]);
  const supportLine = $derived.by(() => {
    const s = standings;
    if (!s) return '';
    const n = result?.windows_total ?? 0;
    if (s.kind === 'same') return t('rectify.cand.support.same', { n, counted: s.counted });
    const a = { n, label: label(s.best), held: s.best.support.held, tried: s.best.support.tried };
    const head = s.control
      ? t('rectify.cand.support.headline', {
          ...a,
          low: t('rectify.cand.support.heldOf', s.control.low),
          high: t('rectify.cand.support.heldOf', s.control.high),
        })
      : t('rectify.cand.support.headlineAlone', a);
    return s.tiedOthers > 0
      ? `${head} ${t('rectify.cand.support.tied', { n: s.tiedOthers })}`
      : head;
  });
  const label = (w: TimeWindow) => {
    const first = w.local[0];
    const s = first ? spanText(first.from, first.to) : { from: utc(w.start), to: utc(w.end) };
    return t('rectify.cand.clock', s);
  };

  let shown = $state(SHOWN_FIRST);
  const listed = $derived(ordered.slice(0, shown));

  // Windows ticked for the compare, by id; ids the new list lacks drop out.
  let ticked = $state<string[]>([]);
  const picked = $derived(windows.filter((w) => ticked.includes(w.id)));
  function compare(w: TimeWindow, on: boolean) {
    ticked = on
      ? [...ticked.filter((x) => x !== w.id), w.id].slice(0, COMPARE_MAX)
      : ticked.filter((x) => x !== w.id);
  }

  function choose(w: TimeWindow) {
    store.edit({
      selection: isSelected(c?.selection, w) ? null : selectionOf(w, new Date().toISOString()),
    });
  }

  let adoptOpen = $state(false);
  let adoptSpan = $state({ start: 0, end: 0 });
  // The case is `open` again once restored, which would unmount the Restore part and its "Restored." line: keep it until the next Adopt.
  let restored = $state(false);
  function adopt(w: TimeWindow) {
    restored = false;
    adoptSpan = { start: w.start, end: w.end };
    adoptOpen = true;
  }
  const reload = () => void store.load();
  function onrestored() {
    restored = true;
    reload();
  }

  const dur = (ms: number) =>
    durationParts(ms)
      .map((p) => t(`rectify.cand.dur.${p.unit}`, { n: formatNumber(p.n) }))
      .join(' ');
  const utc = (ms: number) => new Date(ms).toISOString().slice(0, 16).replace('T', ' ');
  // The chosen window in the clock of the list when it is still there, else in UTC.
  const chosen = $derived.by(() => {
    const sel = c?.selection;
    if (!sel) return null;
    const w = windows.find((x) => isSelected(sel, x));
    const first = w?.local[0];
    if (first) return spanText(first.from, first.to);
    return { from: `${utc(sel.start)} UTC`, to: `${utc(sel.end)} UTC` };
  });

  // The needs no runner here serves: the run plan's plain reasons when there is a plan, else the engine's. Techniques are the soft panel's.
  const unavailable = $derived(run.plan ? run.unavailable : (result?.unavailable ?? []));
  const unusedAnswers = $derived(unavailable.filter((u) => u.what === 'question'));
  const missing = $derived(result?.low_input.missing ?? []);
  const bounding = $derived(result?.low_input.bounding_questions ?? []);
  const STEPS = {
    setup: '/rectify/[id]/setup',
    questions: '/rectify/[id]/questions',
    review: '/rectify/[id]/review',
  } as const;
  const where = (step: keyof typeof STEPS) => resolve(STEPS[step], { id: c?.id ?? '' });
</script>

<Page title={t('rectify.cand.title')} lead={t('rectify.cand.lead')} width="wide">
  <div class="screen" data-screen="candidates">
    {#if store.loadError && !c}
      <ErrorState error={store.loadError} title={t('rectify.cand.loadFailed')} onretry={() => void store.load()} />
    {:else if !c || !settings}
      <Skeleton lines={6} />
    {:else if !result}
      <EmptyState title={t('rectify.cand.none.title')} body={t('rectify.cand.none.body')} icon="history" />
    {:else}
      {#if locked}
        <p class="note" role="note">{t('rectify.cand.older')}</p>
      {/if}

      <section class="part" aria-labelledby="head-h">
        <h2 id="head-h">{t('rectify.cand.windows.title')}</h2>
        <p class="headline" data-testid="headline">
          {#if gap}
            {t('rectify.cand.headline', {
              n: result.windows_total,
              narrow: dur(gap.narrowest),
              wide: dur(gap.widest),
            })}
          {:else}
            {t('rectify.cand.empty')}
          {/if}
        </p>
        {#if result.windows_total > windows.length}
          <p class="meta">{t('rectify.cand.trimmed', { listed: windows.length, total: result.windows_total })}</p>
        {/if}
        <Meter before={result.measure_before} after={result.measure_after} />
      </section>

      {#if result.low_input.state !== 'ok'}
        <section class="part" aria-labelledby="low-h">
          <h2 id="low-h">{t('rectify.cand.low.title')}</h2>
          {#if missing.length > 0}
            <p>{t('rectify.cand.low.missing', { list: missing.map((m) => t(`rectify.cand.low.${m}`)).join(', ') })}</p>
          {/if}
          {#if bounding.length > 0}
            <p>{t('rectify.cand.low.bounding')}</p>
            <ul class="plain">
              {#each bounding as q (q)}<li>{answerLabel(pack, q, chain)}</li>{/each}
            </ul>
          {/if}
          <p><a href={where('setup')}>{t('rectify.cand.low.setup')}</a> · <a href={where('questions')}>{t('rectify.cand.goQuestions')}</a></p>
        </section>
      {/if}

      {#if result.conflicts.length > 0}
        <section class="part" aria-labelledby="conf-h">
          <h2 id="conf-h">{t('rectify.cand.conflicts.title')}</h2>
          <p class="meta">{t('rectify.cand.conflicts.lead')} <a href={where('review')}>{t('rectify.cand.conflicts.review')}</a></p>
          <ConflictList
            conflicts={result.conflicts}
            {pack}
            {chain}
            isIgnored={(k) => store.isIgnored(k)}
            onignore={(k, on) => store.setIgnored(k, on)}
          />
        </section>
      {/if}

      {#if chosen}
        <p class="chosen" role="status">
          <span>{t('rectify.cand.selection.line', { from: chosen.from, to: chosen.to })}</span>
          <Button size="sm" onclick={() => store.edit({ selection: null })}>{t('rectify.cand.selection.clear')}</Button>
        </p>
      {/if}

      {#if (c.status === 'adopted' && !adoptOpen) || restored}
        <section class="part" aria-labelledby={restored ? undefined : 'done-h'}>
          {#if !restored}<h2 id="done-h">{t('rectify.cand.adopted.title')}</h2>{/if}
          <AdoptRestore caseId={c.id} {onrestored} />
        </section>
      {/if}

      {#if windows.length > 0}
        <section aria-labelledby="list-h" class="list">
          <h2 id="list-h">{t('rectify.cand.list.title')}</h2>
          {#if standings}
            <div class="support" data-testid="support-headline">
              <p class="headline">{supportLine}</p>
              {#if standings.kind === 'best'}
                {#if standings.tally}
                  <p data-testid="control-verdict">
                    {standings.tally.asOften === 0
                      ? t('rectify.cand.support.above', { counted: standings.tally.counted })
                      : t('rectify.cand.support.notAbove', standings.tally)}
                  </p>
                {/if}
                <p class="meta">
                  <strong>{t('rectify.soft.holdout.label')}.</strong>
                  {standings.best.support.holdout_stable === null
                    ? t('rectify.soft.holdout.unknown')
                    : t(
                        standings.best.support.holdout_stable
                          ? 'rectify.soft.holdout.stable'
                          : 'rectify.soft.holdout.unstable',
                      )}
                </p>
              {/if}
              <p class="meta">{t('rectify.soft.rules.line', { pack: packName })}</p>
              {#if run.softCurrent === false}<p class="meta">{t('rectify.cand.support.older')}</p>{/if}
              <Segmented
                label={t('rectify.cand.sort.label')}
                size="sm"
                options={sortOptions}
                value={sort}
                onchange={(v) => {
                  sort = v;
                  writeJson(SORT_KEY, v);
                }}
              />
            </div>
          {:else if events.length === 0}
            <p class="note" data-testid="no-events">
              {t('rectify.cand.events.none')}
              <a href={resolve('/rectify/[id]/events', { id: c.id })}>{t('rectify.cand.events.link')}</a>
            </p>
          {:else if !settings.soft.enabled}
            <p class="note" data-testid="soft-off">
              {t('rectify.cand.events.off')}
              <a href={where('setup')}>{t('rectify.cand.low.setup')}</a>
            </p>
          {/if}
          <ol class="rows">
            {#each listed as w (w.id)}
              <WindowRow
                {w}
                {settings}
                {pack}
                {chain}
                selected={isSelected(c.selection, w)}
                {locked}
                comparing={ticked.includes(w.id)}
                compareFull={picked.length >= COMPARE_MAX}
                highest={standings?.badge.has(w.id) ?? false}
                {groups}
                {packName}
                rules={run.softResult?.rules}
                onselect={choose}
                onadopt={adopt}
                oncompare={compare}
              />
            {/each}
          </ol>
          {#if ordered.length > listed.length}
            <p>
              <Button onclick={() => (shown += SHOWN_FIRST)}>
                {t('rectify.cand.list.more', { shown: listed.length, total: ordered.length })}
              </Button>
            </p>
          {/if}
        </section>

        <section class="part" aria-labelledby="cmp-h">
          <h2 id="cmp-h">{t('rectify.cand.compare.title')}</h2>
          {#if picked.length < 2}
            <p class="meta">{t('rectify.cand.compare.pick', { max: COMPARE_MAX })}</p>
          {:else}
            <ChartCompare windows={picked} {settings} />
          {/if}
        </section>
      {/if}

      {#if result.settle.length > 0}
        <section class="part" aria-labelledby="settle-h">
          <h2 id="settle-h">{t('rectify.cand.settle.title')}</h2>
          <p class="meta">{t('rectify.cand.settle.lead')}</p>
          <ul class="plain">
            {#each result.settle as q (q)}<li>{answerLabel(pack, q, chain)}</li>{/each}
          </ul>
          <p><a href={where('questions')}>{t('rectify.cand.goQuestions')}</a></p>
        </section>
      {/if}

      {#if unusedAnswers.length > 0}
        <section class="part" aria-labelledby="unused-h">
          <h2 id="unused-h">{t('rectify.cand.unused.title')}</h2>
          <ul class="plain">
            {#each unusedAnswers as u (u.id)}
              <li>
                {t('rectify.cand.unused.row', {
                  name: answerLabel(pack, u.id, chain),
                  reason: t(`rectify.soft.reason.${u.reason}`),
                  need: t(CAPABILITY_KEY[u.requires]),
                })}
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      {#if settings.soft.enabled}
        <section class="part" aria-labelledby="soft-h">
          <h2 id="soft-h">{t('rectify.cand.soft.title')}</h2>
          <SoftPanel result={{ ...result, unavailable: [...unavailable] }} {settings} {pack} />
        </section>
      {/if}
    {/if}
  </div>
</Page>

{#if c}
  <AdoptDialog
    bind:open={adoptOpen}
    caseId={c.id}
    entityId={c.entity_id}
    window={adoptSpan}
    places={c.settings.places}
    onadopted={reload}
    onrestored={reload}
  />
{/if}

<style>
  .screen {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    padding-block-end: var(--sp-6);
  }
  .part {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .rows,
  .plain {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  h2 {
    margin: 0;
    font-size: var(--fs-lg, 1.125rem);
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .headline {
    font-size: var(--fs-md);
    font-weight: var(--fw-medium);
  }
  .support {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .note {
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
  }
  .chosen {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-4);
    font-weight: var(--fw-medium);
  }
</style>
