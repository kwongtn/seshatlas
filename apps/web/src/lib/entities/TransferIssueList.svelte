<script lang="ts">
  // The findings of an import check, in plain words. Each line says its severity in words next to an icon, never by colour alone.
  // The codes are the server's stable machine codes (core `TRANSFER_ISSUE_CODES`); one this build does not know gets a safe
  // generic line, so an older page never shows a bare code as the whole message.
  import Icon from '../components/Icon.svelte';
  import { formatWhen, type MessageKey, t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';

  export interface TransferIssueLine {
    code: string;
    severity: string;
    params?: Record<string, string | number> | undefined;
  }
  interface Props {
    issues: readonly TransferIssueLine[];
  }
  let { issues }: Props = $props();

  const KNOWN = new Set([
    'ID_EXISTS_HERE',
    'NAME_MATCH_OTHER',
    'NAME_IS_PSEUDONYM',
    'TYPE_MISMATCH',
    'TARGET_TRASHED',
    'TARGET_UNKNOWN',
    'DECISION_UNKNOWN',
    'PURGED_HERE',
    'PLACEHOLDER_STUB',
    'CONSENT_RESET',
    'CLIENT_NOT_MERGED',
    'CLIENT_NOT_IMPORTED',
    'CONTACT_NOT_IMPORTED',
    'ALIASES_TRUNCATED',
    'LINKS_DROPPED',
    'MENTIONS_DROPPED',
    'PACK_MISSING',
    'QUOTA_EXCEEDED',
    'ALREADY_IMPORTED',
    'AGENT_TEXT_PENDING',
    'CONSENT_REFUSAL_KEPT',
    'SESSIONS_NOT_IMPORTED',
    'PHOTO_SKIPPED',
  ]);
  const tz = $derived(settings.current?.tz ?? Intl.DateTimeFormat().resolvedOptions().timeZone);

  function words(i: TransferIssueLine): string {
    if (!KNOWN.has(i.code)) return t('entities.transfer.import.issue.unknown', { code: i.code });
    const params = { ...i.params };
    if (typeof params.at === 'string') params.at = formatWhen(params.at, tz);
    // A pseudonym clash is blocking for the entry's own name and only a count for aliases left out of a merge.
    const suffix = i.code === 'NAME_IS_PSEUDONYM' && params.count !== undefined ? '.alias' : '';
    return t(`entities.transfer.import.issue.${i.code}${suffix}` as MessageKey, params);
  }
  const severity = (i: TransferIssueLine) =>
    i.severity === 'blocking' || i.severity === 'warning' ? i.severity : 'info';
</script>

<ul class="issues">
  {#each issues as i, n (n)}
    <li class={severity(i)}>
      <Icon name={severity(i) === 'info' ? 'info' : 'alert'} size={18} />
      <span>
        <strong class="sev">{t('entities.transfer.import.severity', { severity: severity(i) })}.</strong>
        {words(i)}
      </span>
    </li>
  {/each}
</ul>

<style>
  .issues {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    gap: var(--sp-2);
    align-items: flex-start;
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  li.warning {
    background: var(--c-warning-soft);
  }
  li.blocking {
    background: var(--c-danger-soft);
    border: 1px solid color-mix(in srgb, var(--c-danger) 35%, transparent);
  }
  .sev {
    font-weight: var(--fw-medium);
  }
</style>
