<script lang="ts">
  // Free tags as chips: Enter or comma adds, Backspace on an empty field removes the last one.
  // Tags are lowercase and unique (SPEC §5.3).
  import { t } from '../i18n/index.svelte.js';
  import Chip from './Chip.svelte';
  import Field from './Field.svelte';

  interface Props {
    label: string;
    tags: string[];
    hint?: string | undefined;
    /** A Beginner mode term for an (i) beside the label (`Field` help). */
    help?: string | undefined;
    suggestions?: readonly string[];
    max?: number;
  }
  let { label, tags = $bindable([]), hint, help, suggestions = [], max = 50 }: Props = $props();
  let text = $state('');
  const uid = $props.id();

  const clean = (s: string) =>
    s.normalize('NFC').trim().toLowerCase().replace(/\s+/g, '-').slice(0, 64);

  function add(raw: string) {
    const tag = clean(raw);
    if (tag && !tags.includes(tag) && tags.length < max) tags = [...tags, tag];
    text = '';
  }

  function onkeydown(e: KeyboardEvent) {
    if ((e.key === 'Enter' || e.key === ',') && text.trim()) {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && !text && tags.length) {
      tags = tags.slice(0, -1);
    }
  }
</script>

<Field {label} {hint} {help}>
  {#snippet children({ id, describedby })}
    <div class="tags">
      {#if tags.length}
        <ul class="cluster" aria-label={label}>
          {#each tags as tag (tag)}
            <li><Chip label={tag} icon="tag" onremove={() => (tags = tags.filter((x) => x !== tag))} /></li>
          {/each}
        </ul>
      {/if}
      <input
        class="control"
        {id}
        type="text"
        list={suggestions.length ? `tags-${uid}` : undefined}
        aria-describedby={describedby}
        enterkeyhint="enter"
        autocapitalize="off"
        bind:value={text}
        {onkeydown}
        onblur={() => text.trim() && add(text)}
      />
      {#if suggestions.length}
        <datalist id="tags-{uid}">
          {#each suggestions.filter((s) => !tags.includes(s)) as s (s)}<option value={s}></option>{/each}
        </datalist>
      {/if}
    </div>
  {/snippet}
</Field>

<style>
  .tags {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
</style>
