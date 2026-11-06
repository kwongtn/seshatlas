// Words for LLM-loop records: who wrote it (P2/P10), statuses, horizons, check-in dates.
import type { Author, Horizon } from '@seshatlas/core';
import { formatWhen, i18n, t } from '../i18n/index.svelte.js';
import { appNames } from '../mcp/apps.svelte.js';
import { plainName } from '../mcp/text.js';

/** "Written by you", or "Written by <name> (provider/model)" for model text. */
export function authorLabel(author: Author): string {
  if (author.type === 'human') return t('human.badge');
  const id = `${author.provider}/${author.model}`;
  const model = author.name && author.name !== author.model ? `${author.name} (${id})` : id;
  return t('llm.badgeNamed', { model });
}

/** A calendar date (YYYY-MM-DD) in the UI locale; date-only, so no time zone can shift it. */
export function formatDate(isoDate: string): string {
  return formatWhen(`${isoDate}T12:00:00Z`, 'UTC', { dateStyle: 'medium' });
}

export function horizonLabel(h: Pick<Horizon, 'kind' | 'from' | 'to' | 'relative'>): string {
  const from = h.from ? formatDate(h.from) : null;
  const to = h.to ? formatDate(h.to) : null;
  const range =
    from && to && from !== to
      ? t('llm.horizon.range', { from, to })
      : to
        ? t('llm.horizon.by', { date: to })
        : from
          ? t('llm.horizon.from', { date: from })
          : null;
  const parts = [
    h.relative ? t('llm.horizon.relative', { phrase: h.relative }) : null,
    range,
  ].filter((p): p is string => !!p);
  return parts.length ? parts.join(' · ') : t('llm.horizon.open');
}

/** Languages offered for an interpretation (the ones `detectLanguage` can tell apart). */
export const LANGUAGES = ['en', 'zh-CN', 'zh-TW', 'ja', 'ko', 'ms'] as const;

/** "English", "中文（中国）"… in the UI locale; `und` is "not sure". */
export function languageName(tag: string): string {
  if (tag === 'und') return t('llm.language.und');
  try {
    return new Intl.DisplayNames([i18n.locale], { type: 'language' }).of(tag) ?? tag;
  } catch {
    return tag;
  }
}

/** Check-in date of a prediction, in the reading's zone. */
export function checkInLabel(ts: string | null, tz: string): string {
  return ts
    ? t('llm.checkIn', { date: formatWhen(ts, tz, { dateStyle: 'medium' }) })
    : t('llm.checkInNone');
}

/** A tool response to a connected app (not a bundle): the server records it with no prompt template. */
export const isToolCall = (rec: { destination: string; prompt_ref: unknown }) =>
  rec.destination.startsWith('mcp:') && rec.prompt_ref === null;

/** Where an export went: "Copied", "Downloaded", or "Sent to <app> by a tool call" (the app by its name). */
export function destinationLabel(rec: { destination: string; prompt_ref: unknown }): string {
  if (!rec.destination.startsWith('mcp:'))
    return t('llm.destination', { destination: rec.destination });
  void appNames.load().catch(() => {});
  const name = appNames.get(rec.destination.slice(4));
  const client =
    name === undefined ? '…' : name === null ? t('llm.appGone') : plainName(name) || '?';
  return t(isToolCall(rec) ? 'llm.destination.mcpTool' : 'llm.destination.mcp', { client });
}
