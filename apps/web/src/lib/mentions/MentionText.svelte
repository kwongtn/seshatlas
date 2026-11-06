<script lang="ts">
  // A text area with `@` mentions (SPEC §9). Typing `@` lists people and things from the server;
  // arrows move, Enter or Tab inserts `@Name` and adds the id to `mentions`, Esc closes. While an input
  // method composes (pinyin and the like) every key is left to it, so Enter still commits the text.
  // The text area keeps its textbox role (a multi-line combobox is not a thing); the list is tied to it
  // with aria-controls/aria-activedescendant and announced in a polite live region. In a roomy field the
  // list opens under the caret's line (caret.ts); below the field is the fallback (narrow screens, a field
  // of one line, a caret line scrolled out of sight, or no layout to measure). Composing never moves it.
  import type { EntitySuggestion } from '@seshatlas/core';
  import { type Snippet, tick } from 'svelte';
  import type { HTMLTextareaAttributes } from 'svelte/elements';
  import { call } from '../api/client.svelte.js';
  import Field from '../components/Field.svelte';
  import { type MessageKey, t } from '../i18n/index.svelte.js';
  import { caretLine, listTop } from './caret.js';
  import { insertMention, type MentionQuery, mentionQuery } from './mention.js';
  import { entityNames } from './names.svelte.js';

  interface Props extends Omit<HTMLTextareaAttributes, 'value' | 'children'> {
    label: string;
    value?: string;
    /** Ids mentioned so far; a chosen suggestion is added. Leave unset where the record has no list. */
    mentions?: string[] | undefined;
    hint?: string | undefined;
    error?: string | undefined;
    optional?: boolean;
    hideLabel?: boolean;
    aside?: Snippet;
    element?: HTMLTextAreaElement | undefined;
  }

  const uid = $props.id();
  let {
    label,
    value = $bindable(''),
    mentions = $bindable(),
    hint,
    error,
    optional,
    hideLabel,
    aside,
    element = $bindable(),
    rows = 4,
    ...rest
  }: Props = $props();

  const listId = `mention-${uid}-list`;
  const helpId = `mention-${uid}-help`;
  let at = $state<MentionQuery | null>(null);
  let items = $state.raw<EntitySuggestion[]>([]);
  let active = $state(-1);
  let announce = $state('');
  /** Top edge of the list inside `.mention` when it follows the caret; null: below the field. */
  let top = $state<number | null>(null);
  let box: HTMLDivElement | undefined;
  let composing = false;
  /** The `@` the person closed with Esc: stays closed until they start another mention. */
  let dismissed: number | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let ctrl: AbortController | undefined;

  const open = $derived(at !== null && items.length > 0);

  function close() {
    clearTimeout(timer);
    ctrl?.abort();
    at = null;
    items = [];
    active = -1;
    top = null;
  }

  function place() {
    const el = element;
    if (composing || !el || !at || !box) return;
    if (typeof matchMedia === 'function' && matchMedia('(max-width: 40rem)').matches) {
      top = null;
      return;
    }
    const fieldTop =
      el.getBoundingClientRect().top - box.getBoundingClientRect().top + el.clientTop;
    top = listTop(caretLine(el, el.selectionStart), fieldTop, el.clientHeight);
  }

  function update() {
    const el = element;
    if (!el || composing) return;
    const q =
      el.selectionStart === el.selectionEnd ? mentionQuery(el.value, el.selectionStart) : null;
    if (!q) dismissed = null;
    if (!q || q.start === dismissed) return close();
    const changed = at?.start !== q.start || at.query !== q.query;
    at = q;
    place();
    if (changed) suggest(q.query);
  }

  function suggest(query: string) {
    clearTimeout(timer);
    ctrl?.abort();
    const c = new AbortController();
    ctrl = c;
    timer = setTimeout(async () => {
      try {
        const found = await call('GET /api/entity-suggestions', {
          query: { limit: 8, ...(query ? { q: query } : {}) },
          signal: c.signal,
        });
        if (c.signal.aborted) return;
        for (const e of found) entityNames.remember(e);
        items = found;
        // Typing makes the best match active; a bare `@` waits for the arrows (Enter stays a newline).
        active = query && found.length ? 0 : -1;
        announce = found.length
          ? t('mention.results', { count: found.length })
          : t('mention.none', { query });
      } catch {
        if (!c.signal.aborted) items = [];
      }
    }, 80);
  }

  async function choose(e: EntitySuggestion) {
    const el = element;
    const q = at;
    if (!el || !q) return;
    const next = insertMention(el.value, q.start, el.selectionStart, e.name);
    value = next.text;
    if (mentions && !mentions.includes(e.id)) mentions = [...mentions, e.id];
    close();
    announce = t('mention.added', { name: e.name });
    await tick();
    el.setSelectionRange(next.caret, next.caret);
  }

  function onkeydown(e: KeyboardEvent) {
    // keyCode 229: some browsers send the composing keystroke before compositionstart.
    if (e.isComposing || e.keyCode === 229 || composing || !open) return;
    const plain = !e.ctrlKey && !e.metaKey && !e.altKey;
    if (e.key === 'ArrowDown' && plain) {
      e.preventDefault();
      active = (active + 1) % items.length;
    } else if (e.key === 'ArrowUp' && plain) {
      e.preventDefault();
      active = active <= 0 ? items.length - 1 : active - 1;
    } else if ((e.key === 'Enter' || e.key === 'Tab') && plain && !e.shiftKey && active >= 0) {
      e.preventDefault();
      void choose(items[active] as EntitySuggestion);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      dismissed = at?.start ?? null;
      close();
    }
  }
</script>

<svelte:window onresize={place} />

<div class="mention" bind:this={box}>
  <Field {label} {hint} {error} {optional} {hideLabel} {aside}>
    {#snippet children({ id, describedby, invalid })}
      <textarea
        {...rest}
        bind:this={element}
        class="control"
        {id}
        {rows}
        aria-describedby={[describedby, helpId].filter(Boolean).join(' ')}
        aria-invalid={invalid || undefined}
        aria-autocomplete="list"
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        bind:value
        oninput={(e) => {
          if (!(e as unknown as InputEvent).isComposing) update();
        }}
        oncompositionstart={() => (composing = true)}
        oncompositionend={() => {
          composing = false;
          update();
        }}
        onclick={update}
        onscroll={place}
        onblur={close}
        {onkeydown}
      ></textarea>
    {/snippet}
  </Field>
  <span id={helpId} class="visually-hidden">{t('mention.help')}</span>
  <ul class="list" class:at-caret={top !== null} style:--at-top={top === null ? undefined : `${top}px`} id={listId} role="listbox" aria-label={t('mention.list')} hidden={!open}>
    {#each items as e, i (e.id)}
      <!-- Keyboard selection happens on the text area (aria-activedescendant); the click is for pointers. -->
      <!-- svelte-ignore a11y_click_events_have_key_events -->
      <li
        id="{listId}-{i}"
        role="option"
        aria-selected={i === active}
        class:active={i === active}
        onpointerdown={(ev) => ev.preventDefault()}
        onclick={() => choose(e)}
      >
        <span class="name">{e.name}</span>
        <span class="meta">{[t(`mention.type.${e.type}` as MessageKey), ...e.aliases.slice(0, 3)].join(' · ')}</span>
      </li>
    {/each}
  </ul>
  <span class="visually-hidden" aria-live="polite">{announce}</span>
</div>

<style>
  .mention {
    position: relative;
  }
  .list {
    position: absolute;
    z-index: var(--z-sticky);
    inset-inline: 0;
    top: calc(100% + 4px);
    max-height: min(20rem, 45dvh);
    overflow-y: auto;
    margin: 0;
    padding: var(--sp-1);
    list-style: none;
    border: 1px solid var(--c-line-strong);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    box-shadow: var(--shadow-3);
  }
  .list.at-caret {
    top: var(--at-top);
  }
  li {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 var(--sp-2);
    min-height: var(--tap);
    padding: var(--sp-2) var(--sp-3);
    border-radius: var(--r-sm);
    cursor: pointer;
  }
  li:hover {
    background: var(--c-paper-sunken);
  }
  li.active {
    background: var(--c-accent-soft);
    outline: 1px solid var(--c-accent);
  }
  .name {
    font-family: var(--font-serif);
    font-size: var(--fs-md);
  }
  .meta {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
</style>
