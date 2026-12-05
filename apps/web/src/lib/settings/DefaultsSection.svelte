<script lang="ts">
  import type { RedactionProfile } from '@seshatlas/core';
  import { tick } from 'svelte';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import ErrorState from '../components/ErrorState.svelte';
  import Select from '../components/Select.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import Switch from '../components/Switch.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { compareText, t } from '../i18n/index.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings, sectionSave } from './save.svelte.js';

  const MIN_TOKENS = 500;
  const MAX_TOKENS = 60_000;

  const initial = loadedSettings();
  const saver = sectionSave();

  // '' stands for "none" in the selects (option values are strings).
  let deck = $state(initial.default_deck_id ?? '');
  let spread = $state(initial.default_spread_id ?? '');
  let template = $state(initial.bundle_defaults.template_id ?? '');
  let streaks = $state(initial.show_streaks);
  let clipboard = $state<RedactionProfile>(initial.redaction_defaults.clipboard);
  let file = $state<RedactionProfile>(initial.redaction_defaults.file);
  let maxTokens = $state<string | number | null>(initial.bundle_defaults.max_tokens);
  let submitted = $state(false);

  // Decks and spreads list every installed version; a default is an id and pins the newest.
  const catalog = resource(async (signal) => {
    const [decks, spreads, prompts] = await Promise.all([
      call('GET /api/decks', { signal }),
      call('GET /api/spreads', { signal }),
      call('GET /api/prompts', { signal }),
    ]);
    const templates = new Map<string, { id: string; name: string; version: number }>();
    for (const tpl of prompts.templates) {
      const seen = templates.get(tpl.id);
      if (!seen || tpl.version > seen.version) templates.set(tpl.id, tpl);
    }
    return {
      decks: decks.filter((d) => d.latest),
      spreads: spreads.filter((s) => s.latest),
      templates: [...templates.values()],
    };
  });

  type Option = { value: string; label: string };
  function options(
    items: readonly { id: string; name: string }[],
    current: string,
    none: string,
  ): Option[] {
    const out = [...items]
      .sort((a, b) => compareText(a.name, b.name))
      .map((i) => ({ value: i.id, label: i.name }));
    if (current && !out.some((o) => o.value === current))
      out.push({ value: current, label: t('settings.defaults.missing', { id: current }) });
    return [{ value: '', label: none }, ...out];
  }

  const profiles = $derived(
    (['none', 'pseudonymize', 'strip'] as const).map((p) => ({
      value: p,
      label: t(`settings.redaction.${p}`),
    })),
  );

  const tokens = $derived(Number(maxTokens));
  const tokensValid = $derived(
    Number.isInteger(tokens) && tokens >= MIN_TOKENS && tokens <= MAX_TOKENS,
  );
  const tokensError = $derived(
    submitted && !tokensValid
      ? t('settings.defaults.maxTokensError')
      : saver.field('bundle_defaults/max_tokens'),
  );

  async function save(form: HTMLFormElement) {
    submitted = true;
    if (!tokensValid) {
      await tick(); // aria-invalid is set when the DOM updates
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    const ok = await saver.save(
      {
        default_deck_id: deck || null,
        default_spread_id: spread || null,
        show_streaks: streaks,
        redaction_defaults: { clipboard, file },
        bundle_defaults: { template_id: template || null, max_tokens: tokens },
      },
      { root: form },
    );
    if (ok) submitted = false;
  }
</script>

<SettingsSection
  id="defaults"
  title={t('settings.defaults.title')}
  lead={t('settings.defaults.lead')}
  onsave={catalog.data ? save : undefined}
  busy={saver.busy}
  error={saver.error}
>
  {#if catalog.loading}
    <Skeleton lines={6} />
  {:else if catalog.error || !catalog.data}
    <ErrorState error={catalog.error} onretry={catalog.retry} compact />
  {:else}
    {@const data = catalog.data}
    <div class="grid">
      <Select
        label={t('settings.defaults.deck')}
        hint={t('settings.defaults.newestHint')}
        error={saver.field('default_deck_id')}
        options={options(data.decks, deck, t('settings.defaults.none'))}
        bind:value={deck}
      />
      <Select
        label={t('settings.defaults.spread')}
        hint={t('settings.defaults.newestHint')}
        error={saver.field('default_spread_id')}
        options={options(data.spreads, spread, t('settings.defaults.none'))}
        bind:value={spread}
      />
    </div>
    <Switch label={t('settings.defaults.streaks')} hint={t('settings.defaults.streaksHint')} bind:checked={streaks} />

    <fieldset class="group">
      <legend id="defaults-redaction" data-index>{t('settings.defaults.redaction')}</legend>
      <p class="meta">{t('settings.defaults.redactionLead')}</p>
      <div class="grid">
        <Select
          label={t('settings.defaults.clipboard')}
          hint={t(`settings.redaction.${clipboard}Hint`)}
          error={saver.field('redaction_defaults/clipboard')}
          options={profiles}
          bind:value={clipboard}
        />
        <Select
          label={t('settings.defaults.file')}
          hint={t(`settings.redaction.${file}Hint`)}
          error={saver.field('redaction_defaults/file')}
          options={profiles}
          bind:value={file}
        />
      </div>
    </fieldset>

    <fieldset class="group">
      <legend id="defaults-bundle" data-index>{t('settings.defaults.bundle')}</legend>
      <p class="meta">{t('settings.defaults.bundleLead')}</p>
      <div class="grid">
        <Select
          label={t('settings.defaults.template')}
          error={saver.field('bundle_defaults/template_id')}
          options={options(data.templates, template, t('settings.defaults.templateNone'))}
          bind:value={template}
        />
        <TextInput
          label={t('settings.defaults.maxTokens')}
          help="app:tokens"
          hint={t('settings.defaults.maxTokensHint', { min: MIN_TOKENS, max: MAX_TOKENS })}
          error={tokensError}
          type="number"
          inputmode="numeric"
          min={MIN_TOKENS}
          max={MAX_TOKENS}
          step={500}
          bind:value={maxTokens}
        />
      </div>
    </fieldset>
  {/if}
</SettingsSection>

<style>
  .grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 16rem), 1fr));
    gap: var(--sp-4);
    align-items: start;
  }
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
</style>
