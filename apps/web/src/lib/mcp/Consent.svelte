<script lang="ts">
  // The consent screen for an app that asked to connect (SPEC 11.1, ADR-0021). Everything shown comes
  // from the server's record of the request; the app's name is untrusted text and is only ever text.
  // Nothing is approved by default timing or by leaving the page: approving is the Approve button.
  import type {
    GrantableScope,
    OAuthRequestView,
    RedactionProfile,
    ScopeInfo,
  } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Page from '../components/Page.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import Switch from '../components/Switch.svelte';
  import Titled from '../components/Titled.svelte';
  import { errorCode } from '../errors.js';
  import Hint from '../help/Hint.svelte';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import AccountBanner from './AccountBanner.svelte';
  import AppProvenance from './AppProvenance.svelte';
  import Callout from './Callout.svelte';
  import HighConfirm from './HighConfirm.svelte';
  import ProfilePicker from './ProfilePicker.svelte';
  import ScopePicker, { type PickerGroup } from './ScopePicker.svelte';
  import { riskOf } from './scopes.js';
  import { leadsTo, leave, nameOr, plainName, viewTz } from './text.js';
  import { scopeList } from './words.js';

  interface Props {
    /** The `request` query value; empty when the link was cut short. */
    requestId: string;
  }
  let { requestId }: Props = $props();

  const request = resource<OAuthRequestView | null>((signal) =>
    requestId
      ? call('GET /api/oauth/requests/:id', { params: { id: requestId }, signal })
      : Promise.resolve(null),
  );

  type Phase = 'choose' | 'approved' | 'denied' | 'refused' | 'closed' | 'foreign';
  let phase = $state<Phase>('choose');
  let busy = $state<'approve' | 'deny' | null>(null);
  let failure = $state.raw<unknown>(null);
  let target = $state('');
  let heading = $state<HTMLElement>();

  let scopes = $state<GrantableScope[]>([]);
  let profile = $state<RedactionProfile>('pseudonymize');
  let seeClients = $state(false);
  let seeded: string | null = null;

  // The server's defaults, once: what it asked for ticked except the powerful permissions (the owner ticks those on
  // purpose, ADR-0035), what a returning app holds ticked, the profile it says will apply.
  $effect(() => {
    const v = request.data;
    if (!v || untrack(() => seeded) === v.id) return;
    seeded = v.id;
    scopes = [...v.scopes_default];
    profile = v.redaction_profile_default;
    seeClients = v.can_see_clients_default;
  });

  const closed = $derived(
    phase === 'closed' ||
      (request.error !== undefined &&
        ['OAUTH_REQUEST_CLOSED', 'NOT_FOUND'].includes(errorCode(request.error) ?? '')),
  );
  // The app was set up by another account on this server: this one cannot authorise it (T8).
  const foreign = $derived(phase === 'foreign' || errorCode(request.error) === 'APP_FOREIGN_USER');
  const missing = $derived(!requestId);

  // The server answers "closed" also when MCP was switched off since the request began (for the whole server, or for this
  // account alone): say so honestly.
  let mcpOff = $state<{ operator: boolean; own: boolean } | null>(null);
  let askedStatus = false;
  $effect(() => {
    if (!closed || askedStatus) return;
    askedStatus = true;
    call('GET /api/mcp/status').then(
      (s) => {
        if (!s.enabled)
          mcpOff = {
            operator: s.locked_by_operator === true,
            own: s.instance_enabled === true && s.personal_enabled === false,
          };
      },
      () => {},
    );
  });

  // "Not you? Switch account": give up the request this account opened, so the account the person signs in as next can open it.
  const release = () =>
    call('POST /api/oauth/requests/:id/release', { params: { id: requestId } }).then(() => {});
  const name = $derived(
    request.data ? nameOr(request.data.client_name, t('mcp.appName.unknown')) : '',
  );
  const host = $derived(request.data ? plainName(request.data.redirect_host, 200) : '');

  async function settle() {
    await tick();
    heading?.focus();
  }

  async function decide(kind: 'approve' | 'deny') {
    const v = request.data;
    if (!v || busy) return;
    busy = kind;
    failure = null;
    try {
      const { redirect_to } = await call('POST /api/oauth/requests/:id/decision', {
        params: { id: v.id },
        body:
          kind === 'deny'
            ? { decision: 'deny' }
            : {
                decision: 'approve',
                scopes,
                redaction_profile: profile,
                can_see_clients: seeClients,
              },
      });
      // Only ever follow an answer that leads back to the address the app registered.
      if (!leadsTo(redirect_to, v.redirect_uri)) {
        phase = 'refused';
      } else {
        target = redirect_to;
        phase = kind === 'approve' ? 'approved' : 'denied';
        leave.to(redirect_to);
      }
      await settle();
    } catch (e) {
      if (errorCode(e) === 'OAUTH_REQUEST_CLOSED') {
        phase = 'closed';
        await settle();
      } else if (errorCode(e) === 'APP_FOREIGN_USER') {
        phase = 'foreign';
        await settle();
      } else failure = e;
    } finally {
      busy = null;
    }
  }

  const current = $derived(request.data?.current ?? null);

  // What is offered: what it asked for, what a returning app already holds, and (folded away) the rest of the
  // catalogue for "also give it". Only the first two are ticked when the screen opens, and of what it asked for
  // the server leaves the powerful ones out (`scopes_default`).
  const requested = $derived(request.data?.scopes_requested ?? []);
  const grantable = $derived<readonly ScopeInfo[]>(request.data?.scopes_grantable ?? requested);
  const askedIds = $derived(requested.map((s) => s.scope));
  const heldIds = $derived(current?.scopes ?? []);
  // Powerful permissions the app asked for and does not hold: they start unticked and say so in their row.
  const caution = $derived(
    requested.filter((s) => riskOf(s) === 'high' && !heldIds.includes(s.scope)).map((s) => s.scope),
  );
  const unticked = $derived(caution.filter((s) => !scopes.includes(s)).length);
  const groups = $derived.by<PickerGroup[]>(() => {
    const heldOnly = grantable.filter(
      (s) => heldIds.includes(s.scope) && !askedIds.includes(s.scope),
    );
    const rest = grantable.filter((s) => !heldIds.includes(s.scope) && !askedIds.includes(s.scope));
    return [
      {
        id: 'asked',
        title: t(
          request.data?.scope_source === 'default'
            ? 'mcp.consent.group.default'
            : 'mcp.consent.group.asked',
        ),
        scopes: requested,
        caution,
      },
      ...(heldOnly.length
        ? [
            {
              id: 'has',
              title: t('mcp.consent.group.has'),
              note: t('mcp.consent.group.hasNote'),
              scopes: heldOnly,
            },
          ]
        : []),
      ...(rest.length
        ? [
            {
              id: 'more',
              title: t('mcp.consent.group.more'),
              note: t('mcp.consent.group.moreNote'),
              scopes: rest,
              fold: true,
            },
          ]
        : []),
    ];
  });
  const beyond = $derived(
    scopes.filter((s) => !askedIds.includes(s) && !heldIds.includes(s)).length,
  );
  const highCount = $derived(
    scopes.filter((s) => riskOf(grantable.find((g) => g.scope === s) ?? { scope: s }) === 'high')
      .length,
  );
  // Powerful permissions about to be given that the app does not hold yet: Approve asks a second time (ADR-0053).
  const newHigh = $derived(
    scopes.filter(
      (s) =>
        !heldIds.includes(s) &&
        riskOf(grantable.find((g) => g.scope === s) ?? { scope: s }) === 'high',
    ),
  );
  let confirmOpen = $state(false);
  const newScopes = $derived(request.data?.scopes_new ?? []);
</script>

{#snippet ended(title: string, body: string, note?: string)}
  <div class="surface ended stack" role="status">
    <h2 bind:this={heading} tabindex="-1">{title}</h2>
    <p>{body}</p>
    {#if note}<p class="meta">{note}</p>{/if}
    <div class="cluster">
      <Button href={resolve('/settings/apps')} icon="shield">{t('mcp.consent.apps')}</Button>
    </div>
  </div>
{/snippet}

<Page
  title={t('mcp.consent.title')}
  eyebrow={t('mcp.consent.eyebrow')}
  lead={missing || closed ? undefined : t('mcp.consent.lead')}
  width="narrow"
>
  {#if !missing}
    <AccountBanner beforeSwitch={release} />
  {/if}
  {#if missing}
    {@render ended(t('mcp.consent.missing.title'), t('mcp.consent.missing.body'))}
  {:else if foreign}
    {@render ended(t('mcp.consent.foreign.title'), t('mcp.consent.foreign.body'))}
  {:else if closed && mcpOff}
    {@render ended(
      t('mcp.consent.off.title'),
      t(
        mcpOff.operator
          ? 'mcp.consent.off.operator'
          : mcpOff.own
            ? 'mcp.consent.off.own'
            : 'mcp.consent.off.body',
      ),
    )}
  {:else if closed}
    {@render ended(t('mcp.consent.closed.title'), t('mcp.consent.closed.body'), t('mcp.consent.closed.account'))}
  {:else if request.loading && !request.data}
    <Skeleton lines={8} />
  {:else if request.error}
    <ErrorState error={request.error} onretry={request.retry} />
  {:else if request.data}
    {@const v = request.data}
    {#if phase === 'approved' || phase === 'denied'}
      <div class="surface ended stack" role="status">
        <h2 bind:this={heading} tabindex="-1">{t(`mcp.consent.${phase}.title`)}</h2>
        <p>{t(`mcp.consent.${phase}.body`, { host })}</p>
        <div class="cluster">
          <Button href={target} variant="primary" iconEnd="external">{t('mcp.consent.continue', { host })}</Button>
        </div>
      </div>
    {:else if phase === 'refused'}
      <div class="surface ended stack" role="alert">
        <h2 bind:this={heading} tabindex="-1">{t('mcp.consent.refused.title')}</h2>
        <p>{t('mcp.consent.refused.body', { host })}</p>
        <div class="cluster">
          <Button href={resolve('/settings/apps')} icon="shield">{t('mcp.consent.apps')}</Button>
        </div>
      </div>
    {:else}
      <div class="stack">
        {#if v.first_time}
          <Callout tone="warning" icon="alert" title={t('mcp.consent.new.title')}>
            <p>{t('mcp.consent.new.body')}</p>
          </Callout>
        {:else if current && newScopes.length > 0}
          <Callout title={t('mcp.consent.step.title', { has: scopeList(current.scopes), asks: scopeList(newScopes) })}>
            <p>
              {t('mcp.consent.step.body', {
                profile: t('mcp.profile.short', { profile: current.redaction_profile }),
                clients: current.can_see_clients ? t('mcp.consent.clientsAllowed') : t('mcp.consent.clientsHidden'),
              })}
            </p>
          </Callout>
        {:else if current}
          <Callout title={t('mcp.consent.returning.title')}>
            <p>
              {t('mcp.consent.returning.body', {
                permissions: t('mcp.scope.count', { count: current.scopes.length }),
                profile: t('mcp.profile.short', { profile: current.redaction_profile }),
                clients: current.can_see_clients ? t('mcp.consent.clientsAllowed') : t('mcp.consent.clientsHidden'),
              })}
            </p>
          </Callout>
        {/if}

        <section class="surface block stack" aria-labelledby="c-app">
          <h2 id="c-app">{t('mcp.consent.app')}</h2>
          <dl>
            <div>
              <dt>{t('mcp.consent.name')}</dt>
              <dd>
                <bdi class="name">{name}</bdi>
                <span class="meta">{t('mcp.consent.nameHint')}</span>
              </dd>
            </div>
            <div>
              <dt>{t('mcp.consent.sendsTo')} <Hint term="app:redirect-address" /></dt>
              <dd>
                <strong class="host">{host}</strong>
                <span class="meta addr">{t('mcp.consent.fullAddress', { uri: plainName(v.redirect_uri, 300) })}</span>
              </dd>
            </div>
          </dl>
          {#if v.redirect_is_loopback}
            <Callout tone="warning"><p>{t('mcp.consent.loopback')}</p></Callout>
          {/if}
          {#if v.provenance}
            <AppProvenance
              registeredAt={v.provenance.registered_at}
              approvedAt={v.provenance.approved_at}
              lastUsedAt={v.provenance.last_used_at}
              from={v.provenance.registered_from}
              firstTime={v.first_time}
            />
          {/if}
          <p class="check">{t('mcp.consent.checkIt')}</p>
        </section>

        <form
          class="stack"
          novalidate
          onsubmit={(e) => {
            e.preventDefault();
            if (newHigh.length) confirmOpen = true;
            else void decide('approve');
          }}
        >
          <section class="surface block stack" aria-labelledby="c-perm">
            <Titled term="app:scope">
              <h2 id="c-perm">{t('mcp.consent.permissions')}</h2>
            </Titled>
            <p class="source">
              {t(v.scope_source === 'default' ? 'mcp.consent.source.default' : 'mcp.consent.source.requested', {
                list: scopeList(askedIds) || t('mcp.consent.nothing'),
              })}
            </p>
            {#if caution.length}
              <p class="source">{t('mcp.consent.powerful', { count: caution.length, unticked })}</p>
            {/if}
            <ScopePicker
              {groups}
              bind:selected={scopes}
              legend={t('mcp.consent.permissionsLead')}
              disabled={busy !== null}
            />
            <p class="tally" role="status">
              {t('mcp.consent.tally', { count: scopes.length, beyond, high: highCount })}
            </p>
            <p class="meta">{t('mcp.scope.never')}</p>
          </section>

          <section class="surface block stack" aria-labelledby="c-priv">
            <h2 id="c-priv">{t('mcp.consent.privacy')}</h2>
            <ProfilePicker bind:value={profile} disabled={busy !== null} />
            <Switch
              label={t('mcp.clients.label')}
              hint={t('mcp.clients.hint')}
              bind:checked={seeClients}
              disabled={busy !== null}
            />
            <p class="meta">{t('mcp.consent.limit', { count: v.rate_limit_per_min })}</p>
          </section>

          {#if failure}<ErrorState error={failure} compact />{/if}

          <div class="decide stack">
            <div class="buttons">
              <Button size="lg" loading={busy === 'deny'} disabled={busy === 'approve'} onclick={() => decide('deny')}>
                {t('mcp.consent.deny')}
              </Button>
              <Button
                size="lg"
                type="submit"
                variant="primary"
                icon="check"
                loading={busy === 'approve'}
                disabled={scopes.length === 0 || busy === 'deny'}
                aria-describedby={scopes.length === 0 ? 'c-approve-off' : undefined}
              >
                {t('mcp.consent.approve')}
              </Button>
            </div>
            {#if scopes.length === 0}
              <p class="meta" id="c-approve-off">{t('mcp.consent.approveOff')}</p>
            {/if}
            <p class="meta">{t('mcp.consent.decisionHint', { host })}</p>
            <p class="meta">{t('mcp.consent.expires', { when: formatWhen(v.expires_at, viewTz()) })}</p>
          </div>
        </form>
      </div>
    {/if}
  {/if}
</Page>

<HighConfirm
  bind:open={confirmOpen}
  {name}
  scopes={newHigh}
  onconfirm={() => {
    confirmOpen = false;
    void decide('approve');
  }}
/>

<style>
  .block {
    padding: var(--sp-5);
  }
  .ended {
    padding: var(--sp-5);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  h2:focus {
    outline: none;
  }
  dl {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    margin: 0;
  }
  dt {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  dd {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    margin: 0;
    min-width: 0;
  }
  .name {
    font-family: var(--font-serif);
    font-size: var(--fs-lg);
    overflow-wrap: anywhere;
  }
  .host {
    font-family: var(--font-mono);
    font-size: var(--fs-lg);
    font-weight: var(--fw-semibold);
    overflow-wrap: anywhere;
  }
  .addr {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
    overflow-wrap: anywhere;
  }
  .check {
    font-weight: var(--fw-medium);
  }
  .source {
    margin: 0;
  }
  .tally {
    margin: 0;
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .decide {
    --stack-gap: var(--sp-2);
    padding-top: var(--sp-2);
  }
  .buttons {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: var(--sp-3);
  }
</style>
