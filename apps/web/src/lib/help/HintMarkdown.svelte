<script lang="ts">
  // The Markdown subset of a hint body (ADR-0078): paragraphs, emphasis, strong, lists, quotes and http(s) links.
  // Anything else (headings, images, tables, code, raw HTML, other schemes such as mailto) is shown as the plain text it
  // is, never as an element, and nothing here uses {@html}. Parsing and link checks are the shared ones of lib/llm.
  import type { Token, Tokens } from 'marked';
  import { decodeEntities, lex, safeHref } from '../llm/markdown.js';

  let { source }: { source: string } = $props();

  const WEB = new Set(['http:', 'https:']);
  const tokens = $derived(lex(source));
</script>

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
    {:else if tok.type === 'br'}
      <br />
    {:else if tok.type === 'link'}
      {@const link = tok as Tokens.Link}
      {@const href = safeHref(link.href, { literal: !!link.autolink, protocols: WEB })}
      {#if href}
        <a {href} rel="noopener noreferrer" target="_blank">{@render inline(link.tokens, !!link.autolink)}</a>
      {:else}
        {@render inline(link.tokens, !!link.autolink)}
      {/if}
    {:else if tok.type === 'image'}
      {(tok as Tokens.Image).text}
    {:else}
      {tok.raw}
    {/if}
  {/each}
{/snippet}

{#snippet blocks(list: Token[])}
  {#each list as tok, i (i)}
    {#if tok.type === 'paragraph'}
      <p>{@render inline(tok.tokens)}</p>
    {:else if tok.type === 'text'}
      {#if tok.tokens?.length}{@render inline(tok.tokens)}{:else}{decodeEntities(tok.text)}{/if}
    {:else if tok.type === 'list'}
      {@const l = tok as Tokens.List}
      <svelte:element this={l.ordered ? 'ol' : 'ul'}>
        {#each l.items as item, j (j)}
          <li>{@render blocks(item.tokens)}</li>
        {/each}
      </svelte:element>
    {:else if tok.type === 'blockquote'}
      <blockquote>{@render blocks((tok as Tokens.Blockquote).tokens)}</blockquote>
    {:else if tok.type !== 'space' && tok.type !== 'def' && tok.type !== 'hr'}
      <p>{tok.raw.trim()}</p>
    {/if}
  {/each}
{/snippet}

<div class="md">{@render blocks(tokens)}</div>

<style>
  .md {
    overflow-wrap: anywhere;
    line-height: var(--lh-body);
  }
  .md :global(:where(p, ul, ol, blockquote)) {
    margin-block: 0 var(--sp-2);
  }
  .md > :global(:last-child) {
    margin-block-end: 0;
  }
  .md :global(:where(ul, ol)) {
    padding-inline-start: var(--sp-5);
  }
  .md :global(blockquote) {
    padding-inline-start: var(--sp-3);
    border-inline-start: 3px solid var(--c-line-strong);
    color: var(--c-ink-muted);
  }
</style>
