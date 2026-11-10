<script lang="ts">
  // "Use a person's chart" (plan 8): ONE explicit button for the whole section, the banner that names whose data is on screen for as
  // long as it is, the "hide the name" switch and the way back to the sandbox person. The labs know nothing of this: the section's
  // layout builds them again with the loaded birth. The stored birth is read into browser memory (`learnPerson`); nothing is written.
  import Button from '../../components/Button.svelte';
  import Dialog from '../../components/Dialog.svelte';
  import Switch from '../../components/Switch.svelte';
  import { type MessageKey, t } from '../../i18n/index.svelte.js';
  import EntityPicker from '../../mentions/EntityPicker.svelte';
  import { learnPerson } from './person.svelte.js';

  let open = $state(false);

  const birth = $derived(learnPerson.birth);
  const notes = $derived.by(() => {
    if (!birth) return [];
    const out: MessageKey[] = [];
    if (birth.timeKnown === 'approximate') out.push('learn.shell.person.note.approximate');
    if (birth.time === null) out.push('learn.shell.person.note.noTime');
    if (!birth.place) out.push('learn.shell.person.note.noPlace');
    if (birth.genderOther) out.push('learn.shell.person.note.otherGender');
    else if (!birth.gender) out.push('learn.shell.person.note.noGender');
    return out;
  });

  async function choose(id: string) {
    if (await learnPerson.load(id)) open = false;
  }
</script>

<section class="person" aria-label={t('learn.shell.person.region')}>
  <!-- One sentence in a status region: the sandbox person, or whose data is on screen. It stays for as long as the data is. -->
  <div class="status" class:loaded={learnPerson.loaded} role="status">
    {#if learnPerson.loaded}
      {t('learn.shell.person.banner', { name: learnPerson.shownName })}
    {:else}
      {t('learn.shell.person.sandbox')}
    {/if}
  </div>
  {#if learnPerson.loaded}
    {#if notes.length}
      <ul class="notes">
        {#each notes as note (note)}<li>{t(note)}</li>{/each}
      </ul>
    {/if}
    <Switch
      label={t('learn.shell.person.hide')}
      hint={t('learn.shell.person.hide.hint')}
      bind:checked={learnPerson.hideName}
    />
  {/if}
  <div class="actions">
    <Button variant="secondary" onclick={() => (open = true)}>{t('learn.shell.person.use')}</Button>
    {#if learnPerson.loaded}
      <Button variant="ghost" onclick={() => learnPerson.clear()}>{t('learn.shell.person.back')}</Button>
    {/if}
  </div>
</section>

<Dialog bind:open title={t('learn.shell.person.dialog.title')} description={t('learn.shell.person.dialog.text')} onclose={() => (learnPerson.failure = undefined)}>
  <!-- Only while the dialog is open: a closed picker keeps no list of names in the page. -->
  {#if open}
    <div class="pick">
      <EntityPicker
        label={t('learn.shell.person.pick')}
        hint={t('learn.shell.person.pick.hint')}
        onselect={(e) => void choose(e.id)}
      />
      {#if learnPerson.loading}<p class="line" role="status">{t('learn.shell.person.loading')}</p>{/if}
      {#if learnPerson.failure}
        <p class="line" role="alert">{t(`learn.shell.person.err.${learnPerson.failure}` as MessageKey)}</p>
      {/if}
    </div>
  {/if}
</Dialog>

<style>
  .person {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-2);
  }
  .status {
    margin: 0;
    padding: var(--sp-2) var(--sp-3);
    border-inline-start: 3px solid var(--c-line-strong);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  /* Whose data is on screen: a heavier edge and a frame, and the sentence itself names the person. Not colour alone. */
  .status.loaded {
    border: 2px solid var(--c-ink);
    border-inline-start-width: 6px;
    background: var(--c-paper-raised);
    font-weight: var(--fw-medium);
  }
  .notes {
    margin: 0;
    padding-inline-start: 1.4em;
    font-size: var(--fs-sm);
  }
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .pick {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-height: 14rem;
  }
  .line {
    margin: 0;
    font-size: var(--fs-sm);
  }
</style>
