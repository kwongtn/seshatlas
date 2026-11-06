<script lang="ts">
  import { t } from '../i18n/index.svelte.js';
  import Brand from './Brand.svelte';
</script>

<div class="boot" role="status">
  <span class="mark"><Brand size={44} name={false} /></span>
  <span class="visually-hidden">{t('boot.loading')}</span>
</div>

<style>
  .boot {
    display: grid;
    place-items: center;
    min-height: 100dvh;
  }
  .mark {
    opacity: 0.7;
    animation: breathe 1.8s var(--ease-in-out) infinite alternate;
  }
  @keyframes breathe {
    from {
      opacity: 0.35;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .mark {
      animation: none;
    }
  }
</style>
