<script lang="ts">
  // The lab's own "Reduce motion" switch (plan 7). It starts where the system setting is; once touched it wins in either direction.
  import Switch from '../components/Switch.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { type Motion, motion as shared } from './motion.svelte.js';

  let { motion = shared }: { motion?: Motion } = $props();
</script>

<Switch
  label={t('learn.motion.reduce')}
  hint={t('learn.motion.hint')}
  checked={motion.reduced}
  onchange={(on) => (motion.lab = on)}
/>
