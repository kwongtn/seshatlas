<script lang="ts">
  // After an administrator reset the passphrase (MU.2): said once the person is in, until they dismiss it. It is the one place
  // a member learns that somebody else could have set this passphrase.
  import { onMount } from 'svelte';
  import { call, session } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import { formatWhen, loadArea, t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';

  const at = $derived(
    session.info?.state === 'logged_in' ? session.info.reset_notice?.at : undefined,
  );
  let ready = $state(false);
  let busy = $state(false);

  onMount(() => void loadArea('people').finally(() => (ready = true)));

  async function dismiss() {
    busy = true;
    try {
      await call('POST /api/reset/dismiss');
      await session.refresh();
    } catch {
      /* the notice stays; the button is still there */
    } finally {
      busy = false;
    }
  }
</script>

{#if ready && at}
  <aside class="notice" aria-labelledby="reset-notice-h">
    <div>
      <h2 id="reset-notice-h">{t('people.notice.title')}</h2>
      <p>{t('people.notice.body', { when: formatWhen(at, settings.current?.tz ?? 'UTC') })}</p>
    </div>
    <Button loading={busy} onclick={dismiss}>{t('people.notice.dismiss')}</Button>
  </aside>
{/if}

<style>
  .notice {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--sp-3);
    margin: var(--sp-3) var(--gutter) 0;
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid var(--c-line);
    border-inline-start: 3px solid var(--c-warning, var(--c-accent));
    border-radius: var(--r-md);
    background: var(--c-paper);
  }
  h2 {
    font-size: var(--fs-md);
    margin-bottom: var(--sp-1);
  }
  p {
    font-size: var(--fs-sm);
    max-width: 60ch;
  }
</style>
