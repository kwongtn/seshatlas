<script lang="ts">
  // A stub made by S3 (MRE.3): the owner brief of this screen replaces this file whole (docs/handoffs/mre-contracts.md section 2.3).
  import EmptyState from '#lib/components/EmptyState.svelte';
  import Page from '#lib/components/Page.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
</script>

<Page title={t('nav.rectify')}>
  <div data-screen="candidates"><EmptyState title={t('empty.default')} icon="history" /></div>
</Page>
