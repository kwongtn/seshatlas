<script lang="ts">
  // New case (MRE.3 U1): a title is the only thing a case needs; the person link is optional. Creating goes to the case, whose own page
  // resumes at Set-up (no answers yet).
  import { type EntitySuggestion, RECTIFY_LIMITS } from '@seshatlas/core';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { call } from '../../api/client.svelte.js';
  import Button from '../../components/Button.svelte';
  import Chip from '../../components/Chip.svelte';
  import TextInput from '../../components/TextInput.svelte';
  import { errorMessage } from '../../errors.js';
  import { t } from '../../i18n/index.svelte.js';
  import EntityPicker from '../../mentions/EntityPicker.svelte';
  import { toasts } from '../../toast.svelte.js';

  let title = $state('');
  let person = $state.raw<EntitySuggestion | null>(null);
  let missing = $state(false);
  let busy = $state(false);
  let titleField = $state<HTMLInputElement | undefined>();
  let personField = $state<HTMLInputElement | undefined>();

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const name = title.trim();
    missing = name === '';
    if (missing) return titleField?.focus();
    busy = true;
    try {
      const made = await call('POST /api/rectify/cases', {
        body: { title: name, ...(person ? { entity_id: person.id } : {}) },
      });
      await goto(resolve('/rectify/[id]', { id: made.id }));
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy = false;
    }
  }
</script>

<section class="new" aria-labelledby="rectify-new">
  <h2 id="rectify-new">{t('rectify.start.new.title')}</h2>
  <p class="lead">{t('rectify.start.new.lead')}</p>
  <form class="stack" onsubmit={submit} novalidate>
    <TextInput
      bind:value={title}
      bind:element={titleField}
      label={t('rectify.start.new.titleLabel')}
      hint={t('rectify.start.new.titleHint')}
      error={missing && title.trim() === '' ? t('rectify.start.new.titleRequired') : undefined}
      maxlength={RECTIFY_LIMITS.max_title_chars}
      autocomplete="off"
      required
    />
    <EntityPicker
      label={t('rectify.start.new.person')}
      hint={t('rectify.start.new.personHint')}
      exclude={person ? [person.id] : []}
      bind:input={personField}
      onselect={(e) => (person = e)}
    />
    {#if person}
      <ul class="chosen" aria-label={t('rectify.start.new.personChosen')}>
        <li>
          <Chip
            label={person.name}
            icon="users"
            onremove={() => {
              person = null;
              personField?.focus();
            }}
          />
        </li>
      </ul>
    {/if}
    <div><Button type="submit" variant="primary" icon="plus" loading={busy}>{t('rectify.start.new.submit')}</Button></div>
  </form>
</section>

<style>
  .new {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin-block: var(--sp-6);
  }
  .lead {
    margin: 0;
    color: var(--c-ink-muted);
  }
  .chosen {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
