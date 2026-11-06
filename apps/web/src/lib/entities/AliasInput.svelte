<script lang="ts">
  // Aliases as chips, kept as written (case and spacing matter for names, unlike tags). Enter, the
  // Add button or leaving the field adds; a duplicate (ignoring case) is dropped, as the server does.
  // Suggestions (from the name, decided by the form) are buttons: nothing is added until one is clicked.
  import Button from '../components/Button.svelte';
  import Chip from '../components/Chip.svelte';
  import Field from '../components/Field.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { cleanName } from './entity.js';

  interface Props {
    label: string;
    aliases: string[];
    hint?: string | undefined;
    error?: string | undefined;
    max?: number;
    suggestions?: readonly string[];
  }
  let { label, aliases = $bindable([]), hint, error, max = 50, suggestions = [] }: Props = $props();
  const uid = $props.id();
  const whyId = `ai-why-${uid}`;
  // An alias of two or three capitals is matched case-sensitively when redacting (ADR-0034): say so.
  const caps = $derived(suggestions.find((s) => /^\p{Lu}{2,3}$/u.test(s)));
  let text = $state('');
  let input = $state<HTMLInputElement>();
  let note = $state('');

  function add(refocus: boolean) {
    const a = cleanName(text);
    if (!a) return;
    if (aliases.some((x) => x.toLowerCase() === a.toLowerCase())) {
      note = t('entities.alias.duplicate', { alias: a });
      text = '';
    } else if (aliases.length >= max) {
      note = t('entities.alias.max', { max });
    } else {
      aliases = [...aliases, a];
      text = '';
      note = t('entities.alias.added', { alias: a });
    }
    if (refocus) input?.focus();
  }

  function addSuggested(a: string) {
    if (aliases.length >= max) note = t('entities.alias.max', { max });
    else {
      aliases = [...aliases, a];
      note = t('entities.alias.added', { alias: a });
    }
    input?.focus();
  }

  function remove(a: string) {
    aliases = aliases.filter((x) => x !== a);
    note = t('entities.alias.removed', { alias: a });
    input?.focus();
  }
</script>

<Field {label} {hint} {error}>
  {#snippet children({ id, describedby, invalid })}
    <div class="aliases">
      {#if aliases.length}
        <ul class="cluster" aria-label={label}>
          {#each aliases as a (a)}
            <li><Chip label={a} onremove={() => remove(a)} /></li>
          {/each}
        </ul>
      {/if}
      <div class="add">
        <input
          bind:this={input}
          class="control"
          {id}
          type="text"
          aria-describedby={describedby}
          aria-invalid={invalid || undefined}
          autocomplete="off"
          enterkeyhint="enter"
          maxlength={100}
          bind:value={text}
          onkeydown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              add(true);
            }
          }}
          onblur={(e) => {
            // Typed but not added: keep it, unless the Add button took the focus (it adds itself).
            if (!(e.relatedTarget instanceof HTMLElement && e.relatedTarget.dataset.addAlias !== undefined))
              add(false);
          }}
        />
        <Button icon="plus" data-add-alias onclick={() => add(true)}>{t('entities.alias.add')}</Button>
      </div>
      {#if suggestions.length}
        <div class="suggest">
          <ul class="cluster" aria-label={t('entities.alias.suggestedLabel')}>
            {#each suggestions as a (a)}
              <li>
                <Button
                  size="sm"
                  icon="plus"
                  aria-label={t('entities.alias.suggestAdd', { alias: a })}
                  aria-describedby={whyId}
                  onclick={() => addSuggested(a)}>{a}</Button
                >
              </li>
            {/each}
          </ul>
          <p id={whyId} class="meta">
            {t('entities.alias.suggestWhy')}
            {#if caps}{t('entities.alias.suggestCaps', { alias: caps })}{/if}
          </p>
        </div>
      {/if}
      <span class="visually-hidden" role="status">{note}</span>
    </div>
  {/snippet}
</Field>

<style>
  .aliases {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .add {
    display: flex;
    gap: var(--sp-2);
  }
  .suggest {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .suggest p {
    max-width: var(--measure);
  }
  .add input {
    flex: 1;
    min-width: 0;
  }
</style>
