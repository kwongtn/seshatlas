<script lang="ts">
  // The second question before powerful permissions are given (owner decision 2026-11-05, ADR-0053): it names the
  // app and says in plain words what each permission reaches. Focus starts on "Go back"; Escape goes back too.
  // The server stays the authority: this only decides whether the Allow/Approve request is sent at all.
  import type { GrantableScope } from '@seshatlas/core';
  import { t } from '../i18n/index.svelte.js';
  import Confirm from './Confirm.svelte';
  import { scopeKey } from './scopes.js';
  import { isolate } from './words.js';

  interface Props {
    open: boolean;
    name: string;
    /** The powerful permissions about to be given (never empty while open). */
    scopes: readonly GrantableScope[];
    onconfirm: () => void;
  }
  let { open = $bindable(false), name, scopes, onconfirm }: Props = $props();
</script>

<Confirm
  bind:open
  title={t('mcp.high.title', { name: isolate(name) })}
  confirm={t('mcp.high.yes', { count: scopes.length })}
  cancel={t('mcp.high.back')}
  tone="primary"
  {onconfirm}
>
  {#snippet body()}
    <p>{t('mcp.high.lead', { name: isolate(name), count: scopes.length })}</p>
    <ul class="list">
      {#each scopes as s (s)}
        <li>
          <strong>{t('mcp.scope.label', { scope: scopeKey(s) })}</strong>
          <span class="meta">{t('mcp.scope.hint', { scope: scopeKey(s) })}</span>
        </li>
      {/each}
    </ul>
    <p class="meta">{t('mcp.high.undo')}</p>
  {/snippet}
</Confirm>

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding-inline-start: var(--sp-5);
  }
  .list span {
    display: block;
  }
</style>
