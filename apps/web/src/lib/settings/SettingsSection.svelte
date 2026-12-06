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
  <!-- The title row is a direct child of the section so it can stay at the top while the section scrolls (see .heading). -->
  <div class="heading" class:bare={!lead}>
    <h2 id="{id}-h" tabindex="-1">{title}</h2>
    {#if help}<Hint term={help} />{/if}
  </div>
  {#if lead}<p class="lead">{lead}</p>{/if}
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
  /* A page can pin the title row while its section scrolls, by setting --section-bar (the row's height) and
     --section-title-position: sticky on a parent (Settings does, from 64rem; --section-bar-line and --section-bar-gap add a rule under the
     row and some room below it). Elsewhere these fall back to a plain row. */
  .heading {
    display: flex;
    align-items: center;
    gap: var(--sp-1);
    position: var(--section-title-position, static);
    top: 0;
    z-index: 2;
    min-height: var(--section-bar, 0);
    margin-inline: calc(-1 * var(--sp-5));
    padding-inline: var(--sp-5);
    background: var(--c-paper-raised);
    border-bottom: var(--section-bar-line, 0);
    margin-bottom: var(--section-bar-gap, 0);
  }
  .heading.bare {
    margin-bottom: var(--sp-4);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  h2:focus {
    outline: none;
  }
  .lead {
    margin: var(--sp-1) 0 var(--sp-4);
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
