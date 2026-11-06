<script lang="ts">
  // Where an entity stands for exports to a model: `missing` and `refused` block every bundle.
  import type { ConsentStatus } from '@seshatlas/core';
  import Badge from '../components/Badge.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { consentTone } from './entity.js';

  let { status }: { status: ConsentStatus } = $props();
  const ICONS = {
    missing: 'alert',
    refused: 'lock',
    granted: 'shield',
    not_required: 'info',
  } as const;
</script>

<Badge tone={consentTone(status)} icon={ICONS[status]}>{t('entities.consent.badge', { status })}</Badge>
