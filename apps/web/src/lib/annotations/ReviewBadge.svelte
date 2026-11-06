<script lang="ts">
  // "Needs review": words and an icon, never colour alone.
  import Badge from '../components/Badge.svelte';
  import { t } from '../i18n/index.svelte.js';
</script>

<Badge tone="warning" icon="eye">{t('annotations.badge')}</Badge>
