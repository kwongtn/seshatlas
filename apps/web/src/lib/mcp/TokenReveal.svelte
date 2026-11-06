<script lang="ts">
  // The one time a local token is visible. It is only in this component's props: closing the dialog
  // drops it. Snippets for Claude Desktop and Claude Code carry the real token, ready to paste.
  import type { LocalTokenResult } from '@seshatlas/core';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import TextArea from '../components/TextArea.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import Callout from './Callout.svelte';
  import CopyButton from './CopyButton.svelte';
  import { BUILD_COMMAND, codeCommand, desktopConfig } from './snippets.js';
  import { viewTz } from './text.js';

  interface Props {
    open: boolean;
    result: LocalTokenResult | null;
    /** `SESHATLAS_URL` for the bridge. */
    url: string;
    onclosed: () => void;
  }
  let { open = $bindable(false), result, url, onclosed }: Props = $props();

  let copied = $state(false);
  let field = $state<HTMLInputElement>();
  // Gone from the page the moment the dialog closes, not when the close event gets round to it.
  const shown = $derived(open ? result : null);
  const token = $derived(shown?.token ?? '');
  const desktop = $derived(shown ? desktopConfig(url, token) : '');
  const code = $derived(shown ? codeCommand(url, token) : '');

  $effect(() => {
    if (open) copied = false;
  });

  function closed() {
    // Closing without having copied loses the token for good: say so.
    if (!copied) toasts.show(t('mcp.token.lostWarning'));
    onclosed();
  }
</script>

<Dialog bind:open title={t('mcp.token.revealTitle')} size="lg" onclose={closed}>
  {#snippet children()}
    <div class="stack">
      <Callout tone="warning" icon="lock"><p>{t('mcp.token.once')}</p></Callout>
      <div class="row">
        <TextInput
          label={t('mcp.token.value')}
          value={token}
          readonly
          spellcheck={false}
          autocomplete="off"
          bind:element={field}
          onfocus={() => field?.select()}
          class="control mono"
        />
        <CopyButton
          text={token}
          label={t('mcp.token.copy')}
          done={t('mcp.token.copied')}
          failed={t('mcp.token.copyFailed')}
          oncopied={() => (copied = true)}
          onfail={() => field?.select()}
        />
      </div>
      {#if shown?.app.token_expires_at}
        <p class="meta">{t('mcp.token.expires', { when: formatWhen(shown.app.token_expires_at, viewTz()) })}</p>
      {/if}

      <Callout><p>{t('mcp.token.secret')}</p></Callout>
      <p>{t('mcp.token.build')} <code>{BUILD_COMMAND}</code></p>
      <p class="meta">{t('mcp.token.pathNote')}</p>

      <section class="stack" aria-labelledby="snip-desktop">
        <h3 id="snip-desktop">{t('mcp.token.desktop')}</h3>
        <p class="meta">{t('mcp.token.desktopHint')}</p>
        <TextArea label={t('mcp.token.desktop')} hideLabel value={desktop} readonly rows={12} spellcheck={false} class="control mono" />
        <div class="cluster">
          <CopyButton text={desktop} label={`${t('mcp.token.desktop')}: ${t('mcp.token.copySnippet')}`} done={t('mcp.token.snippetCopied')} failed={t('mcp.token.copyFailed')} oncopied={() => (copied = true)} />
        </div>
      </section>
      <section class="stack" aria-labelledby="snip-code">
        <h3 id="snip-code">{t('mcp.token.code')}</h3>
        <p class="meta">{t('mcp.token.codeHint')}</p>
        <TextArea label={t('mcp.token.code')} hideLabel value={code} readonly rows={4} spellcheck={false} class="control mono" />
        <div class="cluster">
          <CopyButton text={code} label={`${t('mcp.token.code')}: ${t('mcp.token.copySnippet')}`} done={t('mcp.token.snippetCopied')} failed={t('mcp.token.copyFailed')} oncopied={() => (copied = true)} />
        </div>
      </section>
    </div>
  {/snippet}
  {#snippet footer()}
    <Button variant="primary" onclick={() => (open = false)}>{t('mcp.token.done')}</Button>
  {/snippet}
</Dialog>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-2);
  }
  .row > :global(:first-child) {
    flex: 1 1 16rem;
  }
  .stack :global(.mono) {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  h3 {
    font-size: var(--fs-md);
  }
  code {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
</style>
