<script lang="ts">
  // The entity page's birth charts (SPEC §12.4-12.6, ADR-0047): 紫微斗数, 八字 and the western natal chart as
  // the server calculated them. A chart that cannot be had is explained with the exact fix, never an error.
  // Everything is a calculation; the footer of each block says so, and nothing here interprets it.
  import {
    type ChartLanguageChoice,
    type ChartReason,
    type ChartState,
    chartLanguageChoice,
    type EntityConsentState,
    type EntityView,
  } from '@seshatlas/core';
  import { untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import { resource } from '../api/resource.svelte.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Segmented from '../components/Segmented.svelte';
  import Select from '../components/Select.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import Tabs from '../components/Tabs.svelte';
  import TextInput from '../components/TextInput.svelte';
  import { errorCode } from '../errors.js';
  import { i18n, loadLocale, type MessageKey, type Params, t, tIn } from '../i18n/index.svelte.js';
  import { loadMethods } from '../methods/api.js';
  import { settings } from '../settings.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import BaziChart from './BaziChart.svelte';
  import { CHART_TAB, type CopyLanguage, copyGate, copyLanguage } from './copy.js';
  import { languageNote, provideChartLang, resolveChartLang } from './language.js';
  import { baziPayload, westernPayload, ziweiPayload } from './payload.js';
  import WesternChart from './WesternChart.svelte';
  import ZiweiChart from './ZiweiChart.svelte';

  interface Props {
    entity: EntityView;
    consent: EntityConsentState;
    states: readonly ChartState[];
    /** A trashed entity: the explanations stay, the charts and the copy do not. */
    readonly?: boolean;
  }
  let { entity, consent, states, readonly = false }: Props = $props();

  type Provider = ChartState['provider_id'];
  const PROVIDERS: readonly Provider[] = ['ziwei', 'bazi', 'western-astrology'];
  const stateOf = (id: Provider) => states.find((s) => s.provider_id === id);

  const anyOk = $derived(states.some((s) => s.status === 'ok'));
  // svelte-ignore state_referenced_locally (only the first tab shown is chosen from the states)
  let selected = $state<Provider>(states.find((s) => s.status === 'ok')?.provider_id ?? 'ziwei');

  // The language of the charts (ADR-0058): a setting of the Charts group, remembered on the server, apart from the
  // interface language. The chart region (below) reads in it; the title, tabs, date and copy controls keep the interface.
  const choice = $derived(chartLanguageChoice(settings.current?.charts));
  const lang = $derived(resolveChartLang(choice, i18n.locale));
  provideChartLang({ lang: () => lang, chosen: () => choice !== 'auto' });
  const tc = (key: MessageKey, params?: Params) => tIn(lang, key, params);
  // Traditional text comes from a table that loads on demand (it is already there with a Traditional interface).
  $effect(() => {
    if (lang === 'zh-TW') loadLocale('zh-TW').catch(() => {});
  });
  const AUTONYM = { en: 'English', 'zh-CN': '简体中文', 'zh-TW': '繁體中文' } as const;
  let picked = $state<ChartLanguageChoice>(untrack(() => choice));
  $effect(() => {
    picked = choice;
  });
  async function pickLanguage(next: ChartLanguageChoice) {
    try {
      await call('PATCH /api/settings/charts', { body: { language: next } });
      // The settings document carries the group too: reload it, or a later whole-document save would undo this one.
      await settings.load(true);
      // 紫微's names are calculated in the language, so they are asked for again.
      charts.retry();
      announce = t('charts.lang.changed', {
        language: next === 'auto' ? t('charts.lang.auto') : AUTONYM[next],
      });
    } catch {
      picked = choice;
      announce = t('charts.lang.failed');
      toasts.show(announce, { tone: 'error' });
    }
  }

  // The as-of date: empty asks for today in the owner's zone; the answer says which date it used.
  let asOf = $state<string | undefined>();
  let draft = $state('');
  let dateError = $state('');
  let announce = $state('');
  let userAsked = false;
  const charts = resource((signal) =>
    anyOk && !readonly
      ? call('GET /api/entities/:id/charts', {
          params: { id: entity.id },
          query: asOf ? { as_of: asOf } : {},
          signal,
        })
      : Promise.resolve(null),
  );
  // The names of the schools, for "Options used" (the payload holds only the school's id and the pack's id@version).
  const methods = resource((signal) =>
    anyOk && !readonly ? loadMethods(signal) : Promise.resolve([]),
  );
  const schoolLabel = (pack: string | null, id: string | null): string =>
    id === null
      ? ''
      : (methods.data?.find((m) => m.ref === pack)?.schools?.find((s) => s.id === id)?.name ?? id);
  $effect(() => {
    const d = charts.data;
    if (!d) return;
    // Only "today" is taken from the answer; a date the person is typing must not be rewritten under their hands.
    if (untrack(() => asOf) === undefined) draft = d.as_of;
    if (userAsked) announce = t('charts.updated', { date: d.as_of });
  });

  // A typed date is asked for 400 ms after the last change, at once on blur or Enter (digits typed in a row are asked for once, a half-typed year not at all).
  let pending: ReturnType<typeof setTimeout> | undefined;
  function applyDate() {
    clearTimeout(pending);
    pending = undefined;
    const ok = /^\d{4}-\d{2}-\d{2}$/.test(draft) && draft >= '1900-01-01' && draft <= '2100-12-31';
    dateError = ok ? '' : t('charts.asOfInvalid');
    if (!ok) return;
    userAsked = true;
    asOf = draft;
  }
  const typed = () => {
    clearTimeout(pending);
    pending = setTimeout(applyDate, 400);
  };
  const settle = () => {
    if (pending !== undefined) applyDate();
  };
  $effect(() => () => clearTimeout(pending));
  function today() {
    clearTimeout(pending);
    pending = undefined;
    dateError = '';
    userAsked = true;
    if (asOf === undefined) charts.retry();
    else asOf = undefined;
  }

  // Where to fix a missing input.
  const edit = $derived(resolve('/entities/[id]/edit', { id: entity.id }));
  const fixes = (reason: ChartReason | null): { href: string; label: string }[] => {
    const settingsLink = {
      href: `${resolve('/settings')}#charts`,
      label: t('charts.fix.settings'),
    };
    switch (reason) {
      case 'birth_missing':
      case 'birth_time_unknown':
      case 'date_out_of_range':
        return [{ href: `${edit}#birth`, label: t('charts.fix.birth') }];
      case 'gender_missing':
        return [{ href: edit, label: t('charts.fix.gender') }];
      case 'longitude_missing':
      case 'latitude_missing':
        return [{ href: `${edit}#birth`, label: t('charts.fix.place') }, settingsLink];
      default:
        return [settingsLink];
    }
  };

  // Copy as Markdown: a sensitive export, gated like a bundle (copy.ts).
  const gate = $derived(
    copyGate(consent, settings.current?.redaction_options.keep_birth_data ?? false),
  );
  let copyLang = $state<CopyLanguage>('auto');
  let confirmOpen = $state(false);
  let by = $state<Provider>('ziwei');
  let handCopy = $state('');
  async function copy() {
    confirmOpen = false;
    // The server writes the record and answers with the text in one step: no record, no copy (ADR-0050).
    let text: string;
    try {
      text = (
        await call('POST /api/entities/:id/charts/copy', {
          params: { id: entity.id },
          body: {
            provider_id: by,
            language: copyLanguage(copyLang, lang),
            ...(charts.data ? { as_of: charts.data.as_of } : {}),
          },
        })
      ).content;
    } catch (e) {
      handCopy = '';
      announce =
        errorCode(e) === 'CONSENT_REQUIRED'
          ? t('charts.copy.refused')
          : t('charts.copy.recordFailed');
      toasts.show(announce, { tone: 'error' });
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      handCopy = '';
      announce = t('charts.copy.done');
      toasts.show(t('charts.copy.done'), { tone: 'success' });
    } catch {
      // No clipboard (insecure context, permission): offer the text to copy by hand. The copy is recorded.
      handCopy = text;
      announce = t('charts.copy.failed');
    }
  }
</script>

<section id="birth-charts" class="charts" aria-labelledby="h-birth-charts">
  <h2 id="h-birth-charts">{t('charts.title')}</h2>
  <p class="meta">{t('charts.lead')}</p>

  {#if anyOk && !readonly}
    <div class="asof">
      <TextInput
        type="date"
        label={t('charts.asOf')}
        hint={t('charts.asOfHint', { tz: charts.data?.tz ?? 'none' })}
        error={dateError || undefined}
        min="1900-01-01"
        max="2100-12-31"
        bind:value={draft}
        onchange={typed}
        onblur={settle}
        onkeydown={(e) => e.key === 'Enter' && settle()}
      />
      <Button size="sm" variant="ghost" icon="loop" onclick={today}>{t('charts.asOfToday')}</Button>
    </div>
    <div class="langctl">
      <Segmented
        size="sm"
        label={t('charts.lang.label')}
        options={[
          { value: 'auto', label: t('charts.lang.auto') },
          { value: 'en', label: AUTONYM.en },
          { value: 'zh-CN', label: AUTONYM['zh-CN'] },
          { value: 'zh-TW', label: AUTONYM['zh-TW'] },
        ]}
        bind:value={picked}
        onchange={pickLanguage}
      />
    </div>
  {/if}

  <Tabs
    label={t('charts.tabs')}
    tabs={PROVIDERS.map((id) => {
      const name = t(CHART_TAB[id] ?? 'charts.title');
      return { id, label: stateOf(id)?.status === 'ok' ? name : t('charts.tabBlocked', { name }) };
    })}
    bind:selected
  >
    {#snippet panel(id)}
      {@const st = stateOf(id)}
      {@const chart = charts.data?.charts.find((c) => c.provider_id === id)}
      {#if !st || st.status !== 'ok'}
        <div class="state" role="note">
          <p><strong>{t('charts.notShown')}</strong></p>
          <p>{t('charts.reason', { reason: st?.reason ?? 'other' })}</p>
          {#if !readonly}
            <p class="fixes">
              {#each fixes(st?.reason ?? null) as f (f.href)}<a href={f.href}>{f.label}</a>{/each}
            </p>
          {/if}
        </div>
      {:else if readonly}
        <p class="meta">{t('charts.trashed')}</p>
      {:else if charts.error && !charts.data}
        <ErrorState compact error={charts.error} onretry={charts.retry} title={t('charts.failed')} />
      {:else if !chart?.payload}
        <div aria-busy="true"><Skeleton lines={5} /><span class="visually-hidden" role="status">{t('charts.working')}</span></div>
      {:else}
        {@const asOfDate = charts.data?.as_of ?? ''}
        {@const zw = id === 'ziwei' ? ziweiPayload(chart.payload) : null}
        {@const bz = id === 'bazi' ? baziPayload(chart.payload) : null}
        {@const we = id === 'western-astrology' ? westernPayload(chart.payload) : null}
        {@const bzWestern = id === 'bazi' && stateOf('western-astrology')?.status === 'ok' ? westernPayload(charts.data?.charts.find((c) => c.provider_id === 'western-astrology')?.payload) : null}
        {@const note = languageNote(id, lang, we?.labels, choice !== 'auto')}
        <div class="body" aria-busy={charts.loading}>
          <div class="region" {lang}>
            {#if st.approximate_time}<p class="note">{tc('charts.approx')}</p>{/if}
            {#each st.notes ?? [] as n (n.code)}
              {#if n.code === 'pack_fallback'}
                <p class="note">{tc('charts.packFallback', { reason: n.reason, wanted: n.wanted, used: n.in_use ?? tc('charts.we.packBuiltIn') })}</p>
              {/if}
            {/each}
            {#if note}<p class="note">{tc(note)}</p>{/if}
            {#if zw}
              <ZiweiChart payload={zw} asOf={asOfDate} {schoolLabel} />
            {:else if bz}
              <BaziChart payload={bz} western={bzWestern} {schoolLabel} />
            {:else if we}
              <WesternChart payload={we} asOf={asOfDate} birthHref={`${edit}#birth`} houseState={st.houses} />
            {:else}
              <p class="meta">{tc('charts.failed')}</p>
            {/if}
            <p class="foot">{tc('sky.footer', { provider: chart.provider_id, version: chart.provider_version ?? '' })}</p>
          </div>

          {#if gate === 'ok'}
            <div class="copy">
              <Select
                label={t('charts.copy.lang')}
                bind:value={copyLang}
                options={[
                  { value: 'auto', label: t('charts.copy.langAuto') },
                  { value: 'zh-CN', label: '简体中文' },
                  { value: 'zh-TW', label: '繁體中文' },
                  { value: 'en', label: 'English' },
                ]}
              />
              <Button icon="copy" onclick={() => { by = id; confirmOpen = true; }}>{t('charts.copy.button')}</Button>
            </div>
          {:else if gate === 'consent'}
            <p class="meta">{t('charts.copy.consent', { name: entity.name })} <a href="#consent">{t('charts.copy.consentLink')}</a></p>
          {:else}
            <p class="meta">
              {t('charts.copy.birth', { name: entity.name })}
              <a href="#consent">{t('charts.copy.exportsLink')}</a> · <a href={`${resolve('/settings')}#privacy`}>{t('charts.copy.privacyLink')}</a>
            </p>
          {/if}
          {#if handCopy}
            <label class="hand">
              <span>{t('charts.copy.text')}</span>
              <textarea readonly rows="8" value={handCopy}></textarea>
            </label>
            <p class="meta">{t('charts.copy.failed')}</p>
          {/if}
        </div>
      {/if}
    {/snippet}
  </Tabs>

  <Dialog bind:open={confirmOpen} title={t('charts.copy.confirmTitle')} size="sm">
    <p>{t('charts.copy.confirmBody', { name: entity.name })}</p>
    {#snippet footer()}
      <Button variant="ghost" onclick={() => (confirmOpen = false)}>{t('common.cancel')}</Button>
      <Button variant="primary" icon="copy" onclick={copy}>{t('charts.copy.confirm')}</Button>
    {/snippet}
  </Dialog>
  <span class="visually-hidden" role="status">{announce}</span>
</section>

<style>
  .charts {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    scroll-margin-top: var(--sp-6);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  .asof {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: var(--sp-3);
  }
  @media (pointer: coarse) {
    .langctl :global(label),
    .asof :global(.btn) {
      min-height: var(--tap);
    }
  }
  .state,
  .note {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .state {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .note {
    background: var(--c-warning-soft);
  }
  .fixes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
  }
  .fixes a,
  .body a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  .body,
  .region {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    min-width: 0;
  }
  .foot {
    color: var(--c-ink-muted);
    font-size: var(--fs-xs);
    font-style: italic;
  }
  .copy {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-3);
  }
  .hand {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    font-size: var(--fs-sm);
  }
  .hand textarea {
    width: 100%;
    font: inherit;
    padding: var(--sp-2);
    border: 1px solid var(--c-line);
    border-radius: var(--r-sm);
    background: var(--c-paper-raised);
    color: var(--c-ink);
  }
</style>
