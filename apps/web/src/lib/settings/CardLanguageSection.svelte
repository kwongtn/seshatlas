<script lang="ts">
  // Which language card names, meanings and spread positions are shown in (ADR-0020). "Same as
  // interface" follows the interface language; the other choices are the shipped locales plus every
  // locale an installed deck has text in.
  import { CARD_LANGUAGE_AUTO } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import ErrorState from '../components/ErrorState.svelte';
  import Select from '../components/Select.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import { t } from '../i18n/index.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings, sectionSave } from './save.svelte.js';

  const AUTONYM: Record<string, string> = {
    en: 'English',
    'zh-CN': '简体中文',
    'zh-TW': '繁體中文',
  };
  function nameOf(tag: string): string {
    const known = AUTONYM[tag];
    if (known) return known;
    try {
      return `${new Intl.DisplayNames([tag], { type: 'language' }).of(tag) ?? tag} (${tag})`;
    } catch {
      return tag;
    }
  }

  const saver = sectionSave();
  let language = $state<string>(loadedSettings().card_language);

  const decks = resource((signal) => call('GET /api/decks', { signal }));
  const options = $derived.by(() => {
    const tags = new Set(['en', 'zh-CN', 'zh-TW']);
    for (const d of decks.data ?? []) for (const l of d.locales) tags.add(l);
    if (language !== CARD_LANGUAGE_AUTO) tags.add(language); // a deck that is gone must not hide the choice
    const [first, second, third, ...rest] = [...tags];
    return [
      { value: CARD_LANGUAGE_AUTO, label: t('settings.cardLang.auto') },
      ...[first, second, third, ...rest.sort()].flatMap((tag) =>
        tag ? [{ value: tag, label: nameOf(tag) }] : [],
      ),
    ];
  });
</script>

<SettingsSection
  id="languages"
  title={t('settings.cardLang.title')}
  lead={t('settings.cardLang.lead')}
  onsave={decks.data ? (form) => saver.save({ card_language: language }, { root: form }) : undefined}
  busy={saver.busy}
  error={saver.error}
>
  {#if decks.loading}
    <Skeleton lines={2} />
  {:else if decks.error}
    <ErrorState error={decks.error} onretry={decks.retry} compact />
  {:else}
    <Select
      label={t('settings.cardLang.label')}
      hint={t('settings.cardLang.hint')}
      error={saver.field('card_language')}
      {options}
      bind:value={language}
    />
  {/if}
</SettingsSection>
