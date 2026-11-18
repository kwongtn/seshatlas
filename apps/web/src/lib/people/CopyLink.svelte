<script lang="ts">
  // A link that is shown once: read-only text to select, and a Copy button that says it copied.
  import Button from '../components/Button.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';

  interface Props {
    label: string;
    link: string;
  }
  let { label, link }: Props = $props();
  let copied = $state(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      copied = true;
      setTimeout(() => (copied = false), 3000);
    } catch {
      /* no clipboard (an insecure origin): the text is selected for a manual copy */
    }
  }
</script>

<div class="row">
  <TextInput {label} value={link} readonly spellcheck="false" onfocus={(e) => e.currentTarget.select()} />
  <Button onclick={copy} icon="copy">{copied ? t('common.copied') : t('common.copy')}</Button>
</div>
<p class="sr" role="status">{copied ? t('common.copied') : ''}</p>

<style>
  .row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-3);
  }
  .row :global(.field) {
    flex: 1 1 14rem;
  }
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
</style>
