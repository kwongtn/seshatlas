<script lang="ts">
  // Create or edit a person or thing (SPEC §5.9, §9). One form for both: a create leaves an empty
  // pseudonym to the server ("Person A"); an edit sends only the fields the person changed, so an
  // untouched pseudonym is never re-checked. Server findings land at their fields.
  import type { EntityView, RedactionProfile } from '@seshatlas/core';
  import { tick, untrack } from 'svelte';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import Button from '../components/Button.svelte';
  import Select from '../components/Select.svelte';
  import Switch from '../components/Switch.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import MentionText from '../mentions/MentionText.svelte';
  import { settings } from '../settings.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import AliasInput from './AliasInput.svelte';
  import BirthDataField from './BirthDataField.svelte';
  import ChoiceList from './ChoiceList.svelte';
  import ExportsChoice from './ExportsChoice.svelte';
  import {
    changedFields,
    ENTITY_TYPES,
    entityBody,
    entityDraft,
    findingAt,
    serverFindings,
    suggestAliases,
  } from './entity.js';
  import { exportsFloor, recordExportsChoice } from './exports-choice.js';

  let { entity = null }: { entity?: EntityView | null } = $props();

  void settings.load().catch(() => {});
  const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const original = untrack(() => entity);
  const editing = original !== null;
  let draft = $state(entityDraft(original, untrack(() => settings.current?.tz) ?? browserTz));
  const before = entityBody(entityDraft(original, browserTz), true).body;

  // "In exports" (ADR-0024): a new person starts from the Settings default; an edit from what is recorded.
  const baseline = original ? exportsFloor(original) : 'none';
  let pickedExports = $state<RedactionProfile | null>(null);
  const exportsChoice = $derived(
    pickedExports ?? (original ? baseline : (settings.current?.default_entity_redaction ?? 'none')),
  );

  // Settings arrive after the form: a new birth defaults to the person's own zone.
  $effect(() => {
    const tz = settings.current?.tz;
    if (tz && !original?.birth && untrack(() => draft.birth.tz) === browserTz) draft.birth.tz = tz;
  });

  const PLACED = [
    'type',
    'name',
    'relationship',
    'summary',
    'gender',
    'privacy_class',
    'is_client',
    'pseudonym',
    'birth/datetime',
    'birth/time',
    'birth/lunar',
    'birth/tz',
    'birth/location',
    'birth/location/name',
    'birth/location/lat',
    'birth/location/lon',
    'birth/source',
  ];
  let local = $state.raw(new Map<string, string>());
  let server = $state.raw(new Map<string, string>());
  let failure = $state.raw<unknown>(null);
  let busy = $state(false);
  let form = $state<HTMLFormElement>();
  let summaryBox = $state<HTMLElement>();
  const errors = $derived(new Map([...server, ...local]));
  const err = (key: string) => errors.get(key);
  const unplaced = $derived(
    [...errors].filter(([k]) => !PLACED.includes(k) && !k.startsWith('aliases')).map(([, m]) => m),
  );

  // Short forms of a person's name, offered as chips and never added unasked.
  const suggested = $derived(
    draft.type === 'person' ? suggestAliases(draft.name, draft.aliases) : [],
  );

  async function showProblems() {
    await tick();
    (form?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? summaryBox)?.focus();
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    if (busy) return;
    const { body, errors: found } = entityBody(draft, editing);
    local = new Map([...found].map(([k, key]) => [k, t(key)]));
    server = new Map();
    failure = null;
    if (found.size) return showProblems();
    busy = true;
    try {
      let saved: EntityView | null = original;
      if (original) {
        const changes = changedFields(body, before);
        if (Object.keys(changes).length)
          saved = await call('PATCH /api/entities/:id', {
            params: { id: original.id },
            body: changes,
          });
      } else saved = await call('POST /api/entities', { body });
      if (!saved) return;
      // Only a non-client has the choice here; a client's minimum is set with its consent.
      if (!saved.is_client && exportsChoice !== baseline)
        try {
          await recordExportsChoice(saved.id, original ?? { consent: null }, exportsChoice);
        } catch (e) {
          toasts.show(t('entities.exports.savedPartly', { message: errorMessage(e) }), {
            tone: 'error',
          });
        }
      toasts.show(
        t(editing ? 'entities.form.saved' : 'entities.form.created', { name: saved.name }),
        {
          tone: 'success',
        },
      );
      await goto(resolve('/entities/[id]', { id: saved.id }));
    } catch (error) {
      failure = error;
      server = serverFindings(error);
      busy = false;
      await showProblems();
    }
  }
</script>

<form bind:this={form} class="form" novalidate onsubmit={submit}>
  {#if errors.size || failure}
    <div class="summary" role="alert" tabindex="-1" bind:this={summaryBox}>
      <p>{errors.size ? t('common.formErrors', { count: errors.size }) : errorMessage(failure)}</p>
      {#if unplaced.length}
        <ul>
          {#each unplaced as m, i (i)}<li>{m}</li>{/each}
        </ul>
      {/if}
    </div>
  {/if}

  <section class="card" aria-labelledby="ef-who">
    <h2 id="ef-who">{t('entities.form.who')}</h2>
    <Select
      label={t('entities.form.type')}
      options={ENTITY_TYPES.map((type) => ({ value: type, label: t('entities.type', { type }) }))}
      bind:value={draft.type}
      error={err('type')}
    />
    <TextInput
      label={t('entities.form.name')}
      bind:value={draft.name}
      maxlength={200}
      autocomplete="off"
      required
      hint={editing ? t('entities.form.renameHint') : undefined}
      error={err('name')}
    />
    <AliasInput
      label={t('entities.form.aliases')}
      bind:aliases={draft.aliases}
      hint={t('entities.form.aliasesHint')}
      error={findingAt(errors, 'aliases', true)}
      suggestions={suggested}
    />
    <TextInput
      label={t('entities.form.relationship')}
      optional
      maxlength={100}
      hint={t('entities.form.relationshipHint')}
      bind:value={draft.relationship}
      error={err('relationship')}
    />
    <MentionText
      label={t('entities.form.summary')}
      optional
      rows={5}
      hint={t('entities.form.summaryHint')}
      bind:value={draft.summary}
      error={err('summary')}
    />
    <Select
      label={t('entities.form.gender')}
      optional
      options={[
        { value: '', label: t('entities.gender.none') },
        { value: 'female', label: t('entities.gender', { gender: 'female' }) },
        { value: 'male', label: t('entities.gender', { gender: 'male' }) },
        { value: 'other', label: t('entities.gender', { gender: 'other' }) },
      ]}
      hint={t('entities.form.genderHint')}
      bind:value={draft.gender}
      error={err('gender')}
    />
  </section>

  <section class="card" aria-labelledby="ef-birth">
    <h2 id="ef-birth">{t('entities.form.birth')}</h2>
    <p class="meta lead">{t('entities.form.birthLead')}</p>
    <BirthDataField bind:value={draft.birth} {errors} stored={original} />
  </section>

  <section class="card" aria-labelledby="ef-privacy">
    <h2 id="ef-privacy">{t('entities.form.privacy')}</h2>
    <ChoiceList
      label={t('entities.form.privacyClass')}
      options={(['private', 'client', 'public_figure'] as const).map((p) => ({
        value: p,
        label: t('entities.privacy', { p }),
        description: t('entities.privacyHint', { p }),
      }))}
      hint={t('entities.form.privacyClassHint')}
      bind:value={draft.privacy_class}
      error={err('privacy_class')}
    />
    <div class="client" class:on={draft.is_client}>
      <Switch label={t('entities.form.isClient')} hint={t('entities.form.isClientHint')} bind:checked={draft.is_client} />
      {#if err('is_client')}<p class="error">{err('is_client')}</p>{/if}
    </div>
    {#if !draft.is_client}
      <ExportsChoice
        bind:value={() => exportsChoice, (v) => (pickedExports = v)}
        pseudonym={draft.pseudonym.trim() || original?.pseudonym || 'Person A'}
        hint={editing ? t('entities.exports.lead', { name: draft.name.trim() || original?.name || '' }) : t('entities.exports.formHint')}
      />
    {/if}
    <TextInput
      label={t('entities.form.pseudonym')}
      maxlength={60}
      autocomplete="off"
      optional={!editing}
      hint={editing ? t('entities.form.pseudonymHintEdit') : t('entities.form.pseudonymHint')}
      bind:value={draft.pseudonym}
      error={err('pseudonym')}
    />
  </section>

  <div class="actions">
    <Button type="submit" variant="primary" icon="check" loading={busy}>
      {editing ? t('entities.form.saveChanges') : t('entities.form.create')}
    </Button>
    <Button
      variant="ghost"
      href={original ? resolve('/entities/[id]', { id: original.id }) : resolve('/entities')}
    >
      {t('common.cancel')}
    </Button>
  </div>
</form>

<style>
  .form {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    padding-bottom: var(--sp-7);
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
    box-shadow: var(--shadow-1);
  }
  @media (min-width: 40rem) {
    .card {
      padding: var(--sp-5);
    }
  }
  h2 {
    font-size: var(--fs-lg);
  }
  .lead {
    margin-top: calc(-1 * var(--sp-2));
    max-width: var(--measure);
  }
  .client {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .client.on {
    background: var(--c-accent-soft);
  }
  .summary {
    padding: var(--sp-3) var(--sp-4);
    border: 1px solid color-mix(in srgb, var(--c-danger) 35%, transparent);
    border-radius: var(--r-md);
    background: var(--c-danger-soft);
    font-weight: var(--fw-medium);
  }
  .summary ul {
    margin: var(--sp-2) 0 0;
    padding-inline-start: var(--sp-5);
    font-weight: var(--fw-regular);
  }
  .error {
    margin-top: var(--sp-1);
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
</style>
