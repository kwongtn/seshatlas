<script lang="ts">
  // The question at the end of setup (ADR-0078): calm, two buttons of equal weight, none preselected, no way to get it wrong.
  // The answer and the time are saved in the settings document, which is also how "asked once" is remembered.
  import { onMount } from 'svelte';
  import Button from '../components/Button.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import { t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';
  import Brand from '../shell/Brand.svelte';
  import { firstRun } from './firstRun.svelte.js';

  let answering = $state<'yes' | 'no' | null>(null);
  let failure = $state<unknown>(null);
  let heading = $state<HTMLElement>();

  // The form that was just submitted is gone: put the focus on the new question.
  onMount(() => heading?.focus());

  async function answer(on: boolean) {
    answering = on ? 'yes' : 'no';
    failure = null;
    try {
      const current = await settings.load();
      await settings.save({
        ...settings.toInput(current),
        beginner_mode: on,
        help_asked_at: new Date().toISOString(),
      });
      firstRun.ask = false;
    } catch (e) {
      failure = e;
    } finally {
      answering = null;
    }
  }
</script>

<main class="gate" id="main">
  <div class="panel surface">
    <Brand size={36} />
    <h1>{t('setup.done')}</h1>
    <h2 id="first-help" tabindex="-1" bind:this={heading}>{t('setup.help.title')}</h2>
    <p class="lead">{t('setup.help.body')}</p>
    <div class="choices" role="group" aria-labelledby="first-help">
      <Button size="lg" variant="secondary" loading={answering === 'yes'} disabled={answering === 'no'} onclick={() => answer(true)}>
        {t('setup.help.yes')}
      </Button>
      <Button size="lg" variant="secondary" loading={answering === 'no'} disabled={answering === 'yes'} onclick={() => answer(false)}>
        {t('setup.help.no')}
      </Button>
    </div>
    {#if failure}<ErrorState error={failure} compact />{/if}
  </div>
</main>

<style>
  .gate {
    display: grid;
    place-items: center;
    min-height: 100dvh;
    padding: var(--sp-6) var(--gutter);
  }
  .panel {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    width: min(100%, 30rem);
    padding: var(--sp-6) var(--sp-5);
  }
  h1 {
    font-size: var(--fs-2xl);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  h2:focus {
    outline: none;
  }
  .lead {
    color: var(--c-ink-muted);
  }
  .choices {
    display: grid;
    gap: var(--sp-3);
  }
  @media (min-width: 30rem) {
    .choices {
      grid-template-columns: 1fr 1fr;
    }
  }
</style>
