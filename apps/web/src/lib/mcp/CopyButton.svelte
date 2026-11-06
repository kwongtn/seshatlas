<script lang="ts">
  // Copies text with the clipboard API. When the browser refuses, it says so and calls `onfail`, so
  // the caller can select the text for the person to copy by hand.
  import Button from '../components/Button.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';

  interface Props {
    text: string;
    label: string;
    done: string;
    failed: string;
    size?: 'sm' | 'md';
    oncopied?: () => void;
    onfail?: () => void;
  }
  let { text, label, done, failed, size = 'md', oncopied, onfail }: Props = $props();

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toasts.show(done, { tone: 'success' });
      oncopied?.();
    } catch {
      toasts.show(failed);
      onfail?.();
    }
  }
</script>

<Button icon="copy" {size} onclick={copy} aria-label={label}>{t('mcp.token.copySnippet')}</Button>
