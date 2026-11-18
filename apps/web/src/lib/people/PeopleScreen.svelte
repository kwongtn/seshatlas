<script lang="ts">
  // Settings > People (MU.2): who has an account, who is invited, and the few things an administrator may do about it.
  // Metadata only, by design: how someone is named, when they last signed in, how much space they use. Never what they write.
  import { type InviteView, MAX_OPEN_INVITES, type PeopleList, type Person } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import { formatWhen, i18n, t } from '../i18n/index.svelte.js';
  import { formatBytes } from '../settings/ops.js';
  import { settings } from '../settings.svelte.js';
  import InviteDialog from './InviteDialog.svelte';
  import PersonDialog, { type PersonAction } from './PersonDialog.svelte';

  let list = $state<PeopleList | null>(null);
  let invites = $state<InviteView[]>([]);
  let failure = $state<unknown>(null);
  let inviteOpen = $state(false);
  let dialogOpen = $state(false);
  let target = $state<Person | null>(null);
  let action = $state<PersonAction | null>(null);
  let withdrawing = $state<string | null>(null);
  let withdrawFailure = $state<unknown>(null);

  async function load() {
    try {
      const [people, inv] = await Promise.all([
        call('GET /api/people'),
        call('GET /api/people/invites'),
      ]);
      list = people;
      invites = inv.items.filter((i) => i.status === 'open');
      failure = null;
    } catch (e) {
      failure = e;
    }
  }
  $effect(() => void load());

  const tooMany = $derived(invites.length >= MAX_OPEN_INVITES);
  const room = $derived(
    list
      ? list.items.filter((p) => p.status === 'active').length + invites.length < list.max_users &&
          !tooMany
      : false,
  );
  const tz = $derived(settings.current?.tz ?? 'UTC');
  const at = (ms: number) =>
    new Intl.DateTimeFormat(i18n.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(ms),
    );
  const roleLabel = (r: 'admin' | 'member') => t(`people.role.${r}`);

  function ask(p: Person, a: PersonAction) {
    target = p;
    action = a;
    dialogOpen = true;
  }

  async function withdraw(i: InviteView) {
    withdrawing = i.id;
    withdrawFailure = null;
    try {
      await call('DELETE /api/people/invites/:id', { params: { id: i.id } });
      await load();
    } catch (e) {
      withdrawFailure = e;
    } finally {
      withdrawing = null;
    }
  }
</script>

<div class="stack">
  <aside class="honest" aria-label={t('people.title')}><p>{t('people.honest')}</p></aside>

  {#if failure}
    <ErrorState title={t('people.loadFailed')} error={failure} onretry={load} />
  {:else if list}
    <section class="surface block" aria-labelledby="invites-h">
      <header class="head">
        <h2 id="invites-h">{t('people.invites.title')}</h2>
        <Button variant="primary" icon="plus" disabled={!room} onclick={() => (inviteOpen = true)}>
          {t('people.invite.open')}
        </Button>
      </header>
      <p class="muted">{t('people.limit', { count: list.items.filter((p) => p.status === 'active').length + invites.length, max: list.max_users })}</p>
      {#if tooMany}<p class="muted">{t('people.invite.tooMany')}</p>
      {:else if !room}<p class="muted">{t('people.full', { max: list.max_users })}</p>{/if}
      {#if invites.length === 0}
        <p class="muted">{t('people.invites.empty')}</p>
      {:else}
        <ul class="plain">
          {#each invites as i (i.id)}
            <li>
              <span>{t('people.invites.line', { role: roleLabel(i.role), when: formatWhen(i.expires_at, tz) })}</span>
              <Button
                size="sm"
                loading={withdrawing === i.id}
                aria-label={t('people.invites.revokeNamed', { role: roleLabel(i.role), when: formatWhen(i.expires_at, tz) })}
                onclick={() => withdraw(i)}
              >
                {t('people.invites.revoke')}
              </Button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if withdrawFailure}<ErrorState error={withdrawFailure} compact />{/if}
    </section>

    <section class="stack" aria-labelledby="accounts-h">
      <h2 id="accounts-h">{t('people.title')}</h2>
      {#if list.items.length === 0}
        <EmptyState title={t('people.title')} />
      {:else}
        <ul class="plain cards">
          {#each list.items as p (p.id)}
            {@const label = p.display_name || p.username || ''}
            <li class="surface card">
              <div class="who">
                <h3>{label}</h3>
                <div class="badges">
                  {#if p.you}<Badge tone="accent">{t('people.you')}</Badge>{/if}
                  <Badge tone={p.role === 'admin' ? 'accent' : 'neutral'}>{roleLabel(p.role)}</Badge>
                  <Badge tone={p.status === 'active' ? 'success' : 'warning'}>{t(`people.status.${p.status}`)}</Badge>
                </div>
              </div>
              <dl>
                <div><dt>{t('people.row.username')}</dt><dd>{p.username ?? '—'}</dd></div>
                <div><dt>{t('people.row.lastLogin')}</dt><dd>{p.last_login_ms === null ? t('people.row.never') : at(p.last_login_ms)}</dd></div>
                <div><dt>{t('people.row.sessions')}</dt><dd>{t('people.row.devices', { count: p.sessions })}</dd></div>
                <div><dt>{t('people.row.attachments')}</dt><dd>{formatBytes(p.attachment_bytes)}</dd></div>
                <div><dt>{t('people.row.quota')}</dt><dd>{p.quota_bytes === null ? t('people.row.noLimit') : formatBytes(p.quota_bytes)}</dd></div>
              </dl>
              {#if !p.you}
                <div class="actions">
                  {#if p.status === 'active'}
                    <Button size="sm" aria-label={t('people.act.named', { action: t('people.act.disable'), name: label })} onclick={() => ask(p, 'disable')}>{t('people.act.disable')}</Button>
                    <Button size="sm" aria-label={t('people.act.named', { action: t('people.act.reset'), name: label })} onclick={() => ask(p, 'reset')}>{t('people.act.reset')}</Button>
                  {:else}
                    <Button size="sm" aria-label={t('people.act.named', { action: t('people.act.enable'), name: label })} onclick={() => ask(p, 'enable')}>{t('people.act.enable')}</Button>
                    <Button size="sm" variant="danger" aria-label={t('people.act.named', { action: t('people.act.remove'), name: label })} onclick={() => ask(p, 'remove')}>{t('people.act.remove')}</Button>
                  {/if}
                  <Button size="sm" aria-label={t('people.act.named', { action: t('people.act.role'), name: label })} onclick={() => ask(p, 'role')}>{t('people.act.role')}</Button>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
</div>

<InviteDialog bind:open={inviteOpen} oncreated={load} />
<PersonDialog bind:open={dialogOpen} person={target} {action} ondone={load} />

<style>
  .honest {
    padding: var(--sp-3) var(--sp-4);
    border-inline-start: 3px solid var(--c-accent);
    background: var(--c-paper);
    border-radius: 0 var(--r-md) var(--r-md) 0;
    font-size: var(--fs-sm);
  }
  .block,
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
  }
  .head,
  .who {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  h3 {
    font-size: var(--fs-md);
  }
  .muted {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  ul.plain {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  ul.plain:not(.cards) li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
  }
  .badges {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  dl {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr));
    gap: var(--sp-2) var(--sp-4);
    margin: 0;
    font-size: var(--fs-sm);
  }
  dt {
    color: var(--c-ink-muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
</style>
