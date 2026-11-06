<script lang="ts">
  // "Low risk" / "Medium risk" / "High risk". The words carry it; high risk also has the alert mark.
  import type { ScopeRisk } from '@seshatlas/core';
  import Badge from '../components/Badge.svelte';
  import { t } from '../i18n/index.svelte.js';

  let { risk }: { risk: ScopeRisk } = $props();
</script>

{#if risk === 'high'}
  <Badge tone="warning" icon="alert">{t('mcp.risk.label', { risk })}</Badge>
{:else}
  <Badge>{t('mcp.risk.label', { risk })}</Badge>
{/if}
