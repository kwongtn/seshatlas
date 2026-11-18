<script lang="ts">
  import { tick } from 'svelte';
  import { usernameOf } from '../api/client.svelte.js';
  import Segmented from '../components/Segmented.svelte';
  import TextInput from '../components/TextInput.svelte';
  import TimeZoneField from '../components/TimeZoneField.svelte';
  import { errorMessage } from '../errors.js';
  import { i18n, t, type UiLocale } from '../i18n/index.svelte.js';
  import { type ThemeChoice, theme } from '../theme.svelte.js';
  import SettingsSection from './SettingsSection.svelte';
  import { loadedSettings, sectionSave } from './save.svelte.js';

  const initial = loadedSettings();
  const saver = sectionSave();
  const display = sectionSave();

  const username = $derived(usernameOf());
  let name = $state(initial.name);
  let tz = $state(initial.tz);
  let uiLocale = $state<UiLocale>(initial.ui_locale);
  let themeChoice = $state<ThemeChoice>(theme.choice);
  let submitted = $state(false);
  // The language toggle in the sidebar changes this same setting: follow it, so this control never shows another one.
  $effect(() => {
    uiLocale = i18n.locale as UiLocale;
  });

  const nameError = $derived(
    submitted && !name.trim() ? t('settings.profile.nameRequired') : saver.field('name'),
  );

  async function save(form: HTMLFormElement) {
    submitted = true;
    if (!name.trim()) {
      await tick(); // aria-invalid is set when the DOM updates
      form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
      return;
    }
    if (await saver.save({ name: name.trim(), tz }, { root: form })) submitted = false;
  }

  // Language applies at once and is saved on its own; a failed save puts the old one back.
  async function changeLocale(next: UiLocale) {
    const previous = loadedSettings().ui_locale;
    i18n.locale = next;
    if (!(await display.save({ ui_locale: next }, { toast: false }))) {
      uiLocale = previous;
      i18n.locale = previous;
    }
  }
</script>

<SettingsSection
  id="profile"
  title={t('settings.profile.title')}
  lead={t('settings.profile.lead')}
  onsave={save}
  busy={saver.busy}
  error={saver.error}
>
  <TextInput
    label={t('settings.profile.name')}
    bind:value={name}
    error={nameError}
    autocomplete="name"
    maxlength={100}
  />
  {#if username}
    <TextInput
      label={t('settings.profile.username')}
      hint={t('settings.profile.usernameNote')}
      value={username}
      readonly
      autocomplete="off"
    />
  {/if}
  <TimeZoneField
    label={t('settings.profile.tz')}
    hint={t('settings.profile.tzHint')}
    error={saver.field('tz')}
    bind:value={tz}
  />
  <div class="display">
    <Segmented
      label={t('settings.profile.uiLocale')}
      options={[
        { value: 'en', label: t('locale.en') },
        { value: 'zh-CN', label: t('locale.zh-CN') },
        { value: 'zh-TW', label: t('locale.zh-TW') },
      ]}
      bind:value={uiLocale}
      onchange={changeLocale}
    />
    <Segmented
      label={t('theme.label')}
      options={[
        { value: 'auto', label: t('theme.auto'), icon: 'auto' },
        { value: 'light', label: t('theme.light'), icon: 'sun' },
        { value: 'dark', label: t('theme.dark'), icon: 'moon' },
      ]}
      bind:value={themeChoice}
      onchange={(v) => (theme.choice = v)}
    />
    <p class="meta">{t('settings.profile.displayNote')}</p>
    {#if display.error}<p class="error" role="alert">{errorMessage(display.error)}</p>{/if}
  </div>
</SettingsSection>

<style>
  .display {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding-top: var(--sp-4);
    border-top: 1px solid var(--c-line);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
