<script lang="ts" module>
  import type { GrantableScope } from '@seshatlas/core';
  import type { ScopeLike } from './scopes.js';

  export interface PickerGroup {
    id: string;
    title: string;
    note?: string | undefined;
    scopes: readonly ScopeLike[];
    /** Folded away until opened (it opens by itself when something inside is ticked). */
    fold?: boolean;
    /**
     * Powerful permissions in this group that the app asked for and that start unticked: each says so in its row
     * ("The app asked for this. It is powerful: tick it only if you mean to.").
     */
    caution?: readonly GrantableScope[] | undefined;
  }
</script>

<script lang="ts">
  // What an app may do, as checkboxes, each with its risk and a sentence saying what it reaches. By default
  // they are grouped by topic; a caller can pass its own `groups` (asked for / already has / also give it).
  // High-risk rows come last in their group, tinted and marked. The person can only pick from what is listed.
  import Badge from '../components/Badge.svelte';
  import Icon from '../components/Icon.svelte';
  import { t } from '../i18n/index.svelte.js';
  import RiskBadge from './RiskBadge.svelte';
  import { byRisk, groupScopes, isPrivate, isWrite, riskOf, scopeKey } from './scopes.js';

  interface Props {
    scopes?: readonly ScopeLike[];
    groups?: readonly PickerGroup[];
    selected: GrantableScope[];
    legend: string;
    hint?: string | undefined;
    disabled?: boolean;
  }
  const uid = $props.id();
  let { scopes = [], groups, selected = $bindable(), legend, hint, disabled = false }: Props = $props();

  const shown = $derived<PickerGroup[]>(
    groups
      ? [...groups]
      : groupScopes(scopes).map((g) => ({
          id: g.group,
          title: t('mcp.scope.group', { group: g.group }),
          scopes: g.items,
        })),
  );
  // The order of what is sent: the catalogue's, or (with groups) the groups' in turn.
  const order = $derived(groups ? shown.flatMap((g) => g.scopes.map((s) => s.scope)) : scopes.map((s) => s.scope));

  function toggle(scope: GrantableScope, on: boolean) {
    const next = new Set(selected);
    if (on) next.add(scope);
    else next.delete(scope);
    selected = order.filter((s) => next.has(s));
  }
</script>

{#snippet rows(list: readonly ScopeLike[], caution: readonly GrantableScope[] = [])}
  {#each byRisk(list) as s (s.scope)}
    {@const risk = s.risk ? riskOf(s) : null}
    {@const key = scopeKey(s.scope)}
    {@const careful = caution.includes(s.scope)}
    {@const described = [
      `sp-${uid}-${key}-d`,
      risk ? `sp-${uid}-${key}-r` : '',
      careful ? `sp-${uid}-${key}-c` : '',
    ]
      .filter(Boolean)
      .join(' ')}
    <div class="row" class:checked={selected.includes(s.scope)} class:high={risk === 'high'}>
      <input
        id="sp-{uid}-{key}"
        type="checkbox"
        checked={selected.includes(s.scope)}
        {disabled}
        aria-describedby={described}
        onchange={(e) => toggle(s.scope, e.currentTarget.checked)}
      />
      <label for="sp-{uid}-{key}">{t('mcp.scope.label', { scope: key })}</label>
      {#if risk}
        <span class="risk" id="sp-{uid}-{key}-r">
          <RiskBadge {risk} />
        </span>
      {/if}
      <p class="desc" id="sp-{uid}-{key}-d">
        {#if isPrivate(s.scope) && !risk}<Badge tone="warning" icon="lock">{t('mcp.scope.private')}</Badge>{/if}
        {#if isWrite(s.scope)}<Badge tone="accent" icon="inbox">{t('mcp.scope.writes')}</Badge>{/if}
        {t('mcp.scope.hint', { scope: key })}
      </p>
      {#if careful}
        <p class="caution" id="sp-{uid}-{key}-c">
          <Icon name="alert" size={16} />
          <span>{t('mcp.scope.askedPowerful')}</span>
        </p>
      {/if}
    </div>
  {/each}
{/snippet}

<fieldset class="picker" aria-describedby={hint ? `sp-${uid}-hint` : undefined}>
  <legend>{legend}</legend>
  {#if hint}<p class="hint" id="sp-{uid}-hint">{hint}</p>{/if}
  {#each shown as g (g.id)}
    {#if g.fold}
      <details class="group fold" open={g.scopes.some((s) => selected.includes(s.scope)) || undefined}>
        <summary>
          <span>{g.title}</span>
          <span class="n">{t('mcp.scope.count', { count: g.scopes.length })}</span>
        </summary>
        {#if g.note}<p class="hint">{g.note}</p>{/if}
        <div class="rows" role="group" aria-label={g.title}>{@render rows(g.scopes, g.caution)}</div>
      </details>
    {:else if g.scopes.length > 0}
      <div class="group" role="group" aria-labelledby="sp-{uid}-{g.id}">
        <h3 id="sp-{uid}-{g.id}">{g.title}</h3>
        {#if g.note}<p class="hint">{g.note}</p>{/if}
        {@render rows(g.scopes, g.caution)}
      </div>
    {/if}
  {/each}
  {#if selected.length === 0}<p class="error" role="alert">{t('mcp.scope.none')}</p>{/if}
</fieldset>

<style>
  .picker {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .group,
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  h3 {
    font-family: var(--font-sans);
    font-size: var(--fs-xs);
    font-weight: var(--fw-semibold);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--c-ink-muted);
  }
  .fold {
    border: 1px dashed var(--c-line-strong);
    border-radius: var(--r-md);
    padding: 0 var(--sp-3);
  }
  .fold[open] {
    padding-bottom: var(--sp-3);
  }
  summary {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-1) var(--sp-3);
    min-height: var(--tap);
    cursor: pointer;
    font-weight: var(--fw-medium);
  }
  summary:focus-visible {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
    border-radius: var(--r-sm);
  }
  .n {
    font-size: var(--fs-sm);
    font-weight: var(--fw-regular);
    color: var(--c-ink-muted);
  }
  .rows {
    margin-top: var(--sp-2);
  }
  .row {
    position: relative;
    display: grid;
    grid-template-columns: auto 1fr auto;
    column-gap: var(--sp-3);
    align-items: center;
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  .row.checked {
    border-color: var(--c-line-strong);
  }
  /* Tinted and last in its group: the ones that reach private details or write cannot pass for the rest. */
  .row.high {
    border-color: var(--c-warning);
    border-inline-start-width: 4px;
    background: var(--c-warning-soft);
  }
  .row:has(input:focus-visible) {
    outline: 2px solid var(--c-accent);
    outline-offset: 1px;
  }
  /* Above the label's click-anywhere overlay, so the control itself is what a pointer hits. */
  input {
    position: relative;
    z-index: 1;
    width: 1.1rem;
    height: 1.1rem;
    margin: 0;
  }
  label {
    display: flex;
    align-items: center;
    min-height: var(--tap);
    font-weight: var(--fw-medium);
    cursor: pointer;
  }
  /* The whole row takes the click; the label stays the checkbox's name. */
  label::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  .risk {
    pointer-events: none;
  }
  .desc {
    grid-column: 2 / -1;
    margin-top: calc(-1 * var(--sp-2));
    padding-bottom: var(--sp-1);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .row.high .desc {
    color: var(--c-ink);
  }
  /* Said in words and with a mark, next to the unticked box: a colour alone would not be enough. */
  .caution {
    grid-column: 2 / -1;
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
    margin: 0;
    padding-bottom: var(--sp-1);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    color: var(--c-ink);
  }
  .caution :global(svg) {
    flex: none;
    margin-top: 0.15em;
  }
  .hint {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .error {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
    color: var(--c-danger);
  }
</style>
