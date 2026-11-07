<script lang="ts">
  // One settings section: a labelled region with an h2. With `onsave` it is a form with its own Save.
  import type { Snippet } from 'svelte';
  import Button from '../components/Button.svelte';
  import { errorMessage } from '../errors.js';
  import Hint from '../help/Hint.svelte';
  import { t } from '../i18n/index.svelte.js';

  interface Props {
    id: string;
    title: string;
    lead?: string | undefined;
    /** A Beginner mode term (`app:...`) for an (i) beside the title (ADR-0080). */
    help?: string | undefined;
    onsave?: ((form: HTMLFormElement) => void) | undefined;
    busy?: boolean;
    error?: unknown;
    children: Snippet;
  }
  let { id, title, lead, help, onsave, busy = false, error = null, children }: Props = $props();
</script>

<section {id} class="section surface" aria-labelledby="{id}-h">
  <header>
    <div class="heading">
      <h2 id="{id}-h" tabindex="-1">{title}</h2>
      {#if help}<Hint term={help} />{/if}
    </div>
    {#if lead}<p class="lead">{lead}</p>{/if}
  </header>
  {#if onsave}
    <form
      class="stack"
      novalidate
      onsubmit={(e) => {
        e.preventDefault();
        onsave(e.currentTarget);
      }}
    >
      {@render children()}
      <div class="foot">
        {#if error}<p class="error" role="alert">{errorMessage(error)}</p>{/if}
        <Button type="submit" variant="primary" loading={busy} aria-label={t('settings.saveSection', { section: title })}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  {:else}
    <div class="stack">{@render children()}</div>
  {/if}
</section>

<style>
  .section {
    padding: var(--sp-5);
    scroll-margin-top: var(--sp-6);
  }
  header {
    margin-bottom: var(--sp-4);
  }
  .heading {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  h2:focus {
    outline: none;
  }
  .lead {
    margin-top: var(--sp-1);
    max-width: var(--measure);
    color: var(--c-ink-muted);
  }
  .foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--sp-3);
    padding-top: var(--sp-2);
  }
  .error {
    flex: 1 1 16rem;
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
