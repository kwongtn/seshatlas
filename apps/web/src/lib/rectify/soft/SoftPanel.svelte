<script lang="ts">
  // The soft evidence of a result (MRE SO6, plan 3.5, contracts 10 SO6). It always opens with the caveat. Then: the rules in use, each
  // "rule of pack X" with its source and "techniques not validated"; the techniques that cannot run here with the plain reason; the
  // "too many windows to chart" note when the 紫微 chart limit was reached; and, for each window in time order, its shifted-copy control
  // (the order by support and each window's count are the Candidates list's, so the windows are not ranked a second time here). Soft
  // evidence only ranks: no window is removed, nothing is a probability, and the words say what was counted and never what any event
  // or rule means (P2).
  import {
    type CaseSettings,
    chosenTechniques,
    type DeriveResult,
    effectiveLocaleChain,
    type QuestionPack,
    resolveI18n,
  } from '@seshatlas/core';
  import Button from '../../components/Button.svelte';
  import Disclosure from '../../components/Disclosure.svelte';
  import { i18n, loadArea, t } from '../../i18n/index.svelte.js';
  import { tryRunStore } from '../run/run.svelte.js';
  import { CAPABILITY_KEY, hasCounts, type ScoredWindow, SHOWN_FIRST } from './soft.js';
  import WindowSupport from './WindowSupport.svelte';

  interface Props {
    result: DeriveResult;
    settings: CaseSettings;
    pack: QuestionPack | null;
  }
  let { result: given, settings, pack }: Props = $props();

  // The counts of the soft stage come from the run store of the case frame when it has them for these very windows (the windows of
  // `given` with `support`); the plain reasons a technique cannot run stay the screen's. Without a store the props are all there is.
  const run = tryRunStore();
  const result = $derived(
    run?.softResult ? { ...run.softResult, unavailable: given.unavailable } : given,
  );

  void loadArea('rectifySoft');

  const uid = $props.id();
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  const packName = $derived(pack ? (resolveI18n(pack.name, chain) ?? pack.ref) : '');
  const chosen = $derived(pack ? chosenTechniques(pack, settings.soft.techniques) : []);
  const nameOf = (id: string) => {
    const x = pack?.techniques.find((y) => y.id === id);
    return x ? (resolveI18n(x.name, chain) ?? id) : id;
  };
  // Time order, as the engine lists them: the panel carries the control tables, the Candidates list carries the order by support.
  const ranked = $derived(result.windows.filter((w): w is ScoredWindow => w.support !== undefined));
  let showAll = $state(false);
  const shown = $derived(showAll ? ranked : ranked.slice(0, SHOWN_FIRST));
  const cannotRun = $derived(result.unavailable.filter((u) => u.what === 'technique'));
  // What to say in place of the windows when there is nothing to count.
  const empty = $derived.by(() => {
    if (!settings.soft.enabled) return 'rectify.soft.state.off';
    if (settings.soft.techniques.length === 0) return 'rectify.soft.state.noneChosen';
    if (result.windows.length === 0) return 'rectify.soft.state.noWindows';
    if (hasCounts(result.windows)) return null;
    return result.stage === 'soft' ? 'rectify.soft.state.nothing' : 'rectify.soft.state.notRun';
  });
</script>

<section class="soft" aria-labelledby="soft-{uid}" data-testid="soft-panel">
  <div class="caveat" role="note">
    <p><strong id="soft-{uid}">{t('rectify.soft.caveat.title')}</strong></p>
    <p>{t('rectify.soft.caveat.line')}</p>
    <Disclosure id="soft-more-{uid}" label={t('rectify.soft.caveat.more')}>
      <ul aria-labelledby="soft-more-{uid}">
        <li>{t('rectify.soft.caveat.test')}</li>
        <li>{t('rectify.soft.caveat.fit')}</li>
        <li>{t('rectify.soft.caveat.counts')}</li>
      </ul>
    </Disclosure>
  </div>

  {#if empty}
    <p class="meta" role="note">{t(empty)}</p>
  {/if}

  {#if settings.soft.enabled && chosen.length > 0}
    <div class="block">
      <h3 class="sub">{t('rectify.soft.rules.title')}</h3>
      <p class="meta">{t('rectify.soft.rules.line', { pack: packName })}</p>
      <ul class="plain">
        {#each chosen as x (x.id)}
          <li>
            <strong>{resolveI18n(x.name, chain) ?? x.id}</strong>
            <span class="meta">{t('rectify.soft.rules.count', { n: x.rules.length })}</span>
            <Disclosure
              id="src-{uid}-{x.id}"
              label={t('rectify.soft.rules.sourceOf', { name: resolveI18n(x.name, chain) ?? x.id })}
            >
              <p class="source">{x.source}</p>
            </Disclosure>
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if cannotRun.length > 0}
    <div class="block">
      <h3 class="sub">{t('rectify.soft.avail.title')}</h3>
      <ul class="plain">
        {#each cannotRun as u (u.id)}
          <li>
            {t('rectify.soft.avail.row', {
              name: nameOf(u.id),
              reason: t(`rectify.soft.reason.${u.reason}`),
              need: t(CAPABILITY_KEY[u.requires]),
            })}
          </li>
        {/each}
      </ul>
    </div>
  {/if}

  {#if result.charts.skipped > 0}
    <p class="note" role="note">
      {t('rectify.soft.charts.skipped', {
        max: settings.max_charts,
        skipped: result.charts.skipped,
      })}
    </p>
  {/if}

  {#if !empty && ranked.length > 0}
    <div class="block">
      <h3 class="sub">{t('rectify.soft.windows.title')}</h3>
      <p class="meta">{t('rectify.soft.windows.lead')}</p>
      {#if result.windows_total > result.windows.length}
        <p class="meta">
          {t('rectify.soft.windows.partial', {
            listed: result.windows.length,
            total: result.windows_total,
          })}
        </p>
      {/if}
      <ol class="plain list">
        {#each shown as w (w.id)}
          <WindowSupport item={w} />
        {/each}
      </ol>
      {#if ranked.length > SHOWN_FIRST}
        <p class="meta">{t('rectify.soft.windows.shown', { shown: shown.length, total: ranked.length })}</p>
        <div>
          <Button size="sm" onclick={() => (showAll = !showAll)}>
            {showAll
              ? t('rectify.soft.windows.showFewer', { shown: SHOWN_FIRST })
              : t('rectify.soft.windows.showAll', { total: ranked.length })}
          </Button>
        </div>
      {/if}
    </div>
  {/if}
</section>

<style>
  .soft {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  p,
  h3 {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .caveat,
  .note {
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
  .caveat ul {
    margin: 0;
    padding-inline-start: 1.25rem;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .block {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .sub {
    font-size: var(--fs-md);
    font-weight: var(--fw-medium);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .plain {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .source {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
