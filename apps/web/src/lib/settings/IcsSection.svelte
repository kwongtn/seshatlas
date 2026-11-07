<script lang="ts">
  // The check-in calendar feed. Its URL carries a secret token; rotating it breaks the old URL.
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings } from './save.svelte.js';

  let url = $state(loadedSettings().ics_feed_url);
  let busy = $state<'on' | 'rotate' | 'off' | null>(null);
  let failure = $state.raw<unknown>(null);
  let confirming = $state(false);
  let field = $state<HTMLInputElement>();

  async function run(kind: 'on' | 'rotate' | 'off', done: string) {
    busy = kind;
    failure = null;
    try {
      const res = await (kind === 'off'
        ? call('DELETE /api/settings/ics-feed')
        : call('POST /api/settings/ics-feed'));
      url = res.url;
      toasts.show(done, { tone: 'success' });
      // Keep the shared copy current, so the old URL never shows again after navigating.
      void settings.load(true).catch(() => {});
    } catch (e) {
      failure = e;
    } finally {
      busy = null;
    }
    // The buttons swap when the feed turns on or off; keep focus in the section.
    await tick();
    if (document.activeElement === document.body) document.getElementById('calendar-h')?.focus();
  }

  async function copy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      toasts.show(t('settings.ics.copied'), { tone: 'success' });
    } catch {
      field?.focus();
      field?.select();
      toasts.show(t('settings.ics.copyFailed'));
    }
  }
</script>

<SettingsSection id="calendar" title={t('settings.ics.title')} lead={t('settings.ics.lead')} help="app:ics-feed">
  {#if url}
    <div class="url">
      <div class="grow">
        <TextInput
          label={t('settings.ics.url')}
          hint={t('settings.ics.secret')}
          value={url}
          readonly
          spellcheck={false}
          bind:element={field}
          onfocus={() => field?.select()}
          class="control mono"
        />
      </div>
      <Button icon="copy" onclick={copy}>{t('settings.ics.copy')}</Button>
    </div>
    <div class="how">
      <h3>{t('settings.ics.howTitle')}</h3>
      <ul>
        <li>{t('settings.ics.apple')}</li>
        <li>{t('settings.ics.google')}</li>
        <li>{t('settings.ics.outlook')}</li>
      </ul>
    </div>
    <div class="cluster">
      <Button icon="loop" loading={busy === 'rotate'} onclick={() => (confirming = true)}>{t('settings.ics.rotate')}</Button>
      <Button variant="ghost" loading={busy === 'off'} onclick={() => run('off', t('settings.ics.turnedOff'))}>{t('settings.ics.off')}</Button>
    </div>
  {:else}
    <p>{t('settings.ics.offState')}</p>
    <div class="cluster">
      <Button variant="primary" icon="calendar" loading={busy === 'on'} onclick={() => run('on', t('settings.ics.turnedOn'))}>{t('settings.ics.on')}</Button>
    </div>
  {/if}
  {#if failure}<ErrorState error={failure} compact />{/if}
</SettingsSection>

<Dialog bind:open={confirming} title={t('settings.ics.rotateTitle')} size="sm">
  {#snippet children()}<p>{t('settings.ics.rotateBody')}</p>{/snippet}
  {#snippet footer()}
    <Button onclick={() => (confirming = false)}>{t('common.cancel')}</Button>
    <Button
      variant="danger"
      onclick={() => {
        confirming = false;
        void run('rotate', t('settings.ics.rotated'));
      }}
    >
      {t('settings.ics.rotateConfirm')}
    </Button>
  {/snippet}
</Dialog>

<style>
  .url {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--sp-2) var(--sp-3);
  }
  .grow {
    flex: 1 1 20rem;
    min-width: 0;
  }
  .url > :global(.btn) {
    margin-top: calc(var(--fs-sm) * 1.55 + var(--sp-2));
  }
  .url :global(.mono) {
    font-family: var(--font-mono);
  }
  h3 {
    font-size: var(--fs-base);
    font-family: var(--font-sans);
    font-weight: var(--fw-semibold);
  }
  .how ul {
    margin: var(--sp-2) 0 0;
    padding-inline-start: var(--sp-5);
    color: var(--c-ink-muted);
  }
  .how li + li {
    margin-top: var(--sp-1);
  }
</style>
