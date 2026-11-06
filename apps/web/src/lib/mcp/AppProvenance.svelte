<script lang="ts">
  // Where an app came from and when (owner decision 19, ADR-0035): when it registered, was first approved and was last
  // used, and the rough network it registered from. Every fact is the server's record, none is the app's own word. The
  // network is a hint and says so: anyone can register an app from anywhere, and only a coarse label is ever kept.
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { plainName, viewTz } from './text.js';
  import { networkLabel } from './words.js';

  interface Props {
    registeredAt: string;
    approvedAt: string | null;
    lastUsedAt: string | null;
    /** `203.0.113.0/24`, `2001:db8:abcd::/48`, or null when it was not recorded. */
    from: string | null | undefined;
    /** Hosts the app sends the browser back to; left out where the screen already shows them in larger type. */
    hosts?: readonly string[] | undefined;
    /** Words for "never approved": a request still waiting says so differently from an app that was refused. */
    firstTime?: boolean;
  }
  let { registeredAt, approvedAt, lastUsedAt, from, hosts, firstTime = false }: Props = $props();

  const uid = $props.id();
  const tz = $derived(viewTz());
  const when = (ts: string) => formatWhen(ts, tz);
</script>

<div class="from">
  <h3 id="from-{uid}">{t('mcp.from.title')}</h3>
  <dl aria-labelledby="from-{uid}">
    <div>
      <dt>{t('mcp.from.registered')}</dt>
      <dd>{when(registeredAt)}</dd>
    </div>
    <div>
      <dt>{t('mcp.from.approved')}</dt>
      <dd>{approvedAt ? when(approvedAt) : t(firstTime ? 'mcp.from.notYetFirst' : 'mcp.from.notYet')}</dd>
    </div>
    <div>
      <dt>{t('mcp.from.lastUsed')}</dt>
      <dd>{lastUsedAt ? when(lastUsedAt) : t('mcp.from.never')}</dd>
    </div>
    <div>
      <dt>{t('mcp.from.where')}</dt>
      <dd class="net">{networkLabel(from)}</dd>
    </div>
    {#if hosts?.length}
      <div class="wide">
        <dt>{t('mcp.from.sends')}</dt>
        <dd class="net">{hosts.map((h) => plainName(h, 120)).join(', ')}</dd>
      </div>
    {/if}
  </dl>
  <p class="hint">{t('mcp.from.hint')}</p>
</div>

<style>
  .from {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  h3 {
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  dl {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(11rem, 1fr));
    gap: var(--sp-2) var(--sp-4);
    margin: 0;
  }
  dl > div {
    min-width: 0;
  }
  .wide {
    grid-column: 1 / -1;
  }
  dt {
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
  dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .net {
    font-family: var(--font-mono);
    font-size: var(--fs-sm);
  }
  .hint {
    margin: 0;
    font-size: var(--fs-xs);
    color: var(--c-ink-muted);
  }
</style>
