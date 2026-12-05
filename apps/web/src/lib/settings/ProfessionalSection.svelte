<script lang="ts">
  // M9 Professional (docs/handoffs/m9-contracts.md sections 1 D4 to D8, 2, 3): the switch, the practitioner's name and the
  // disclaimers library, saved as the `professional` group of the settings. The list is a draft until Save. Every text is the
  // person's own; the three starter texts are wording they must review for their jurisdiction.
  import { DEFAULT_PROFESSIONAL, isAppError } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { resolve } from '$app/paths';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import IconButton from '../components/IconButton.svelte';
  import Switch from '../components/Switch.svelte';
  import TextArea from '../components/TextArea.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { t } from '../i18n/index.svelte.js';
  import RetentionBanner from '../professional/lifecycle/RetentionBanner.svelte';
  import SettingsSection from './SettingsSection.svelte';
  import { focusNear, loadedSettings, sectionSave } from './save.svelte.js';

  const MAX = 10;
  const STARTERS = [
    { id: 'starter-reflection', name: 'reflection' },
    { id: 'starter-no-advice', name: 'noAdvice' },
    { id: 'starter-adults', name: 'adults' },
  ] as const;

  interface Row {
    /** Local, for the list's keys; never sent. */
    key: number;
    id: string;
    /** True once the id is stored: it never changes after that. A new row gets its id from the title at Save. */
    locked: boolean;
    title: string;
    body: string;
    in_reports: boolean;
  }

  const initial = loadedSettings().professional ?? DEFAULT_PROFESSIONAL;
  const saver = sectionSave();
  let seq = 0;

  let enabled = $state(initial.enabled);
  let name = $state(initial.practitioner_name ?? '');
  let rows = $state<Row[]>(initial.disclaimers.map((d) => ({ ...d, key: seq++, locked: true })));
  let submitted = $state(false);
  let status = $state('');
  let list = $state<HTMLOListElement>();

  const missing = $derived(STARTERS.filter((s) => !rows.some((r) => r.id === s.id)));
  const startersHint = $derived(
    missing.length === 0
      ? t('professionalSettings.disclaimers.startersPresent')
      : rows.length + missing.length > MAX
        ? t('professionalSettings.disclaimers.startersNoRoom')
        : '',
  );

  /** A slug of 1 to 40 characters that starts with a letter or digit; titles with no Latin letters (Chinese) fall back. */
  function slug(title: string): string {
    const s = title
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+/, '')
      .slice(0, 40)
      .replace(/-+$/, '');
    return s || 'disclaimer';
  }

  function uniqueId(base: string, taken: Set<string>): string {
    if (!taken.has(base)) return base;
    for (let n = 2; ; n++) {
      const tail = `-${n}`;
      const id = base.slice(0, 40 - tail.length).replace(/-+$/, '') + tail;
      if (!taken.has(id)) return id;
    }
  }

  async function add() {
    if (rows.length >= MAX) return;
    rows.push({ key: seq++, id: '', locked: false, title: '', body: '', in_reports: true });
    status = '';
    await tick();
    list?.querySelector<HTMLElement>('li:last-child [data-title]')?.focus();
  }

  async function addStarters() {
    const adding = missing; // `missing` follows the list, which is about to grow
    if (adding.length === 0 || rows.length + adding.length > MAX) return;
    const first = rows.length;
    for (const s of adding)
      rows.push({
        key: seq++,
        id: s.id,
        locked: true,
        title: t(`professionalSettings.starter.${s.name}.title`),
        body: t(`professionalSettings.starter.${s.name}.body`),
        in_reports: true,
      });
    status = t('professionalSettings.disclaimers.startersAdded', { count: adding.length });
    await tick();
    list?.querySelectorAll<HTMLElement>('li [data-title]')[first]?.focus();
  }

  async function remove(index: number) {
    rows.splice(index, 1);
    status = t('professionalSettings.row.removed');
    const addButton = document.getElementById('professional-add');
    // The list goes with its last row: its old buttons must not be offered as targets.
    if (rows.length === 0) {
      await tick();
      addButton?.focus();
    } else await focusNear(list, '[data-remove]', index, addButton);
  }

  async function move(index: number, by: -1 | 1) {
    const to = index + by;
    const row = rows[index];
    if (!row || to < 0 || to >= rows.length) return;
    rows.splice(index, 1);
    rows.splice(to, 0, row);
    status = t('professionalSettings.row.moved', { n: to + 1, count: rows.length });
    await tick();
    // The button that was pressed is disabled when the row reaches an end: keep focus on the other one.
    const li = list?.querySelector(`[data-key="${row.key}"]`);
    const same = li?.querySelector<HTMLButtonElement>(`[data-move="${by < 0 ? 'up' : 'down'}"]`);
    (same && !same.disabled
      ? same
      : li?.querySelector<HTMLElement>('[data-move]:not(:disabled)')
    )?.focus();
  }

  function rowError(i: number, field: 'title' | 'body'): string | undefined {
    const r = rows[i];
    if (submitted && r && !r[field].trim())
      return t(
        field === 'title'
          ? 'professionalSettings.row.titleRequired'
          : 'professionalSettings.row.bodyRequired',
      );
    if (field === 'title' && r && duplicate(i))
      return t('professionalSettings.row.duplicate', { id: r.id });
    return saver.field(`professional/disclaimers/${i}/${field}`);
  }

  /** The server's DISCLAIMER_DUPLICATE finding for this row (a finding on the id, shown at the title: the id is not an input). */
  function duplicate(i: number): boolean {
    const e = saver.error;
    return (
      isAppError(e) &&
      e.errors.some(
        (f) => f.code === 'DISCLAIMER_DUPLICATE' && f.pointer?.endsWith(`/disclaimers/${i}/id`),
      )
    );
  }

  async function save(form: HTMLFormElement) {
    submitted = true;
    if (rows.some((r) => !r.title.trim() || !r.body.trim())) {
      await tick(); // aria-invalid is set when the DOM updates
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    // Ids of stored rows never change; a new row's id comes from its title, made unique among the rest.
    const taken = new Set(rows.filter((r) => r.locked).map((r) => r.id));
    for (const r of rows) {
      if (r.locked) continue;
      r.id = uniqueId(slug(r.title), taken);
      taken.add(r.id);
    }
    const ok = await saver.save(
      {
        professional: {
          enabled,
          practitioner_name: name.trim() || null,
          disclaimers: rows.map((r) => ({
            id: r.id,
            title: r.title.trim(),
            body: r.body.trim(),
            in_reports: r.in_reports,
          })),
        },
      },
      { root: form },
    );
    if (!ok) return;
    submitted = false;
    for (const r of rows) {
      r.locked = true;
      r.title = r.title.trim();
      r.body = r.body.trim();
    }
    name = name.trim();
  }
</script>

<SettingsSection
  id="professional"
  title={t('professionalSettings.title')}
  lead={t('professionalSettings.lead')}
  onsave={save}
  busy={saver.busy}
  error={saver.error}
>
  <Switch
    label={t('professionalSettings.enabled')}
    hint={t('professionalSettings.enabledHint')}
    bind:checked={enabled}
  />
  {#if enabled}<RetentionBanner />{/if}
  <TextInput
    label={t('professionalSettings.practitioner')}
    hint={t('professionalSettings.practitionerHint')}
    error={saver.field('professional/practitioner_name')}
    maxlength={200}
    autocomplete="off"
    bind:value={name}
  />

  <fieldset class="group">
    <legend id="professional-disclaimers" data-index>{t('professionalSettings.disclaimers.title')}</legend>
    <p class="meta lead">{t('professionalSettings.disclaimers.lead')}</p>
    <p class="meta">{t('professionalSettings.disclaimers.count', { count: rows.length, max: MAX })}</p>

    {#if rows.length === 0}
      <EmptyState
        compact
        icon="file"
        title={t('professionalSettings.disclaimers.emptyTitle')}
        body={t('professionalSettings.disclaimers.emptyBody')}
      />
    {:else}
      <ol class="rows" bind:this={list}>
        {#each rows as row, i (row.key)}
          <li data-key={row.key}>
            <fieldset class="row">
              <legend>{t('professionalSettings.row.legend', { n: i + 1 })}</legend>
              <TextInput
                label={t('professionalSettings.row.title')}
                hint={t('professionalSettings.row.titleHint')}
                error={rowError(i, 'title')}
                maxlength={120}
                data-title
                bind:value={row.title}
              />
              <TextArea
                label={t('professionalSettings.row.body')}
                hint={t('professionalSettings.row.bodyHint')}
                error={rowError(i, 'body')}
                maxlength={2000}
                rows={4}
                bind:value={row.body}
              />
              <label class="check">
                <input type="checkbox" bind:checked={row.in_reports} />
                <span>{t('professionalSettings.row.inReports')}</span>
              </label>
              <p class="meta">
                {#if row.locked}
                  <span class="slug">{t('professionalSettings.row.id', { id: row.id })}</span>
                  {t('professionalSettings.row.idHint')}
                {:else}
                  {t('professionalSettings.row.idPending')}
                {/if}
              </p>
              <div class="cluster actions">
                <IconButton
                  icon="up"
                  label={t('professionalSettings.row.up', { n: i + 1 })}
                  disabled={i === 0}
                  data-move="up"
                  onclick={() => move(i, -1)}
                />
                <IconButton
                  icon="down"
                  label={t('professionalSettings.row.down', { n: i + 1 })}
                  disabled={i === rows.length - 1}
                  data-move="down"
                  onclick={() => move(i, 1)}
                />
                <Button
                  size="sm"
                  variant="ghost"
                  icon="trash"
                  data-remove
                  aria-label={t('professionalSettings.row.remove', { n: i + 1 })}
                  onclick={() => remove(i)}
                >
                  {t('common.remove')}
                </Button>
              </div>
            </fieldset>
          </li>
        {/each}
      </ol>
    {/if}

    <div class="cluster">
      <Button id="professional-add" icon="plus" disabled={rows.length >= MAX} onclick={add}>
        {t('professionalSettings.disclaimers.add')}
      </Button>
      <Button icon="file" disabled={missing.length === 0 || rows.length + missing.length > MAX} onclick={addStarters}>
        {t('professionalSettings.disclaimers.starters')}
      </Button>
    </div>
    {#if rows.length >= MAX}
      <p class="meta">{t('professionalSettings.disclaimers.full', { max: MAX })}</p>
    {/if}
    {#if startersHint}<p class="meta">{startersHint}</p>{/if}
    <p class="meta">{t('professionalSettings.disclaimers.startersNote')}</p>
    <p class="visually-hidden" role="status">{status}</p>
  </fieldset>

  <div class="group">
    <h3 id="professional-consent" data-index>{t('professionalSettings.consent.title')}</h3>
    <p class="meta">{t('professionalSettings.consent.lead')}</p>
    <div class="cluster">
      <Button href={resolve('/settings/consent-texts')} icon="file" iconEnd="chevron-right">
        {t('professionalSettings.consent.open')}
      </Button>
    </div>
    <p class="meta">{t('professionalSettings.key')}</p>
  </div>
</SettingsSection>

<style>
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0;
    padding: var(--sp-4) 0 0;
    border: 0;
    border-top: 1px solid var(--c-line);
    min-width: 0;
  }
  /* Floated, so it sits inside the group instead of on its top border. */
  legend {
    float: left;
    width: 100%;
    padding: 0;
    font-family: var(--font-serif);
    font-size: var(--fs-md);
  }
  .lead {
    max-width: var(--measure);
  }
  h3 {
    font-size: var(--fs-md);
    font-family: var(--font-serif);
    font-weight: var(--fw-regular);
  }
  .rows {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .row {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
    margin: 0;
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
  }
  .row legend {
    float: none;
    width: auto;
    padding: 0 var(--sp-2);
    font-family: var(--font-sans);
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .check {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
    min-height: var(--tap);
  }
  .check input {
    width: 1.25rem;
    height: 1.25rem;
    flex: none;
  }
  .slug {
    font-family: var(--font-mono);
    overflow-wrap: anywhere;
  }
  .actions {
    justify-content: flex-end;
  }
</style>
