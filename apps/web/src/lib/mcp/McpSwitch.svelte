<script lang="ts">
  // The master switch (decision 11, ADR-0029): off by default. Turning it on asks first and says what
  // becomes reachable; turning it off is immediate and reversible. An operator's SESHATLAS_MCP_ENABLED locks it.
  import type { McpStatus } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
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

  const locked = $derived(status.locked_by_operator === true || status.source === 'operator');
  const defaults = $derived(scopeList(status.default_scopes ?? []) || t('mcp.req.holdsNone'));

  // What the switch shows. It follows the server's answer; a click never moves it on its own.
  let on = $state(false);
  $effect(() => {
    on = status.enabled;
  });
  let confirmOpen = $state(false);
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);

  async function put(enabled: boolean): Promise<boolean> {
    if (busy) return false;
    busy = true;
    failure = null;
    try {
      const next = await call('PUT /api/mcp/enabled', { body: { enabled } });
      on = next.enabled;
      onchanged(next);
      toasts.show(t(enabled ? 'mcp.switch.on.done' : 'mcp.switch.off.done'), { tone: 'success' });
      return true;
    } catch (e) {
      on = status.enabled;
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

  function change(next: boolean) {
    if (locked || busy) {
      on = status.enabled;
      return;
    }
    if (next) {
      // Not on until it is confirmed.
      on = false;
      failure = null;
      confirmOpen = true;
    } else void put(false);
  }

  async function confirmOn() {
    if (await put(true)) confirmOpen = false;
  }
</script>

<div class="stack">
  <Switch
    label={t('mcp.switch.label')}
    hint={t('mcp.switch.hint')}
    bind:checked={on}
    disabled={locked}
    onchange={change}
  />
  {#if locked}
    <Callout tone="warning" icon="lock" title={t('mcp.switch.locked.title')}>
      <p>{status.enabled ? t('mcp.switch.locked.on') : t('mcp.switch.locked.off')}</p>
    </Callout>
  {:else if !status.enabled}
    <p class="meta">{t('mcp.switch.offHint')}</p>
  {/if}
  {#if failure && !confirmOpen}
    <p class="problem" role="alert">{errorMessage(failure)}</p>
  {/if}
</div>

<Confirm
  bind:open={confirmOpen}
  title={t('mcp.switch.confirm.title')}
  confirm={t('mcp.switch.confirm.yes')}
  tone="primary"
  {busy}
  error={failure}
  onconfirm={confirmOn}
>
  {#snippet body()}
    <p>{t('mcp.switch.confirm.reach')}</p>
    <p>{t('mcp.switch.confirm.safe', { defaults })}</p>
    <p>{t('mcp.switch.confirm.anyone')}</p>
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
