<script lang="ts" module>
  import { PACK_ISSUE_CODES, type ProblemDetail } from '@seshatlas/core';

  export interface PackIssue {
    code: string;
    severity: 'error' | 'warning';
    message: string;
    hint?: string | undefined;
    file?: string | undefined;
    line?: number | undefined;
    column?: number | undefined;
  }

  /** A PACK_INVALID finding carries no severity; the stable code table has it (unknown codes block). */
  export function issueFromProblem(d: ProblemDetail): PackIssue {
    const known = PACK_ISSUE_CODES[d.code as keyof typeof PACK_ISSUE_CODES] as
      | readonly [PackIssue['severity'], string]
      | undefined;
    return { ...d, severity: known?.[0] ?? 'error', message: d.detail };
  }
</script>

<script lang="ts">
  // Validator findings grouped by file, errors first; the server's text is English.
  import Badge from '../components/Badge.svelte';
  import { compareText, t } from '../i18n/index.svelte.js';

  interface Props {
    issues: readonly PackIssue[];
  }
  let { issues }: Props = $props();

  const rank = (i: PackIssue) => (i.severity === 'error' ? 0 : 1);
  const groups = $derived.by(() => {
    const byFile = new Map<string, PackIssue[]>();
    for (const i of issues) byFile.set(i.file ?? '', [...(byFile.get(i.file ?? '') ?? []), i]);
    return [...byFile]
      .map(([file, list]) => ({
        file,
        list: [...list].sort((a, b) => rank(a) - rank(b)),
        errors: list.some((i) => i.severity === 'error'),
      }))
      .sort((a, b) => Number(b.errors) - Number(a.errors) || compareText(a.file, b.file));
  });
  const errors = $derived(issues.filter((i) => i.severity === 'error').length);
</script>

<div class="report">
  <p class="summary">{t('settings.packs.summary', { errors, warnings: issues.length - errors })}</p>
  {#each groups as g (g.file)}
    <section class="file">
      <h4>{#if g.file}<code>{g.file}</code>{:else}{t('settings.packs.wholePack')}{/if}</h4>
      <ul>
        {#each g.list as issue, n (n)}
          <li>
            <div class="head">
              <Badge tone={issue.severity === 'error' ? 'danger' : 'warning'} icon={issue.severity === 'error' ? 'alert' : 'info'}>
                {t(`settings.packs.severity.${issue.severity}`)}
              </Badge>
              <span class="msg">{issue.message}</span>
            </div>
            <p class="where meta">
              {#if issue.line !== undefined}
                <span>{issue.column !== undefined ? t('settings.packs.lineColumn', { line: issue.line, column: issue.column }) : t('settings.packs.line', { line: issue.line })}</span>
              {/if}
              <code>{issue.code}</code>
            </p>
            {#if issue.hint}<p class="hint">{issue.hint}</p>{/if}
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>

<style>
  .report {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .summary {
    font-weight: var(--fw-medium);
  }
  .file {
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    overflow: hidden;
  }
  h4 {
    padding: var(--sp-2) var(--sp-4);
    background: var(--c-paper-sunken);
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
    overflow-wrap: anywhere;
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    padding: var(--sp-3) var(--sp-4);
  }
  li + li {
    border-top: 1px solid var(--c-line);
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2);
  }
  .msg {
    overflow-wrap: anywhere;
  }
  .where {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-3);
  }
  code {
    font-family: var(--font-mono);
    font-size: var(--fs-xs);
  }
  h4 code {
    font-size: var(--fs-sm);
  }
  .hint {
    font-size: var(--fs-sm);
  }
</style>
