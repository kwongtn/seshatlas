<script lang="ts">
  // "Things no app may ever do": a few permissions that do not exist and never will. Mostly a joke, and one of
  // them the product's real rule (P1). UI only: nothing here is a scope, is sent anywhere, or can be toggled.
  // For a screen reader it is a short list of plain sentences; the painted switches are decoration.
  import Badge from '../components/Badge.svelte';
  import { t } from '../i18n/index.svelte.js';

  // Not scopes. Never added to a form, a request or the catalogue (decision 12, ADR-0030).
  const ENTRIES = ['lunch', 'lawn', 'plants', 'shelf', 'mother', 'sheets', 'card'] as const;
</script>

<section class="never" aria-labelledby="never-h">
  <h2 id="never-h">{t('mcp.never.title')}</h2>
  <p class="lead">{t('mcp.never.lead')}</p>
  <ul aria-label={t('mcp.never.list')}>
    {#each ENTRIES as id (id)}
      <li>
        <span class="switch" aria-hidden="true"><span class="thumb"></span></span>
        <span class="text">
          <!-- The one real rule says so in words: the badge is not colour alone, and a screen reader hears it first. -->
          {#if id === 'card'}<span class="visually-hidden">{t('mcp.never.realSr')} </span>{/if}
          <span class="name">{t('mcp.never.name', { id })}</span>
          <span class="denied">{t('mcp.never.denied')}</span>
          {#if id === 'card'}
            <span class="real">
              <Badge tone="accent" icon="shield">{t('mcp.never.real')}</Badge>
              <span class="aside">{t('mcp.never.aside')}</span>
            </span>
          {/if}
          <span class="line">{t('mcp.never.line', { id })}</span>
        </span>
      </li>
    {/each}
  </ul>
</section>

<style>
  .never {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin-top: var(--sp-6);
    padding: var(--sp-5);
    border: 1px dashed var(--c-line-strong);
    border-radius: var(--r-lg);
    background: var(--c-paper-sunken);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  .lead {
    margin: 0;
    max-width: var(--measure);
    color: var(--c-ink-muted);
  }
  ul {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr));
    gap: var(--sp-2) var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-3);
    padding: var(--sp-2) 0;
  }
  /* A switch that is painted, not made: always off, no focus, no click. */
  .switch {
    position: relative;
    flex: none;
    width: 38px;
    height: 22px;
    margin-top: 2px;
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-pill);
    background: var(--c-paper);
    opacity: 0.8;
  }
  .thumb {
    position: absolute;
    top: 2px;
    left: 2px;
    width: 16px;
    height: 16px;
    border-radius: 50%;
    background: var(--c-ink-muted);
  }
  .text {
    display: flex;
    flex: 1;
    flex-wrap: wrap;
    gap: 0 var(--sp-3);
    min-width: 0;
  }
  .name {
    font-weight: var(--fw-medium);
    overflow-wrap: anywhere;
  }
  /* At the end of its row (the left in RTL), also when it wraps onto a line of its own. */
  .denied {
    align-self: center;
    margin-inline-start: auto;
    text-align: end;
    font-size: var(--fs-xs);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--c-ink-muted);
  }
  .real {
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-2);
    margin-top: var(--sp-1);
  }
  .aside {
    font-size: var(--fs-sm);
  }
  .line {
    flex-basis: 100%;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
</style>
