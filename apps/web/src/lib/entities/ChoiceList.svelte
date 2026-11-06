<script lang="ts" generics="V extends string">
  // One choice among a few, each with a sentence saying what it means (radio group). The sentence
  // describes the radio rather than naming it, so the accessible name stays short.
  interface Option {
    value: V;
    label: string;
    description: string;
  }
  interface Props {
    label: string;
    options: readonly Option[];
    value: V;
    hint?: string | undefined;
    error?: string | undefined;
    disabled?: boolean;
  }
  const uid = $props.id();
  let { label, options, value = $bindable(), hint, error, disabled = false }: Props = $props();
</script>

<fieldset class="choices" aria-describedby={[hint ? `ch-${uid}-hint` : '', error ? `ch-${uid}-err` : ''].filter(Boolean).join(' ') || undefined}>
  <legend>{label}</legend>
  {#each options as o (o.value)}
    <div class="choice" class:checked={o.value === value}>
      <input
        id="ch-{uid}-{o.value}"
        type="radio"
        name="ch-{uid}"
        value={o.value}
        checked={o.value === value}
        {disabled}
        aria-describedby="ch-{uid}-{o.value}-d"
        onchange={() => (value = o.value)}
      />
      <label for="ch-{uid}-{o.value}">{o.label}</label>
      <p id="ch-{uid}-{o.value}-d" class="desc">{o.description}</p>
    </div>
  {/each}
  {#if hint}<p class="hint" id="ch-{uid}-hint">{hint}</p>{/if}
  {#if error}<p class="error" id="ch-{uid}-err">{error}</p>{/if}
</fieldset>

<style>
  .choices {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  legend {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
  .choice {
    position: relative;
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: var(--sp-3);
    align-items: center;
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
    transition: border-color var(--dur-1) var(--ease-out);
  }
  .choice.checked {
    border-color: var(--c-accent);
    box-shadow: inset 3px 0 0 var(--c-accent);
  }
  .choice:has(input:focus-visible) {
    outline: 2px solid var(--c-accent);
    outline-offset: 1px;
  }
  /* Above the label's click-anywhere overlay, so the control itself is what a pointer hits. */
  input {
    position: relative;
    z-index: 1;
    width: 1.1rem;
    height: 1.1rem;
    margin: 0;
    accent-color: var(--c-accent);
  }
  label {
    min-height: var(--tap);
    display: flex;
    align-items: center;
    font-weight: var(--fw-medium);
    cursor: pointer;
  }
  /* The whole card takes the click; the label stays the radio's name. */
  label::after {
    content: '';
    position: absolute;
    inset: 0;
  }
  .desc {
    grid-column: 2;
    margin-top: calc(-1 * var(--sp-2));
    padding-bottom: var(--sp-1);
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .hint {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .error {
    font-size: var(--fs-sm);
    color: var(--c-danger);
    font-weight: var(--fw-medium);
  }
</style>
