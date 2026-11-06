<script lang="ts">
  // Seshat's seven-pointed rosette, in ink. Decorative next to the visible name.
  interface Props {
    size?: number;
    name?: boolean;
  }
  let { size = 28, name = true }: Props = $props();
</script>

<span class="brand">
  <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
    <circle cx="16" cy="16" r="15" fill="none" stroke="currentColor" stroke-width="1" opacity="0.45" />
    <path
      d="M16 3 L18.26 11.31 L26.16 7.89 L21.07 14.84 L28.67 18.89 L20.07 19.24 L21.64 27.71 L16 21.2 L10.36 27.71 L11.93 19.24 L3.33 18.89 L10.93 14.84 L5.84 7.89 L13.74 11.31Z"
      fill="none"
      stroke="currentColor"
      stroke-width="1.3"
      stroke-linejoin="round"
    />
    <circle cx="16" cy="16" r="1.6" fill="var(--c-accent)" />
  </svg>
  {#if name}<span class="name">Seshatlas</span>{/if}
</span>

<style>
  .brand {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    color: var(--c-ink);
  }
  .name {
    font-family: var(--font-serif);
    font-size: var(--fs-lg);
    letter-spacing: 0.01em;
  }
</style>
