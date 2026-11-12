<script lang="ts">
  // "Rules for this window" (MRE.6 B3): per dated event that was tried, each rule of the ticked techniques that lists its category,
  // worded "rule of pack X (source Y): held / not held" with the pack's own names (P2). The result carries one count per window, not one
  // per rule (SO5), so a line says held or not held only where that count leaves no choice and says "counted" otherwise.

  import type { SoftScore, TimeWindow } from '@seshatlas/core';
  import Disclosure from '../../components/Disclosure.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { applicable, type RuleGroup, ruleState } from '../candidates/support.js';

  interface Props {
    variants: TimeWindow['variants'];
    support: SoftScore;
    groups: readonly RuleGroup[];
    packName: string;
  }
  let { variants, support, groups, packName }: Props = $props();

  const uid = $props.id();
  const state = $derived(ruleState(variants, support, groups));
  const shown = $derived(applicable(groups, variants));
  const word = $derived(
    state === 'held'
      ? t('rectify.cand.rules.held')
      : state === 'not_held'
        ? t('rectify.cand.rules.notHeld')
        : t('rectify.cand.rules.counted'),
  );
</script>

<Disclosure id="rules-{uid}" label={t('rectify.cand.rules.title')}>
  <div class="rules" data-testid="rule-lines">
    {#if state === 'none'}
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
