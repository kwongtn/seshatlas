<script lang="ts">
  // Markdown from people or models, rendered token by token as Svelte elements (never {@html}).
  // Raw HTML shows as text; links only for http, https and mailto; images are never loaded.
  import type { Token, Tokens } from 'marked';
  import Icon from '../components/Icon.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { decodeEntities, lex, safeHref, safeImageHref } from './markdown.js';

  interface Props {
    source: string;
    /** Added to each heading level, so `#` nests under the page's own headings (capped at h6). */
    headingOffset?: number;
  }
  let { source, headingOffset = 2 }: Props = $props();

  const tokens = $derived(lex(source));
  const level = (depth: number) => `h${Math.min(6, Math.max(1, depth + headingOffset))}`;
  const start = (l: Tokens.List) =>
    l.ordered && l.start !== '' && l.start !== 1 ? Number(l.start) : undefined;
</script>

{#snippet checkbox(tok: Tokens.Checkbox)}
  <input
    class="task"
    type="checkbox"
    disabled
    checked={tok.checked}
    aria-label={tok.checked ? t('llm.md.taskDone') : t('llm.md.taskOpen')}
  />
{/snippet}

{#snippet inline(list: Token[] | undefined, literal = false)}
  {#each list ?? [] as tok, i (i)}
    {#if tok.type === 'text'}
      {#if tok.tokens?.length}{@render inline(tok.tokens, literal)}{:else}{literal ? tok.text : decodeEntities(tok.text)}{/if}
    {:else if tok.type === 'escape'}
      {tok.text}
    {:else if tok.type === 'strong'}
      <strong>{@render inline(tok.tokens)}</strong>
    {:else if tok.type === 'em'}
      <em>{@render inline(tok.tokens)}</em>
    {:else if tok.type === 'del'}
      <del>{@render inline(tok.tokens)}</del>
    {:else if tok.type === 'codespan'}
      <code>{tok.text}</code>
    {:else if tok.type === 'br'}
      <br />
    {:else if tok.type === 'link'}
      {@const link = tok as Tokens.Link}
      {@const href = safeHref(link.href, { literal: !!link.autolink })}
      {#if href}
        <a
          {href}
          title={link.title ? decodeEntities(link.title) : undefined}
          rel="noopener noreferrer"
          target="_blank">{@render inline(link.tokens, !!link.autolink)}</a
        >
      {:else}
        {@render inline(link.tokens, !!link.autolink)}
      {/if}
    {:else if tok.type === 'image'}
      {@const img = tok as Tokens.Image}
      {@const href = safeImageHref(img.href)}
      <span class="image">
        <Icon name="image" size={16} />
        <span>{img.text ? decodeEntities(img.text) : t('llm.md.imageNoAlt')}</span>
        {#if href}<a {href} rel="noopener noreferrer" target="_blank">{t('llm.md.imageLink')}</a>{/if}
      </span>
    {:else if tok.type === 'checkbox'}
      {@render checkbox(tok as Tokens.Checkbox)}
    {:else if tok.type === 'html'}
      <!-- Raw HTML is shown as the text it is. -->
      {tok.text}
    {:else}
      {tok.raw}
    {/if}
  {/each}
{/snippet}

{#snippet blocks(list: Token[])}
  {#each list as tok, i (i)}
    {#if tok.type === 'paragraph'}
      <p>{@render inline(tok.tokens)}</p>
    {:else if tok.type === 'heading'}
      <svelte:element this={level((tok as Tokens.Heading).depth)}>{@render inline(tok.tokens)}</svelte:element>
    {:else if tok.type === 'text'}
      {#if tok.tokens?.length}{@render inline(tok.tokens)}{:else}{decodeEntities(tok.text)}{/if}
    {:else if tok.type === 'list'}
      {@const l = tok as Tokens.List}
      <svelte:element this={l.ordered ? 'ol' : 'ul'} start={start(l)} class:tasks={l.items.some((it) => it.task)}>
        {#each l.items as item, j (j)}
          <li>{@render blocks(item.tokens)}</li>
        {/each}
      </svelte:element>
    {:else if tok.type === 'checkbox'}
      {@render checkbox(tok as Tokens.Checkbox)}
    {:else if tok.type === 'blockquote'}
      <blockquote>{@render blocks((tok as Tokens.Blockquote).tokens)}</blockquote>
    {:else if tok.type === 'code'}
      <pre><code>{tok.text}</code></pre>
    {:else if tok.type === 'table'}
      {@const tbl = tok as Tokens.Table}
      <div class="table">
        <table>
          <thead>
            <tr>
              {#each tbl.header as cell, c (c)}
                <th scope="col" style:text-align={cell.align ?? undefined}>{@render inline(cell.tokens)}</th>
              {/each}
            </tr>
          </thead>
          <tbody>
            {#each tbl.rows as row, r (r)}
              <tr>
                {#each row as cell, c (c)}
                  <td style:text-align={cell.align ?? undefined}>{@render inline(cell.tokens)}</td>
                {/each}
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else if tok.type === 'hr'}
      <hr />
    {:else if tok.type === 'html'}
      <p class="raw">{tok.text}</p>
    {:else if tok.type === 'space' || tok.type === 'def'}
      <!-- nothing to show -->
    {:else if (tok as Tokens.Generic).tokens?.length}
      <p>{@render inline((tok as Tokens.Generic).tokens)}</p>
    {:else}
      <p class="raw">{tok.raw}</p>
    {/if}
  {/each}
{/snippet}

<div class="md">{@render blocks(tokens)}</div>

<style>
  .md {
    overflow-wrap: anywhere;
    line-height: var(--lh-body);
  }
  .md :global(:where(p, ul, ol, blockquote, pre, .table, hr)) {
    margin-block: 0 var(--sp-3);
  }
  .md > :global(:last-child) {
    margin-block-end: 0;
  }
  .md :global(:where(h1, h2, h3, h4, h5, h6)) {
    margin-block: var(--sp-4) var(--sp-2);
    font-family: var(--font-serif);
    font-size: var(--fs-md);
    line-height: var(--lh-snug);
  }
  .md :global(:where(ul, ol)) {
    padding-inline-start: var(--sp-5);
  }
  .md :global(ul.tasks) {
    list-style: none;
    padding-inline-start: var(--sp-2);
  }
  .md :global(li > :where(p, ul, ol)) {
    margin-block-end: var(--sp-2);
  }
  .md :global(.task) {
    width: 1em;
    height: 1em;
    margin-inline-end: var(--sp-2);
    vertical-align: -0.1em;
  }
  .md :global(blockquote) {
    padding-inline-start: var(--sp-3);
    border-inline-start: 3px solid var(--c-line-strong);
    color: var(--c-ink-muted);
  }
  .md :global(pre) {
    padding: var(--sp-3);
    overflow-x: auto;
    background: var(--c-paper-sunken);
    border-radius: var(--r-sm);
    white-space: pre;
  }
  .md :global(:not(pre) > code) {
    padding: 0 0.25em;
    background: var(--c-paper-sunken);
    border-radius: var(--r-sm);
  }
  .md :global(.table) {
    overflow-x: auto;
  }
  .md :global(table) {
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  .md :global(:where(th, td)) {
    padding: var(--sp-1) var(--sp-3);
    border: 1px solid var(--c-line);
    text-align: start;
    vertical-align: top;
  }
  .md :global(.raw) {
    white-space: pre-wrap;
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .md :global(.image) {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    padding: 0 var(--sp-2);
    border: 1px dashed var(--c-line-strong);
    border-radius: var(--r-sm);
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
