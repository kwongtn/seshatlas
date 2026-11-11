<script lang="ts">
  // The switch for soft techniques and the techniques of the pack in use (MRE SO6, plan 3.5). Off by default. When the pack has no
  // techniques the switch cannot be turned on, says why in plain words and names the pack to choose. Ticking is the person's choice;
  // the pack's own `enabled_default` marks are used when the switch is first turned on (the built-in packs set none). Nothing here
  // says what a technique means (P2): a name, a rule count, and where the sources are.
  import {
    type CaseSettings,
    defaultTechniqueIds,
    effectiveLocaleChain,
    type QuestionPack,
    resolveI18n,
  } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import Switch from '../../components/Switch.svelte';
  import { i18n, loadArea, t } from '../../i18n/index.svelte.js';
  import { SOFT_TECHNIQUES_MAX } from './soft.js';

  interface Props {
    settings: CaseSettings;
    /** null until it arrives, or when none is installed. */
    pack: QuestionPack | null;
    onchange: (soft: CaseSettings['soft']) => void;
  }
  let { settings, pack, onchange }: Props = $props();

  // Idempotent; the candidates route loads the area too, and the strings of a screen that mounts this early arrive here.
  void loadArea('rectifySoft');

  const uid = $props.id();
  const packsHref = `${resolve('/settings/packs')}#methods`;
  const chain = $derived(effectiveLocaleChain({ ui_locale: i18n.locale }));
  const techniques = $derived(pack?.techniques ?? []);
  const ticked = $derived(new Set(settings.soft.techniques));
  const missing = $derived(
    pack ? settings.soft.techniques.filter((id) => !techniques.some((x) => x.id === id)).length : 0,
  );
  const full = $derived(settings.soft.techniques.length >= SOFT_TECHNIQUES_MAX);
  // A switch that is on can always be turned off; one that is off needs techniques to turn on.
  const cannotEnable = $derived(!settings.soft.enabled && techniques.length === 0);

  function setEnabled(on: boolean) {
    if (on === settings.soft.enabled) return;
    const chosen = settings.soft.techniques;
    onchange({
      enabled: on,
      techniques: on && chosen.length === 0 && pack ? defaultTechniqueIds(pack) : chosen,
    });
  }

  function tick(id: string, on: boolean) {
    const rest = settings.soft.techniques.filter((x) => x !== id);
    onchange({ enabled: settings.soft.enabled, techniques: on ? [...rest, id] : rest });
  }
</script>

<div class="soft" role="group" aria-labelledby="soft-{uid}">
  <p class="title"><strong id="soft-{uid}">{t('rectify.soft.toggle.title')}</strong></p>
  <Switch
    label={t('rectify.soft.toggle.switch')}
    hint={t('rectify.soft.toggle.hint')}
    disabled={cannotEnable}
    bind:checked={() => settings.soft.enabled, setEnabled}
  />

  {#if !pack}
    <p class="meta" role="note">{t('rectify.soft.toggle.noPack')}</p>
  {:else if techniques.length === 0}
    <p class="meta" role="note">
      {t('rectify.soft.toggle.noTechniques')}
      <a href={packsHref}>{t('rectify.soft.toggle.packs')}</a>
    </p>
  {/if}

  {#if settings.soft.enabled && techniques.length > 0}
    <fieldset class="list">
      <legend class="meta">{t('rectify.soft.toggle.list')}</legend>
      {#each techniques as x (x.id)}
        {@const on = ticked.has(x.id)}
        <label class="check">
          <input
            type="checkbox"
            checked={on}
            disabled={!on && full}
            aria-describedby="soft-{uid}-{x.id}"
            onchange={(e) => tick(x.id, e.currentTarget.checked)}
          />
          <span>{resolveI18n(x.name, chain) ?? x.id}</span>
          <span class="meta" id="soft-{uid}-{x.id}">
            {t('rectify.soft.toggle.rules', { n: x.rules.length })}
          </span>
        </label>
      {/each}
      {#if settings.soft.techniques.length === 0}
        <p class="meta" role="note">{t('rectify.soft.toggle.none')}</p>
      {/if}
      {#if full}<p class="meta">{t('rectify.soft.toggle.max', { n: SOFT_TECHNIQUES_MAX })}</p>{/if}
    </fieldset>
  {/if}
  {#if missing > 0}
    <p class="meta" role="note">{t('rectify.soft.toggle.missing', { n: missing })}</p>
  {/if}
</div>

<style>
  .soft {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-width: 0;
  }
  p {
    margin: 0;
  }
  .meta {
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    min-width: 0;
    margin: 0;
    padding: 0;
    border: 0;
  }
  .check {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-3);
    min-block-size: var(--tap);
  }
</style>
