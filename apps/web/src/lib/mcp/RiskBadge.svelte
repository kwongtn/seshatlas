<script lang="ts">
  // "Low risk" / "Medium risk" / "High risk". The words carry it; high risk also has the alert mark.
  import type { ScopeRisk } from '@seshatlas/core';
  import Badge from '../components/Badge.svelte';
  import Hint from '../help/Hint.svelte';
  import { t } from '../i18n/index.svelte.js';

  /** `help`: an (i) after the badge that explains risk levels (ADR-0080); the caller sets it on one badge per screen. */
  let { risk, help = false }: { risk: ScopeRisk; help?: boolean } = $props();
</script>

{#if risk === 'high'}
  <Badge tone="warning" icon="alert">{t('mcp.risk.label', { risk })}</Badge>
{:else}
  <Badge>{t('mcp.risk.label', { risk })}</Badge>
{/if}
{#if help}<Hint term="app:risk-level" />{/if}
