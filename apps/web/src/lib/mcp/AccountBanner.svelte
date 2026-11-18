<script lang="ts">
  // Who is signed in, where a person answers for an app (T9, contract 3.11): a consent page or a permission dialog opened
  // under the wrong account would hand that account's journal to the app. "Not you?" ends this session and comes back to the
  // same address, so a request survives the login of the right account.
  import { call, logOutWithNotice, session } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { isolate } from './words.js';

  interface Props {
    /** Runs before the sign-out (the consent page gives up the request it opened, so the next account can open it). */
    beforeSwitch?: () => Promise<void>;
  }
  let { beforeSwitch }: Props = $props();

  const user = $derived(session.user);
  let busy = $state(false);
  // A one-person instance has no other account to mix up with: its administrator sees no banner, and the screens look as they
  // always did. Only that administrator is told (`only_account`), so a member never learns how many accounts exist. Shown while
  // unknown (a failed read shows it too): for an answer given on someone's behalf, too much is better than too little.
  let ready = $state(false);
  let alone = $state(false);
  $effect(() => {
    let live = true;
    call('GET /api/mcp/status')
      .then(
        (s) => {
          if (live) alone = s.only_account === true;
        },
        () => {},
      )
      .finally(() => {
        if (live) ready = true;
      });
    return () => {
      live = false;
    };
  });

  async function switchAccount() {
    if (busy) return;
    busy = true;
    try {
      await beforeSwitch?.();
    } catch {
      /* nothing to give up (it ended, or was never ours): signing out is still what was asked */
    }
    try {
      await logOutWithNotice();
    } finally {
      busy = false;
    }
  }
</script>

{#if user && ready && !alone}
  <div class="account" role="group" aria-label={t('mcp.account.label')}>
    <p class="who">
      {user.username
        ? t('mcp.account.signedIn', { name: isolate(user.name), username: isolate(user.username) })
        : t('mcp.account.signedInName', { name: isolate(user.name) })}
    </p>
    <Button size="sm" variant="ghost" icon="logout" loading={busy} onclick={switchAccount}>
      {t('mcp.account.switch')}
    </Button>
  </div>
{/if}

<style>
  .account {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-2) var(--sp-3);
    padding: var(--sp-2) var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .who {
    margin: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    overflow-wrap: anywhere;
  }
</style>
