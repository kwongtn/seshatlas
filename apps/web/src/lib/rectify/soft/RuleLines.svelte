<script lang="ts">
  // "Rules for this window" (MRE.6 B3, D): per dated event that was tried, each rule of the ticked techniques that lists its category,
  // worded "rule of pack X (source Y): held / not held" with the pack's own names (P2). The result names the rules that held (its rule
  // table and the window's lists), so a line is exact. A result made before that carries one count per window only: a line then says
  // held or not held where that count leaves no choice and "counted" otherwise.

  import type { QuestionPack, RuleRef, SoftScore, TimeWindow } from '@seshatlas/core';
  import Disclosure from '../../components/Disclosure.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import {
    applicable,
    lineState,
    type RuleGroup,
    ruleLines,
    ruleState,
  } from '../candidates/support.js';

  interface Props {
    w: TimeWindow;
    support: SoftScore;
    groups: readonly RuleGroup[];
    packName: string;
    /** The result's table of rules tried; absent in an older result. */
    rules?: readonly RuleRef[] | undefined;
    pack?: QuestionPack | null;
    chain?: readonly string[];
  }
  let { w, support, groups, packName, rules, pack = null, chain = ['en'] }: Props = $props();

  const uid = $props.id();
  const exact = $derived(ruleLines({ window: w, rules, groups, pack, chain }));
  const state = $derived(
    exact && exact.length > 0 && support.tried > 0
      ? 'exact'
      : ruleState(w.variants, support, groups),
  );
  const shown = $derived(applicable(groups, w.variants));
  const word = $derived(
    state === 'held'
      ? t('rectify.cand.rules.held')
      : state === 'not_held'
        ? t('rectify.cand.rules.notHeld')
        : t('rectify.cand.rules.counted'),
  );
  const stateWord = (l: { held: number; tried: number }) => {
    const s = lineState(l);
    return s === 'held'
      ? t('rectify.cand.rules.held')
      : s === 'not_held'
        ? t('rectify.cand.rules.notHeld')
        : t('rectify.cand.rules.some', { held: l.held, tried: l.tried });
  };
</script>

<Disclosure id="rules-{uid}" label={t('rectify.cand.rules.title')}>
  <div class="rules" data-testid="rule-lines">
    {#if support.tried === 0}
      <p class="meta">{t('rectify.cand.rules.noneTried')}</p>
    {:else if exact && state === 'exact'}
      {#each exact as g (g.key)}
        <section aria-labelledby="ev-{uid}-{g.key}">
          <h4 id="ev-{uid}-{g.key}">{t('rectify.cand.rules.event', { label: g.label, date: g.date })}</h4>
          <ul>
            {#each g.lines as l, i (i)}
              <li>
                <span class="name">{t('rectify.cand.rules.item', { technique: l.technique, rule: l.rule })}</span>
                <span class="line">
                  {t('rectify.cand.rules.line', { pack: packName, source: l.source, state: stateWord(l) })}
                </span>
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    {:else if state === 'none'}
      <p class="meta">{t('rectify.cand.rules.noneTried')}</p>
    {:else}
      {#if state === 'counted'}
        <p class="meta">
          {t('rectify.cand.rules.countedNote', { held: support.held, tried: support.tried })}
        </p>
      {/if}
      {#each shown as g (g.key)}
        <section aria-labelledby="ev-{uid}-{g.key}">
          <h4 id="ev-{uid}-{g.key}">{t('rectify.cand.rules.event', { label: g.label, date: g.date })}</h4>
          <ul>
            {#each g.items as it, i (i)}
              <li>
                <span class="name">{t('rectify.cand.rules.item', { technique: it.technique, rule: it.rule })}</span>
                <span class="line">
                  {t('rectify.cand.rules.line', { pack: packName, source: it.source, state: word })}
                </span>
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    {/if}
  </div>
</Disclosure>

<style>
  .rules {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding-block-end: var(--sp-2);
  }
  section {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  h4,
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  h4 {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  li {
    display: flex;
    flex-direction: column;
    font-size: var(--fs-sm);
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .name {
    font-weight: var(--fw-medium);
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
