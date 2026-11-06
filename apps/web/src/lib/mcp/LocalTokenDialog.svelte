<script lang="ts">
  // Create a personal token for a program on this computer (the seshatlas-mcp bridge). The token comes
  // back once, in the reveal dialog; this form never sees it again.
  import {
    GRANTABLE_SCOPES,
    type GrantableScope,
    type LocalTokenResult,
    type RedactionProfile,
    type ScopeInfo,
  } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Switch from '../components/Switch.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import ProfilePicker from './ProfilePicker.svelte';
  import ScopePicker, { type PickerGroup } from './ScopePicker.svelte';
  import { scopeList } from './words.js';

  interface Props {
    open: boolean;
    /** The server's catalogue (ids, risk) and the scopes a new token starts with. */
    catalogue: readonly ScopeInfo[];
    defaults: readonly GrantableScope[];
    oncreated: (result: LocalTokenResult) => void;
  }
  let { open = $bindable(false), catalogue, defaults, oncreated }: Props = $props();

  // Only the server's defaults are ticked; everything else is one click away, with its risk.
  const known = $derived<readonly Pick<ScopeInfo, 'scope' | 'risk'>[]>(
    catalogue.length ? catalogue : GRANTABLE_SCOPES.map((scope) => ({ scope })),
  );
  const groups = $derived<PickerGroup[]>([
    {
      id: 'start',
      title: t('mcp.token.scopesLead'),
      scopes: known.filter((c) => defaults.includes(c.scope)),
    },
    {
      id: 'more',
      title: t('mcp.token.more'),
      scopes: known.filter((c) => !defaults.includes(c.scope)),
      fold: true,
    },
  ]);
  let name = $state('Local stdio');
  let scopes = $state<GrantableScope[]>([]);
  let profile = $state<RedactionProfile>('pseudonymize');
  let seeClients = $state(false);
  let days = $state<string | number | null>(90);
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);
  let tried = $state(false);

  // A fresh form each time it opens: defaults are the careful ones.
  $effect(() => {
    if (!open) return;
    name = 'Local stdio';
    scopes = untrack(() => [...defaults]);
    profile = 'pseudonymize';
    seeClients = false;
    days = 90;
    failure = null;
    tried = false;
  });

  const nameOk = $derived([...name.trim()].length >= 1 && [...name.trim()].length <= 80);
  const daysNumber = $derived(Number(days));
  const daysOk = $derived(Number.isInteger(daysNumber) && daysNumber >= 1 && daysNumber <= 365);

  async function create() {
    tried = true;
    if (busy || !nameOk || !daysOk || scopes.length === 0) return;
    busy = true;
    failure = null;
    try {
      const result = await call('POST /api/connected-apps/local-tokens', {
        body: {
          name: name.trim(),
          scopes,
          redaction_profile: profile,
          can_see_clients: seeClients,
          expires_in_days: daysNumber,
        },
      });
      open = false;
      oncreated(result);
    } catch (e) {
      failure = e;
    } finally {
      busy = false;
    }
  }
</script>

<Dialog bind:open title={t('mcp.token.title')} description={t('mcp.token.lead')} size="lg">
  {#snippet children()}
    <form
      id="new-token"
      class="stack"
      novalidate
      onsubmit={(e) => {
        e.preventDefault();
        void create();
      }}
    >
      <TextInput
        label={t('mcp.token.name')}
        hint={t('mcp.token.nameHint')}
        error={tried && !nameOk ? t('mcp.token.nameRequired') : undefined}
        maxlength={200}
        autocomplete="off"
        class="control"
        bind:value={name}
      />
      <ScopePicker
        {groups}
        bind:selected={scopes}
        legend={t('mcp.consent.permissions')}
        hint={t('mcp.token.scopesHint', { defaults: scopeList(defaults) || t('mcp.req.holdsNone') })}
      />
      <ProfilePicker bind:value={profile} />
      <Switch label={t('mcp.clients.label')} hint={t('mcp.clients.hint')} bind:checked={seeClients} />
      <TextInput
        label={t('mcp.token.days')}
        hint={t('mcp.token.daysHint')}
        error={tried && !daysOk ? t('mcp.token.daysInvalid') : undefined}
        type="number"
        inputmode="numeric"
        min="1"
        max="365"
        class="control"
        bind:value={days}
      />
      {#if failure}<ErrorState error={failure} compact />{/if}
    </form>
  {/snippet}
  {#snippet footer()}
    <Button onclick={() => (open = false)}>{t('common.cancel')}</Button>
    <Button type="submit" form="new-token" variant="primary" icon="plus" loading={busy} disabled={scopes.length === 0}>
      {t('mcp.token.create')}
    </Button>
  {/snippet}
</Dialog>
