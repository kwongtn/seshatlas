<script lang="ts">
  // "Matched rules" on the reading page: each label as its author wrote it (a name, never a meaning, P2). Nothing when
  // nothing matches.
  import { effectiveLocaleChain, resolveI18nDisplay } from '@seshatlas/core';
  import Badge from '../components/Badge.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';
  import type { RuleMatch } from './match.js';

  const uid = $props.id();
  let { matches }: { matches: readonly RuleMatch[] } = $props();
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
</script>

{#if matches.length}
  <div class="rules">
    <p class="meta" id="rules-{uid}">{t('rules.matched')}</p>
    <ul aria-labelledby="rules-{uid}">
      {#each matches as m (m.key)}
        <li><Badge tone="accent" title={t('rules.fromPack', { name: m.pack })}>{resolveI18nDisplay(m.label, chain)}</Badge></li>
      {/each}
    </ul>
  </div>
{/if}

<style>
  .rules,
  ul {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  /* The author's label can be long (120 characters): it wraps on a narrow screen (WCAG 1.4.10). */
  ul :global(.badge) {
    white-space: normal;
    overflow-wrap: anywhere;
  }
</style>
