<script lang="ts">
  // The left pane of the composer (SPEC §10.3): every block from the installed prompt packs and from your own
  // pack, grouped by category and searchable. Built-in blocks are read-only: duplicate one to edit a copy.
  import { PERSONAL_PROMPTS_PACK_REF, type PromptCatalog } from '@seshatlas/core';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
  import { poolGroups } from './order.js';

  export type CatalogBlock = PromptCatalog['blocks'][number];

  interface Props {
    blocks: readonly CatalogBlock[];
    /** Ids already in the template. */
    used: ReadonlySet<string>;
    onadd: (block: CatalogBlock) => void;
    onnew: () => void;
    onedit: (block: CatalogBlock) => void;
    onduplicate: (block: CatalogBlock) => void;
    ondelete: (block: CatalogBlock) => void;
  }
  let { blocks, used, onadd, onnew, onedit, onduplicate, ondelete }: Props = $props();

  let query = $state('');
  const groups = $derived(poolGroups(blocks, query));
  const mine = (b: CatalogBlock) => b.pack_ref === PERSONAL_PROMPTS_PACK_REF;
</script>

<section class="pool stack" aria-labelledby="cp-pool">
  <div class="head">
    <h3 id="cp-pool">{t('composer.pool')}</h3>
    <Button size="sm" icon="plus" onclick={onnew}>{t('composer.newBlock')}</Button>
  </div>
  <p class="meta">{t('composer.poolHint')}</p>
  <TextInput label={t('composer.search')} type="search" bind:value={query} autocomplete="off" />

  <div class="scroll">
    {#if !blocks.length}
      <p class="meta">{t('composer.poolEmpty')}</p>
    {:else if !groups.length}
      <p class="meta" role="status">{t('composer.searchNone')}</p>
    {/if}
    {#each groups as g (g.category)}
      <section class="group" aria-labelledby="cp-g-{g.category}">
        <h4 id="cp-g-{g.category}">{t('composer.category', { category: g.category })} <span class="meta">({g.blocks.length})</span></h4>
        <ul>
          {#each g.blocks as b (b.id)}
            <li data-block={b.id}>
              <div class="line">
                <span class="title">{b.title}</span>
                <Badge tone={mine(b) ? 'success' : 'neutral'}>{mine(b) ? t('composer.mine') : t('composer.builtin')}</Badge>
                {#if b.methods.length}<span class="meta">{t('composer.forMethods', { methods: b.methods.join(', ') })}</span>{/if}
              </div>
              {#if b.body}
                <details>
                  <summary>{t('composer.showText')}</summary>
                  <pre>{b.body}</pre>
                </details>
              {/if}
              <div class="actions">
                {#if used.has(b.id)}
                  <span class="added"><Icon name="check" size={16} /> {t('composer.added')}</span>
                {:else}
                  <Button size="sm" icon="plus" aria-label={t('composer.addLabel', { title: b.title })} onclick={() => onadd(b)}>{t('composer.add')}</Button>
                {/if}
                {#if mine(b)}
                  <Button size="sm" variant="ghost" icon="edit" aria-label={t('composer.editBlockLabel', { title: b.title })} onclick={() => onedit(b)}>{t('composer.editBlock')}</Button>
                {/if}
                <Button size="sm" variant="ghost" icon="copy" aria-label={t('composer.duplicateBlockLabel', { title: b.title })} onclick={() => onduplicate(b)}>{t('composer.duplicateBlock')}</Button>
                {#if mine(b)}
                  <Button size="sm" variant="ghost" icon="trash" aria-label={t('composer.deleteBlockLabel', { title: b.title })} onclick={() => ondelete(b)}>{t('composer.deleteBlock')}</Button>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
</section>

<style>
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2);
  }
  h3,
  h4 {
    margin: 0;
  }
  h3 {
    font-size: var(--fs-lg);
  }
  h4 {
    margin-bottom: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .meta {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .scroll {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    max-height: 32rem;
    overflow: auto;
    padding-inline-end: var(--sp-1);
  }
  ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  .line {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-2);
  }
  .title {
    font-weight: var(--fw-medium);
  }
  details summary {
    cursor: pointer;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  pre {
    margin: var(--sp-1) 0 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    font-size: var(--fs-sm);
    line-height: var(--lh-snug);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-2);
  }
  .added {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
