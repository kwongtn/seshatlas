<script lang="ts">
  // What a result is and is not, on every screen of the section (plan 3.1, 3.2, 3.5, risk "false confidence"): windows and not a
  // minute, place as an input, memory as the weak link, clock rules as a choice. One sentence stays visible; the rest opens. The
  // soft-evidence caveat ("techniques not validated") is SO6's own and sits on the candidates.
  import Disclosure from '../../components/Disclosure.svelte';
  import Hint from '../../help/Hint.svelte';
  import { t } from '../../i18n/index.svelte.js';

  const uid = $props.id();
</script>

<div class="caveat" role="note" aria-labelledby="caveat-{uid}">
  <p class="title">
    <strong id="caveat-{uid}">{t('rectify.caveat.title')}</strong>
    <Hint term="app:rectify-rectification" />
  </p>
  <p class="line">
    {t('rectify.caveat.windows')}
    <Hint term="app:rectify-window" />
  </p>
  <Disclosure id="caveat-more-{uid}" label={t('rectify.caveat.more')}>
    <ul aria-labelledby="caveat-more-{uid}">
      <li>{t('rectify.caveat.place')}</li>
      <li>{t('rectify.caveat.memory')}</li>
      <li>
        {t('rectify.caveat.civil')}
        <Hint term="app:rectify-civil-time" />
      </li>
    </ul>
  </Disclosure>
</div>

<style>
  .caveat {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
    color: var(--c-ink);
  }
  p {
    margin: 0;
  }
  .title {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
  }
  ul {
    margin: 0;
    padding-inline-start: 1.25rem;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
</style>
