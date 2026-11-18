<script lang="ts">
  // The MCP switch (decision 11, ADR-0029, MU.4): off by default. There are two levels, and a person sees the ones that are theirs:
  // the INSTANCE switch (an administrator's: does this server offer MCP at all) and the PERSONAL switch (each account's own).
  // A one-person instance, an older server and the operator's lock keep the single switch it always had. Turning a switch on asks
  // first and says what becomes reachable; turning it off is immediate and reversible. An operator's SESHATLAS_MCP_ENABLED locks it.
  import type { McpStatus } from '@seshatlas/core';
  import { call, isAdmin } from '../api/client.svelte.js';
  import Switch from '../components/Switch.svelte';
  import { errorCode, errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import Callout from './Callout.svelte';
  import Confirm from './Confirm.svelte';
  import { scopeList } from './words.js';

  interface Props {
    status: McpStatus;
    /** The server's answer after a change (or a fresh read when the switch turned out to be locked). */
    onchanged: (status: McpStatus) => void;
  }
  let { status, onchanged }: Props = $props();

  type Level = 'single' | 'instance' | 'own';
  const DONE = {
    single: ['mcp.switch.off.done', 'mcp.switch.on.done'],
    instance: ['mcp.switch.instance.off.done', 'mcp.switch.instance.on.done'],
    own: ['mcp.switch.own.off.done', 'mcp.switch.own.on.done'],
  } as const;
  const locked = $derived(status.locked_by_operator === true || status.source === 'operator');
  // Two switches only where there are two: an instance with other accounts. The administrator of a one-person instance
  // (`only_account`), an older server (no levels in the status) and an operator's lock show the one switch.
  const levels = $derived(
    !locked &&
      status.instance_enabled !== undefined &&
      status.personal_enabled !== undefined &&
      status.only_account !== true,
  );
  const admin = $derived(isAdmin());
  const defaults = $derived(scopeList(status.default_scopes ?? []) || t('mcp.req.holdsNone'));

  // What each switch shows. It follows the server's answer; a click never moves it on its own.
  let on = $state({ single: false, instance: false, own: false });
  $effect(() => {
    on = {
      single: status.enabled,
      instance: status.instance_enabled === true,
      own: status.personal_enabled === true,
    };
  });
  const shown = (level: Level) =>
    level === 'single'
      ? status.enabled
      : level === 'instance'
        ? status.instance_enabled === true
        : status.personal_enabled === true;
  let confirming = $state<Level | null>(null);
  let confirmOpen = $state(false);
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);

  async function put(level: Level, enabled: boolean): Promise<boolean> {
    if (busy) return false;
    busy = true;
    failure = null;
    try {
      const body = { enabled };
      const next =
        level === 'own'
          ? await call('PUT /api/me/mcp', { body })
          : await call('PUT /api/mcp/enabled', { body });
      on = {
        single: next.enabled,
        instance: next.instance_enabled === true,
        own: next.personal_enabled === true,
      };
      onchanged(next);
      toasts.show(t(DONE[level][enabled ? 1 : 0]), { tone: 'success' });
      return true;
    } catch (e) {
      on[level] = shown(level);
      if (errorCode(e) === 'MCP_LOCKED_BY_OPERATOR') {
        toasts.show(errorMessage(e), { tone: 'error' });
        try {
          onchanged(await call('GET /api/mcp/status'));
        } catch {
          /* the next load shows it */
        }
      } else failure = e;
      return false;
    } finally {
      busy = false;
    }
  }

  function change(level: Level, next: boolean) {
    if (locked || busy) {
      on[level] = shown(level);
      return;
    }
    if (next) {
      // Not on until it is confirmed.
      on[level] = false;
      failure = null;
      confirming = level;
      confirmOpen = true;
    } else void put(level, false);
  }

  async function confirmOn() {
    if (confirming && (await put(confirming, true))) confirmOpen = false;
  }
</script>

<div class="stack">
  {#if levels}
    {#if admin}
      <Switch
        label={t('mcp.switch.instance.label')}
        hint={t('mcp.switch.instance.hint')}
        bind:checked={on.instance}
        onchange={(next) => change('instance', next)}
      />
    {/if}
    <Switch
      label={t('mcp.switch.own.label')}
      hint={t('mcp.switch.own.hint')}
      bind:checked={on.own}
      onchange={(next) => change('own', next)}
    />
    {#if !status.instance_enabled}
      <p class="meta">{t(admin ? 'mcp.switch.instance.offHint' : 'mcp.switch.own.instanceOff')}</p>
    {:else if !status.enabled}
      <p class="meta">{t('mcp.switch.offHint')}</p>
    {/if}
  {:else}
    <Switch
      label={t('mcp.switch.label')}
      hint={t('mcp.switch.hint')}
      bind:checked={on.single}
      disabled={locked}
      onchange={(next) => change('single', next)}
    />
    {#if locked}
      <Callout tone="warning" icon="lock" title={t('mcp.switch.locked.title')}>
        <p>{status.enabled ? t('mcp.switch.locked.on') : t('mcp.switch.locked.off')}</p>
      </Callout>
    {:else if !status.enabled}
      <p class="meta">{t('mcp.switch.offHint')}</p>
    {/if}
  {/if}
  {#if failure && !confirmOpen}
    <p class="problem" role="alert">{errorMessage(failure)}</p>
  {/if}
</div>

<Confirm
  bind:open={confirmOpen}
  title={t(
    confirming === 'instance'
      ? 'mcp.switch.instance.confirm.title'
      : confirming === 'own'
        ? 'mcp.switch.own.confirm.title'
        : 'mcp.switch.confirm.title',
  )}
  confirm={t('mcp.switch.confirm.yes')}
  tone="primary"
  {busy}
  error={failure}
  onconfirm={confirmOn}
>
  {#snippet body()}
    {#if confirming === 'instance'}
      <p>{t('mcp.switch.instance.confirm.reach')}</p>
      <p>{t('mcp.switch.instance.confirm.safe')}</p>
      <p>{t('mcp.switch.instance.confirm.anyone')}</p>
    {:else if confirming === 'own'}
      <p>{t('mcp.switch.own.confirm.reach')}</p>
      <p>{t('mcp.switch.confirm.safe', { defaults })}</p>
      {#if !status.instance_enabled}
        <p>{t('mcp.switch.own.confirm.waiting')}</p>
      {/if}
    {:else}
      <p>{t('mcp.switch.confirm.reach')}</p>
      <p>{t('mcp.switch.confirm.safe', { defaults })}</p>
      <p>{t('mcp.switch.confirm.anyone')}</p>
    {/if}
    {#if status.oauth_possible === false}
      <Callout tone="warning" title={t('mcp.switch.confirm.noHttps.title')}>
        <p>{t('mcp.switch.confirm.noHttps.body')}</p>
      </Callout>
    {/if}
  {/snippet}
</Confirm>

<style>
  .problem {
    margin: 0;
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
