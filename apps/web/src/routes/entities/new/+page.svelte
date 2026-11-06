<script lang="ts">
  import Page from '#lib/components/Page.svelte';
  import EntityForm from '#lib/entities/EntityForm.svelte';
  import { t } from '#lib/i18n/index.svelte.js';
</script>

<Page title={t('entities.form.newTitle')} lead={t('entities.form.newLead')} width="narrow">
  <EntityForm />
</Page>
