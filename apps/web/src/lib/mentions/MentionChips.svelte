<script lang="ts">
  // The reading's `mentions` as chips: removable, and addable by name without typing `@` in the text.
  // The server also links every `@Name` it finds in the text, so a chip removed while `@Name` is still
  // written there comes back on save; the note says so rather than letting it surprise the person.
  import type { EntitySuggestion } from '@seshatlas/core';
  import { tick } from 'svelte';
  import Button from '../components/Button.svelte';
  import Chip from '../components/Chip.svelte';
  import { t } from '../i18n/index.svelte.js';
  import EntityPicker from './EntityPicker.svelte';
  import { stillMentioned } from './mention.js';
  import { entityNames } from './names.svelte.js';

  interface Props {
    mentions: string[];
    /** The texts the server scans for `@Name` (question, notes). */
    texts?: readonly string[];
    label?: string;
  }
  let { mentions = $bindable(), texts = [], label }: Props = $props();

  const uid = $props.id();
  let adding = $state(false);
  let note = $state('');
  let input = $state<HTMLInputElement>();
  let addButton = $state<HTMLElement>();

  $effect(() => {
    void entityNames.load(mentions);
  });

  const nameOf = (id: string) => {
    const e = entityNames.get(id);
    return e === undefined ? '…' : e === null ? t('mention.gone') : e.name;
  };

  async function remove(id: string) {
    const e = entityNames.get(id);
    mentions = mentions.filter((x) => x !== id);
    note =
      e && stillMentioned(texts, e)
        ? t('mention.stillInText', { name: e.name })
        : t('mention.removed', { name: e?.name ?? '' });
    await tick();
    addButton?.querySelector('button')?.focus();
  }

  async function add(e: EntitySuggestion) {
    if (!mentions.includes(e.id)) mentions = [...mentions, e.id];
    adding = false;
    note = t('mention.added', { name: e.name });
    await tick();
    addButton?.querySelector('button')?.focus();
  }

  async function toggle() {
    adding = !adding;
    await tick();
    if (adding) input?.focus();
  }
</script>

<div class="mentions" role="group" aria-labelledby="mc-{uid}">
  <p class="label" id="mc-{uid}">{label ?? t('mention.chips')}</p>
  <ul class="cluster">
    {#each mentions as id (id)}
      <li><Chip label={nameOf(id)} icon="at" onremove={() => remove(id)} /></li>
    {/each}
    <li bind:this={addButton}>
      <Button size="sm" variant="ghost" icon={adding ? 'close' : 'plus'} aria-expanded={adding} onclick={toggle}>
        {adding ? t('common.cancel') : t('mention.add')}
      </Button>
    </li>
  </ul>
  {#if adding}
    <EntityPicker label={t('mention.pick')} exclude={mentions} onselect={add} bind:input />
  {/if}
  <p class="note" aria-live="polite">{note}</p>
</div>

<style>
  .mentions {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .label {
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .note {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .note:empty {
    display: none;
  }
</style>
