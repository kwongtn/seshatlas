<script lang="ts">
  // Change what a connected app may see. Only what changed is sent; narrowing takes effect on the next
  // call, widening needs the app to sign in again (it cannot reach beyond the tokens it holds).
  import {
    type ConnectedApp,
    GRANTABLE_SCOPES,
    type GrantableScope,
    type PatchConnectedApp,
    type RedactionProfile,
    type ScopeInfo,
  } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Switch from '../components/Switch.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import Callout from './Callout.svelte';
  import ProfilePicker from './ProfilePicker.svelte';
  import ScopePicker from './ScopePicker.svelte';
  import { nameOr } from './text.js';

  interface Props {
    open: boolean;
    app: ConnectedApp | null;
    /** The server's catalogue (for each scope's risk); without it the contract's list is shown unlabelled. */
    catalogue?: readonly ScopeInfo[];
    onsaved: (app: ConnectedApp) => void;
  }
  let { open = $bindable(false), app, catalogue = [], onsaved }: Props = $props();

  const all = $derived<readonly Pick<ScopeInfo, 'scope' | 'risk'>[]>(
    catalogue.length ? catalogue : GRANTABLE_SCOPES.map((scope) => ({ scope })),
  );
  let scopes = $state<GrantableScope[]>([]);
  let profile = $state<RedactionProfile>('pseudonymize');
  let seeClients = $state(false);
  let rate = $state<string | number | null>('');
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);

  // Start from what the app has now, each time the dialog opens.
  $effect(() => {
    if (!open || !app) return;
    scopes = [...app.scopes];
    profile = app.redaction_profile;
    seeClients = app.can_see_clients;
    rate = app.rate_limit_per_min;
    failure = null;
  });

  const rateNumber = $derived(Number(rate));
  const rateOk = $derived(Number.isInteger(rateNumber) && rateNumber >= 1 && rateNumber <= 6000);
  const widening = $derived(!!app && scopes.some((s) => !app.scopes.includes(s)));
  const title = $derived(
    t('mcp.edit.title', { name: nameOr(app?.name, t('mcp.appName.unknown')) }),
  );

  async function save() {
    if (!app || busy) return;
    if (!rateOk || scopes.length === 0) return;
    const patch: PatchConnectedApp = {};
    if (scopes.join() !== app.scopes.join()) patch.scopes = scopes;
    if (profile !== app.redaction_profile) patch.redaction_profile = profile;
    if (seeClients !== app.can_see_clients) patch.can_see_clients = seeClients;
    if (rateNumber !== app.rate_limit_per_min) patch.rate_limit_per_min = rateNumber;
    if (Object.keys(patch).length === 0) {
      toasts.show(t('mcp.edit.nothing'));
      open = false;
      return;
    }
    busy = true;
    failure = null;
    try {
      const saved = await call('PATCH /api/connected-apps/:id', {
        params: { id: app.id },
        body: patch,
      });
      toasts.show(t('mcp.edit.saved'), { tone: 'success' });
      onsaved(saved);
      open = false;
    } catch (e) {
      failure = e;
    } finally {
      busy = false;
    }
  }
</script>

<Dialog bind:open {title} description={t('mcp.edit.lead')} size="lg">
  {#snippet children()}
    <form
      id="edit-app"
      class="stack"
      novalidate
      onsubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <ScopePicker scopes={all} bind:selected={scopes} legend={t('mcp.consent.permissions')} />
      {#if widening}<Callout tone="warning"><p>{t('mcp.edit.widening')}</p></Callout>{/if}
      <ProfilePicker bind:value={profile} />
      <Switch label={t('mcp.clients.label')} hint={t('mcp.clients.hint')} bind:checked={seeClients} />
      <TextInput
        label={t('mcp.rate.label')}
        hint={t('mcp.rate.hint')}
        error={rateOk ? undefined : t('mcp.rate.invalid')}
        type="number"
        inputmode="numeric"
        min="1"
        max="6000"
        class="control"
        bind:value={rate}
      />
      {#if failure}<ErrorState error={failure} compact />{/if}
    </form>
  {/snippet}
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
    <Button type="submit" form="edit-app" variant="primary" loading={busy} disabled={!rateOk || scopes.length === 0}>
      {t('mcp.edit.save')}
    </Button>
  {/snippet}
</Dialog>
