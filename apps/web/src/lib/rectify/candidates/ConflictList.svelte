<script lang="ts">
  // Answers that cannot all be true together (plan 6.2): the smallest sets the search found, the causes it could test, and a switch per
  // answer that ignores it (kept, greyed in Review, skipped by the search). The words say what was found and never which answer is wrong.
  import type { Conflict, QuestionPack } from '@seshatlas/core';
  import Button from '../../components/Button.svelte';
  import { t } from '../../i18n/index.svelte.js';
  import { answerLabel } from './candidates.js';

  interface Props {
    conflicts: readonly Conflict[];
    pack: QuestionPack | null;
    chain: readonly string[];
    isIgnored: (key: string) => boolean;
    onignore: (key: string, ignored: boolean) => void;
  }
  let { conflicts, pack, chain, isIgnored, onignore }: Props = $props();
</script>

<ul class="conflicts">
  {#each conflicts as c, i (c.answers.join('|'))}
    <li class="conflict">
      <p><strong>{t('rectify.cand.conflict.title', { n: i + 1 })}</strong></p>
      <ul class="answers">
        {#each c.answers as key (key)}
          {@const label = answerLabel(pack, key, chain)}
          {@const ignored = isIgnored(key)}
          <li>
            <span>{label}</span>
            {#if ignored}<span class="meta">{t('rectify.cand.conflict.ignored')}</span>{/if}
            <Button
              size="sm"
              aria-label={t(
                ignored ? 'rectify.cand.conflict.useAgainOf' : 'rectify.cand.conflict.ignoreOf',
                { answer: label },
              )}
              onclick={() => onignore(key, !ignored)}
            >
              {t(ignored ? 'rectify.cand.conflict.useAgain' : 'rectify.cand.conflict.ignore')}
            </Button>
          </li>
        {/each}
      </ul>
      {#if c.likely_causes.length > 0}
        <p class="meta">
          {t('rectify.cand.conflict.causes', {
            list: c.likely_causes.map((x) => t(`rectify.cand.cause.${x}`)).join(', '),
          })}
        </p>
      {/if}
    </li>
  {/each}
</ul>

<style>
  .conflicts,
  .answers {
    margin: 0;
    padding: 0;
    list-style: none;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .conflict {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  .answers li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-3);
  }
  p {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
