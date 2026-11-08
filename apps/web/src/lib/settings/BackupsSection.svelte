<script lang="ts">
  // Backups (SPEC §14.2): what the nightly job did, a "Back up now" button, the archives, and the
  // schedule (on/off, time, how many to keep). The job itself runs inside the server.
  import type { BackupStatus, JobRun } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Icon from '../components/Icon.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import Switch from '../components/Switch.svelte';
  import TextInput from '../components/TextInput.svelte';
  import Hint from '../help/Hint.svelte';
  import { formatNumber, formatWhen, t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import { formatBytes } from './ops.js';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings, sectionSave } from './save.svelte.js';

  const status = resource(() => call('GET /api/backups'));
  let running = $state(false);
  let failure = $state.raw<unknown>(null);

  async function runNow() {
    running = true;
    failure = null;
    try {
      const r = await call('POST /api/backups/run');
      toasts.show(t('ops.backups.done', { name: r.name, size: formatBytes(r.bytes) }), {
        tone: 'success',
      });
      status.retry();
    } catch (e) {
      failure = e;
    } finally {
      running = false;
    }
  }

  const initial = loadedSettings();
  const saver = sectionSave();
  let enabled = $state(initial.backup_enabled);
  let time = $state(initial.backup_time);
  let keep = $state(String(initial.backup_keep));
  let timeError = $state<string>();
  let keepError = $state<string>();

  async function saveSchedule(form: HTMLFormElement) {
    timeError = /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? undefined : t('ops.nightly.timeInvalid');
    const n = Number(keep);
    keepError = Number.isInteger(n) && n >= 1 && n <= 60 ? undefined : t('ops.nightly.keepInvalid');
    if (timeError || keepError) {
      await tick(); // the fields mark themselves invalid on the next render
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    // retry() reloads without leaving an unhandled rejection if the page is left meanwhile
    if (
      await saver.save(
        { backup_enabled: enabled, backup_time: time, backup_keep: n },
        { root: form },
      )
    )
      status.retry(); // the next run and the list follow the new schedule
  }
</script>

{#snippet job(run: JobRun | null, tz: string)}
  {#if !run}
    <span class="meta">{t('ops.backups.never')}</span>
  {:else}
    <span class="job">
      <Badge tone={run.ok ? 'success' : 'danger'} icon={run.ok ? 'check' : 'alert'}>
        {run.ok ? t('ops.job.ok') : t('ops.job.failed')}
      </Badge>
      {t('ops.job.line', { when: formatWhen(run.at, tz), how: run.trigger === 'schedule' ? t('ops.job.schedule') : t('ops.job.manual') })}
      {#if run.ok && run.bytes !== null}, {formatBytes(run.bytes)}{/if}
    </span>
    {#if !run.ok && run.error}<p class="reason">{t('ops.job.error', { error: run.error })}</p>{/if}
  {/if}
{/snippet}

{#snippet overview(s: BackupStatus)}
  <dl>
    <div class="row">
      <dt>{t('ops.backups.next')}</dt>
      <dd>{s.next_run_at ? formatWhen(s.next_run_at, s.tz) : t('ops.backups.off')}</dd>
    </div>
    <div class="row">
      <dt>{t('ops.backups.lastBackup')}</dt>
      <dd>{@render job(s.backup, s.tz)}</dd>
    </div>
    <div class="row">
      <dt>{t('ops.backups.lastMirror')}</dt>
      <dd>{@render job(s.mirror, s.tz)}</dd>
    </div>
  </dl>
  <!-- A quiet status line (decision 16), not a banner: nothing else in the app mentions it. -->
  <p class="status" class:plain={!s.encrypted}>
    <Icon name={s.encrypted ? 'check' : 'alert'} size={18} />
    <span>
      {s.encrypted ? t('ops.backups.encrypted') : t('ops.backups.plain')}
      {#if !s.encrypted}<span class="how">{t('ops.backups.plainHow')}</span>{/if}
    </span>
    <Hint term="app:age-encryption" />
  </p>
  <div class="cluster">
    <Button icon="download" loading={running} onclick={runNow}>{t('ops.backups.run')}</Button>
  </div>
  {#if failure}<ErrorState error={failure} onretry={runNow} compact />{/if}

  <h3>{t('ops.backups.listTitle', { count: formatNumber(s.items.length) })}</h3>
  {#if s.items.length === 0}
    <p class="meta">{t('ops.backups.empty')}</p>
  {:else}
    <div class="scroll">
      <table>
        <thead>
          <tr>
            <th scope="col">{t('ops.backups.col.name')}</th>
            <th scope="col">{t('ops.backups.col.when')}</th>
            <th scope="col" class="num">{t('ops.backups.col.size')}</th>
          </tr>
        </thead>
        <tbody>
          {#each s.items as item (item.name)}
            <tr>
              <td class="name">
                <code>{item.name}</code>
                {#if item.encrypted}<Badge tone="accent" icon="lock">{t('ops.backups.enc')}</Badge>{/if}
              </td>
              <td>{formatWhen(item.created_at, s.tz)}</td>
              <td class="num">{formatBytes(item.bytes)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="meta">{t('ops.backups.listHint', { keep: formatNumber(s.keep) })}</p>
  {/if}
{/snippet}

<SettingsSection id="backups" title={t('ops.backups.title')} lead={t('ops.backups.lead')}>
  <div aria-live="polite">
    {#if status.data}
      {@render overview(status.data)}
    {:else if status.error}
      <ErrorState error={status.error} onretry={status.retry} compact />
    {:else}
      <Skeleton lines={4} />
    {/if}
  </div>
</SettingsSection>

<SettingsSection
  id="nightly"
  title={t('ops.nightly.title')}
  lead={t('ops.nightly.lead')}
  onsave={saveSchedule}
  busy={saver.busy}
  error={saver.error}
>
  <Switch label={t('ops.nightly.enabled')} hint={t('ops.nightly.enabledHint', { tz: initial.tz })} bind:checked={enabled} />
  <div class="fields">
    <TextInput type="time" label={t('ops.nightly.time')} bind:value={time} error={timeError ?? saver.field('backup_time')} disabled={!enabled} />
    <TextInput
      type="number"
      inputmode="numeric"
      min={1}
      max={60}
      step={1}
      label={t('ops.nightly.keep')}
      hint={t('ops.nightly.keepHint')}
      bind:value={keep}
      error={keepError ?? saver.field('backup_keep')}
    />
  </div>
</SettingsSection>

<style>
  dl {
    margin: 0;
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--sp-1) var(--sp-4);
    padding: var(--sp-2) var(--sp-4);
  }
  .row + .row {
    border-top: 1px solid var(--c-line);
  }
  dt {
    color: var(--c-ink-muted);
  }
  dd {
    margin: 0;
    text-align: end;
  }
  .job {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: var(--sp-2);
  }
  .reason {
    margin: var(--sp-1) 0 0;
    color: var(--c-danger);
    font-size: var(--fs-sm);
    overflow-wrap: anywhere;
  }
  .status {
    display: flex;
    align-items: flex-start;
    gap: var(--sp-2);
    margin: var(--sp-3) 0;
    font-size: var(--fs-sm);
  }
  .status > :global(svg) {
    flex: none;
    margin-top: 1px;
    color: var(--c-success);
  }
  /* The how-to names an environment variable of 29 unbroken characters: the text has to give way (it may break anywhere) or it
     pushes the (i) off a 320 px screen (WCAG 1.4.10). */
  .status > span {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  /* Neutral, not alarming: the icon is muted and the how-to sits on its own line. */
  .status.plain > :global(svg) {
    color: var(--c-ink-muted);
  }
  .how {
    display: block;
    color: var(--c-ink-muted);
  }
  h3 {
    margin: var(--sp-4) 0 var(--sp-2);
    font-size: var(--fs-md);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .scroll {
    overflow-x: auto;
  }
  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--fs-sm);
  }
  th,
  td {
    padding: var(--sp-2) var(--sp-3);
    border-bottom: 1px solid var(--c-line);
    text-align: start;
    vertical-align: top;
  }
  .num {
    text-align: end;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }
  .name {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  code {
    font-family: var(--font-mono);
    overflow-wrap: anywhere;
  }
  .fields {
    display: grid;
    gap: var(--sp-3);
    grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr));
  }
</style>
