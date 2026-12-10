<script lang="ts">
  // "Save as a picture" (M7.5b, ADR-0073; SVG or PNG and drawn text, M7.6b, ADR-0074): a button and a modal dialog that make an SVG
  // or PNG file of the chart on the page. The picture you see is the EXACT bytes the server answers (`preview: true`, in an
  // <img src="blob:...">, no record); Download asks again
  // with `preview: false`, which is the only call that writes the record, and only when it returns the file. The server decides
  // what may leave: choices it would refuse are greyed out here with the reason and the setting to change, and a refusal is
  // shown in plain words with its fix, never retried with something weaker. The client sends only bounded choices.
  import type {
    ChartExportBody,
    ChartExportKind,
    EntityConsentState,
    EntityView,
  } from '@seshatlas/core';
  import { humanDesignCentresWords } from '@seshatlas/core/chartviz';
  import { tick, untrack } from 'svelte';
  import { resolve } from '$app/paths';
  import { type FileAnswer, isBusy, postChartFile } from '../api/binary.js';
  import Button from '../components/Button.svelte';
  import Dialog from '../components/Dialog.svelte';
  import { type MessageKey, t } from '../i18n/index.svelte.js';
  import { settings } from '../settings.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import {
    EXPORT_KINDS,
    exportGates,
    type Fix,
    fileFields,
    firstKind,
    HEADER_LABEL,
    type Header,
    KIND_LABEL,
    type PackExport,
    PNG_SIZES,
    packOptions,
    type Reason,
    readFileChoice,
    reasonOf,
    THEME_LABEL,
    type Theme,
    writeFileChoice,
  } from './export.js';
  import type { ChartLang, ChartProvider } from './language.js';
  import { exportOptions, pictureState } from './picture-state.svelte.js';

  interface Props {
    entity: EntityView;
    consent: EntityConsentState;
    provider: ChartProvider;
    /** The date the page reads the chart at. */
    asOf: string;
    /** The language of the charts on the page. */
    language: ChartLang;
    /** The western chart has houses (a birth place is recorded and calculable): only then can angles be in the picture. */
    housesOk?: boolean;
    /** The Vedic chart has its Ascendant (a birth place is recorded and calculable): only then can the North Indian chart be drawn. */
    lagnaOk?: boolean;
    /** The pictures this chart cannot draw (a property has no Kua number, so no compass): greyed out with the reason, never asked of the server. */
    missing?: readonly ChartExportKind[];
    /** A file was saved and its record written: the page's "What has left the system" reads again. */
    onsaved?: (() => void) | undefined;
    /** The picture of an imported diagram pack the dialog saves (CP phase 3); the built-in pictures of the tab are then not offered. */
    pack?: PackExport | undefined;
  }
  let {
    entity,
    consent,
    provider,
    asOf,
    language,
    housesOk = false,
    lagnaOk = false,
    missing = [],
    onsaved,
    pack,
  }: Props = $props();
  const uid = $props.id();
  const picture = pictureState();

  /** A change waits this long before the preview is asked for again; the first request after opening goes at once. */
  const DEBOUNCE_MS = 300;
  /** "One at a time" is answered again this many times (after Retry-After) before it is shown as a failure. */
  const BUSY_TRIES = 8;

  let open = $state(false);
  let pick = $state<ChartExportKind>('bazi-pillars');
  let header = $state<Header>('minimal');
  let theme = $state<Theme>('light');
  // How the file is made. Remembered on this device (read when the dialog opens, written when a radio is chosen).
  let format = $state(readFileChoice().format);
  let editable = $state(readFileChoice().editable);
  let size = $state(readFileChoice().size);
  let background = $state(readFileChoice().background);
  let nonce = $state(0);

  // A pack's picture is the only one of its dialog: the tab's own pictures are not offered beside it (and a tab with none is fine).
  const kinds = $derived(pack ? [] : EXPORT_KINDS[provider]);
  const gates = $derived(exportGates(consent, settings.current));
  // The North Indian chart is drawn from the Ascendant, which needs the birth place, and the place must be allowed to leave (the South
  // chart needs neither): it is greyed out with the reason, and the dialog opens on the one that can be had.
  const northBlocked = $derived(!lagnaOk || !gates.place);
  const blocked = (k: ChartExportKind) =>
    ((k === 'vedic-north' || k === 'vedic-ashtakavarga') && northBlocked) || missing.includes(k);
  const kind = $derived<ChartExportBody['chart']>(
    pack
      ? pack.kind
      : kinds.includes(pick) && !blocked(pick)
        ? pick
        : (kinds.find((k) => !blocked(k)) ?? firstKind(provider)),
  );
  // Everything sent is a bounded choice; the options are what the picture on the page shows now.
  const body = $derived<ChartExportBody>({
    chart: kind,
    ...fileFields({ format, editable, size, background }),
    theme,
    header,
    as_of: asOf,
    language,
    options: pack ? packOptions(pack) : exportOptions(kind, picture),
  });
  // Every picture of the tab is greyed out (a Human Design chart of another chart-data pack than the standard one): nothing is asked of the
  // server, whose one generic refusal would not be true of this case. The sentence under the choice says why.
  const nothingToSave = $derived(!pack && kinds.length > 0 && kinds.every(blocked));
  // The preview is asked for again only when this really changes.
  const requestKey = $derived(open && !nothingToSave ? JSON.stringify([body, nonce]) : '');

  let previewUrl = $state<string | null>(null);
  let status = $state<'idle' | 'loading' | 'ready' | 'failed'>('idle');
  let reason = $state<Reason | null>(null);
  let waiting = $state(false);
  let said = $state('');
  let downloading = $state(false);
  let failure = $state<Reason | null>(null);
  let held: string | null = null;
  let fresh = true;
  let previewCtl: AbortController | undefined;
  let downloadCtl: AbortController | undefined;

  function openIt() {
    ({ format, editable, size, background } = readFileChoice());
    // The Vedic dialog opens on the picture the page shows (a square, the dasha bars or the nakshatra ring).
    if (picture?.vedic) pick = `vedic-${picture.vedic.layout}`;
    // The Feng Shui dialog opens on the first figure the page draws.
    if (picture?.fengshui) pick = picture.fengshui.kind;
    // The Mesoamerican and Western dialogs open on the picture the page shows (the birth day or the cycles; the wheel or the grid).
    if (provider === 'mesoamerican')
      pick =
        picture?.mesoamerican?.layout === 'cycles' ? 'mesoamerican-cycles' : 'mesoamerican-birth';
    if (provider === 'western-astrology')
      pick = picture?.westernCounts ? 'western-counts' : 'western';
    open = true;
  }
  /** A choice made on a radio is remembered; a choice made by a refusal's button is for this picture only. */
  const remember = () => writeFileChoice({ format, editable, size, background });

  function swapUrl(next: string | null) {
    if (held) URL.revokeObjectURL(held);
    held = next;
    previewUrl = next;
  }

  const sleep = (ms: number, signal: AbortSignal) =>
    new Promise<void>((done, stop) => {
      const timer = setTimeout(done, ms);
      signal.addEventListener(
        'abort',
        () => {
          clearTimeout(timer);
          stop(signal.reason);
        },
        { once: true },
      );
    });

  /** The route, again after Retry-After while another picture is being made (a refusal is never retried). */
  async function fetchFile(request: ChartExportBody, signal: AbortSignal): Promise<FileAnswer> {
    for (let tries = 1; ; tries++) {
      try {
        return await postChartFile(entity.id, request, signal);
      } catch (e) {
        if (!isBusy(e) || tries >= BUSY_TRIES) throw e;
        waiting = true;
        await sleep((e.retryAfterS ?? 1) * 1000, signal);
        waiting = false;
      }
    }
  }

  async function makePreview(request: ChartExportBody, signal: AbortSignal) {
    try {
      const file = await fetchFile({ ...request, preview: true }, signal);
      if (signal.aborted) return;
      swapUrl(URL.createObjectURL(file.blob));
      status = 'ready';
      reason = null;
      said = t('charts.export.updated');
    } catch (e) {
      if (signal.aborted) return;
      // A picture that is no longer what the choices say is not left on screen.
      swapUrl(null);
      reason = reasonOf(e, gates, entity.name, header, request.chart);
      status = 'failed';
      said = t(reason.key, reason.params);
    } finally {
      waiting = false;
    }
  }

  // On open and on every change of a choice: the same bytes the download would be, through the same gates, writing nothing.
  $effect(() => {
    if (!requestKey) return;
    const request = untrack(() => body);
    const ctl = new AbortController();
    previewCtl = ctl;
    status = 'loading';
    said = '';
    const timer = setTimeout(() => void makePreview(request, ctl.signal), fresh ? 0 : DEBOUNCE_MS);
    fresh = false;
    return () => {
      clearTimeout(timer);
      ctl.abort();
    };
  });

  // The dialog opens on its first choice (the checked one of the first group), after everything has been drawn.
  let grid: HTMLElement | undefined = $state();
  $effect(() => {
    const root = grid;
    if (root) void tick().then(() => root.querySelector<HTMLElement>('input:checked')?.focus());
  });

  // A refusal sits in the preview, which is under the controls on a phone: bring it into view (nothing moves when it already is).
  $effect(() => {
    if (status !== 'failed' || !reason) return;
    const root = grid;
    void tick().then(() =>
      root?.querySelector('.stage [role="alert"]')?.scrollIntoView?.({ block: 'nearest' }),
    );
  });

  /**
   * A button that goes away while it has focus ("Stop waiting", "Try again") would leave focus on the page behind the dialog,
   * where a keyboard or screen-reader user is lost (review P2). When that happens, focus goes to the next sensible control: the
   * retry button of the problem now shown, else the checked choice of the first group.
   */
  function keepFocus() {
    void tick().then(() => {
      const now = document.activeElement;
      if (now && now !== document.body) return;
      const root = grid;
      (
        root?.querySelector<HTMLElement>('.stage [role="alert"] button') ??
        root?.querySelector<HTMLElement>('input:checked')
      )?.focus();
    });
  }
  // The same when "Stop waiting" disappears because the wait ended by itself.
  $effect(() => {
    if (!waiting) untrack(keepFocus);
  });

  function closed() {
    open = false;
    fresh = true;
    previewCtl?.abort();
    downloadCtl?.abort();
    swapUrl(null);
    status = 'idle';
    reason = null;
    failure = null;
    waiting = false;
    downloading = false;
    said = '';
  }
  $effect(() => () => swapUrl(null));

  function stopWaiting() {
    if (downloading) downloadCtl?.abort();
    else {
      previewCtl?.abort();
      swapUrl(null);
      reason = { key: 'charts.export.err.other', fixes: [], refusal: false };
      status = 'failed';
    }
    waiting = false;
    keepFocus();
  }

  function save(file: FileAnswer, ext: string) {
    const href = URL.createObjectURL(file.blob);
    const link = document.createElement('a');
    link.href = href;
    link.download = file.filename ?? `seshatlas-picture.${ext}`;
    document.body.append(link);
    link.click();
    link.remove();
    // shortcut: the address is let go after a minute, when the browser has surely taken the file; a click can not tell us sooner.
    setTimeout(() => URL.revokeObjectURL(href), 60_000);
    return link.download;
  }

  async function download() {
    if (downloading || status !== 'ready') return;
    downloading = true;
    failure = null;
    const ctl = new AbortController();
    downloadCtl = ctl;
    try {
      // The only call that writes the record, and the record exists only if the file came back.
      const file = await fetchFile({ ...body, preview: false }, ctl.signal);
      const name = save(file, format);
      toasts.show(t('charts.export.saved', { file: name }), { tone: 'success' });
      open = false;
      onsaved?.();
    } catch (e) {
      failure = ctl.signal.aborted
        ? { key: 'charts.export.err.other', fixes: [], refusal: false }
        : reasonOf(e, gates, entity.name, header, body.chart);
    } finally {
      downloading = false;
      waiting = false;
    }
  }

  // The two ways out of a character that cannot be drawn as shapes: each changes a choice, the preview is asked for again, and
  // focus goes to the choice that changed. Never automatic, and the remembered choices are left as they were.
  function useShortHeader() {
    header = 'minimal';
    failure = null;
    void tick().then(() => document.getElementById(`${uid}-header-minimal`)?.focus());
  }
  function useEditableText() {
    format = 'svg';
    editable = true;
    failure = null;
    void tick().then(() => document.getElementById(`${uid}-text-live`)?.focus());
  }

  const href = (fix: Fix) =>
    fix === 'consent' || fix === 'exports'
      ? '#consent'
      : fix === 'place'
        ? `${resolve('/entities/[id]/edit', { id: entity.id })}#birth`
        : `${resolve('/settings')}#${fix === 'privacy' ? 'privacy' : 'defaults'}`;
  const fixLabel = (fix: Fix) =>
    fix === 'consent'
      ? t('charts.copy.consentLink')
      : fix === 'exports'
        ? t('charts.copy.exportsLink')
        : fix === 'privacy'
          ? t('charts.copy.privacyLink')
          : fix === 'place'
            ? t('charts.fix.place')
            : t('charts.export.fix.defaults');
  /** Where to fix a greyed-out North Indian chart: the place is missing, or it may not leave under the redaction settings. */
  const northFixes = $derived<Fix[]>([
    ...(lagnaOk ? [] : (['place'] as const)),
    ...(gates.place ? [] : (['privacy', 'defaults'] as const)),
  ]);

  const HEADERS = ['minimal', 'label', 'full'] as const;
  const THEMES = ['light', 'dark', 'print'] as const;
  const WHY_FIXES = ['privacy', 'defaults'] as const;
  const FORMATS = ['svg', 'png'] as const;
  const BACKGROUNDS = ['paper', 'transparent'] as const;
  const HINT: Record<Header, MessageKey> = {
    minimal: 'charts.export.header.minimalHint',
    label: 'charts.export.header.labelHint',
    full: 'charts.export.header.fullHint',
  };
  const describedBy = (h: Header, blocked: boolean) =>
    blocked ? `${uid}-hint-${h} ${uid}-why` : `${uid}-hint-${h}`;
  const fullBlocked = $derived(!gates.place);
  const alt = $derived(
    t('charts.export.previewAlt', {
      kind: pack ? pack.label : t(KIND_LABEL[kind as ChartExportKind]),
      theme: t(THEME_LABEL[theme]),
      header: t(HEADER_LABEL[header]),
    }),
  );
  const SIZE_LABEL = {
    1200: 'charts.export.size.small',
    2400: 'charts.export.size.medium',
    4096: 'charts.export.size.large',
  } as const satisfies Record<(typeof PNG_SIZES)[number], MessageKey>;
  const textMode = $derived(format === 'png' ? 'png' : editable ? 'live' : 'outlines');
  const planetsOnly = $derived(kind === 'western' && housesOk && !gates.place);
  const angles = $derived(kind === 'western' && housesOk && gates.place);
</script>

<Button icon="download" onclick={openIt}>{t('charts.export.button')}</Button>

{#snippet glyphFixes(r: Reason)}
  {#if r.glyph}
    <p class="fixes">
      {#if r.glyph !== 'pack' && header !== 'minimal'}<Button size="sm" onclick={useShortHeader}>{t('charts.export.glyph.short')}</Button>{/if}
      {#if format === 'svg'}<Button size="sm" onclick={useEditableText}>{t('charts.export.glyph.live')}</Button>{/if}
    </p>
  {/if}
{/snippet}

<Dialog bind:open title={t('charts.export.title')} description={t('charts.export.lead')} size="lg" onclose={closed}>
  {#if open}
    <div class="grid" bind:this={grid}>
      <div class="top">
        <div class="controls">
          <fieldset disabled={downloading}>
            {#if kinds.length > 1 || kinds.some(blocked)}
              <div class="group">
                <p class="legend" id="{uid}-pick">{t('charts.export.pick')}</p>
                <div class="row" role="radiogroup" aria-labelledby="{uid}-pick">
                  {#each kinds as k (k)}
                    <label class="chip" class:off={blocked(k)}><input type="radio" name="{uid}-pick" value={k} checked={kind === k && !blocked(k)} disabled={blocked(k)} aria-describedby={blocked(k) ? `${uid}-why-${k}` : undefined} onchange={() => (pick = k)} /><span>{t(KIND_LABEL[k])}</span></label>
                  {/each}
                </div>
                {#each kinds.filter(blocked) as b (b)}
                  <p class="why" id="{uid}-why-{b}">
                    {#if b === 'vedic-north' || b === 'vedic-ashtakavarga'}
                      {t(b === 'vedic-north' ? 'charts.export.refused.place' : 'charts.export.refused.placeAv')}
                      <span class="fixes">
                        {#each northFixes as f (f)}<a href={href(f)} onclick={() => (open = false)}>{fixLabel(f)}</a>{/each}
                      </span>
                    {:else if b === 'human-design-centres'}
                      {humanDesignCentresWords(language).standardOnly}
                    {:else}
                      {t(b === 'fengshui-mansions' ? 'charts.fs.pic.noKua' : 'charts.fs.pic.noPlate')}
                    {/if}
                  </p>
                {/each}
              </div>
            {/if}

            <div class="group">
              <p class="legend" id="{uid}-header">{t('charts.export.header')}</p>
              <div role="radiogroup" aria-labelledby="{uid}-header" class="options">
                {#each HEADERS as h (h)}
                  {@const blocked = h === 'full' && fullBlocked}
                  <label class="opt" class:off={blocked}>
                    <input
                      id="{uid}-header-{h}"
                      type="radio"
                      name="{uid}-header"
                      value={h}
                      checked={header === h}
                      disabled={blocked}
                      aria-describedby={describedBy(h, blocked)}
                      onchange={() => (header = h)}
                    />
                    <span class="name">{t(HEADER_LABEL[h])}</span>
                    <span class="hint" id="{uid}-hint-{h}">{t(HINT[h])}</span>
                  </label>
                {/each}
              </div>
              {#if fullBlocked}
                <p class="why" id="{uid}-why">
                  {t('charts.export.refused.header')}
                  <span class="fixes">
                    {#each WHY_FIXES as f (f)}<a href={href(f)} onclick={() => (open = false)}>{fixLabel(f)}</a>{/each}
                  </span>
                </p>
              {/if}
            </div>

            <div class="group">
              <p class="legend" id="{uid}-theme">{t('charts.export.theme')}</p>
              <div class="row" role="radiogroup" aria-labelledby="{uid}-theme" aria-describedby="{uid}-theme-hint">
                {#each THEMES as th (th)}
                  <label class="chip"><input type="radio" name="{uid}-theme" value={th} checked={theme === th} onchange={() => (theme = th)} /><span>{t(THEME_LABEL[th])}</span></label>
                {/each}
              </div>
              <p class="hint" id="{uid}-theme-hint">{t('charts.export.themeHint')}</p>
            </div>

            <div class="group">
              <p class="legend" id="{uid}-format">{t('charts.export.format')}</p>
              <div class="row" role="radiogroup" aria-labelledby="{uid}-format" aria-describedby="{uid}-format-hint">
                {#each FORMATS as f (f)}
                  <label class="chip"><input type="radio" name="{uid}-format" value={f} checked={format === f} onchange={() => { format = f; remember(); }} /><span>{t(`charts.export.format.${f}`)}</span></label>
                {/each}
              </div>
              <p class="hint" id="{uid}-format-hint">{t(`charts.export.format.${format}Hint`)}</p>
            </div>

            {#if format === 'svg'}
              <div class="group">
                <p class="legend" id="{uid}-text">{t('charts.export.text')}</p>
                <div role="radiogroup" aria-labelledby="{uid}-text" class="options">
                  {#each [false, true] as live (live)}
                    {@const mode = live ? 'live' : 'shapes'}
                    <label class="opt">
                      <input
                        id="{uid}-text-{mode}"
                        type="radio"
                        name="{uid}-text"
                        value={mode}
                        checked={editable === live}
                        aria-describedby="{uid}-text-hint-{mode}"
                        onchange={() => { editable = live; remember(); }}
                      />
                      <span class="name">{t(`charts.export.text.${mode}`)}</span>
                      <span class="hint" id="{uid}-text-hint-{mode}">{t(`charts.export.text.${mode}Hint`)}</span>
                    </label>
                  {/each}
                </div>
              </div>
            {:else}
              <div class="group">
                <p class="legend" id="{uid}-size">{t('charts.export.size')}</p>
                <div class="row" role="radiogroup" aria-labelledby="{uid}-size" aria-describedby="{uid}-size-hint">
                  {#each PNG_SIZES as n (n)}
                    <label class="chip"><input type="radio" name="{uid}-size" value={n} checked={size === n} onchange={() => { size = n; remember(); }} /><span>{t(SIZE_LABEL[n])}</span></label>
                  {/each}
                </div>
                <p class="hint" id="{uid}-size-hint">{t('charts.export.sizeHint')}</p>
              </div>
              <div class="group">
                <p class="legend" id="{uid}-bg">{t('charts.export.background')}</p>
                <div class="row" role="radiogroup" aria-labelledby="{uid}-bg" aria-describedby="{uid}-bg-hint">
                  {#each BACKGROUNDS as b (b)}
                    <label class="chip"><input type="radio" name="{uid}-bg" value={b} checked={background === b} onchange={() => { background = b; remember(); }} /><span>{t(`charts.export.background.${b}`)}</span></label>
                  {/each}
                </div>
                <p class="hint" id="{uid}-bg-hint">{t('charts.export.backgroundHint')}</p>
              </div>
              <p class="hint">{t('charts.export.text.png')}</p>
            {/if}
          </fieldset>
          <p class="hint">{t('charts.export.same')}</p>
        </div>

        <section class="preview" aria-labelledby="{uid}-pv">
          <h3 id="{uid}-pv">{t('charts.export.preview')}</h3>
          <div class="stage" aria-busy={status === 'loading'}>
            {#if previewUrl}<img class:dim={status === 'loading'} src={previewUrl} {alt} />{/if}
            {#if waiting}
              <p class="state">{t('charts.export.busy')} <Button size="sm" variant="ghost" onclick={stopWaiting}>{t('charts.export.stopWaiting')}</Button></p>
            {:else if status === 'loading'}
              <p class="state">{t('charts.export.loading')}</p>
            {/if}
            {#if status === 'failed' && reason}
              <div class="problem" role="alert">
                <p>{t(reason.key, reason.params)}</p>
                {#if reason.fixes.length}
                  <p class="fixes">{#each reason.fixes as f (f)}<a href={href(f)} onclick={() => (open = false)}>{fixLabel(f)}</a>{/each}</p>
                {/if}
                {@render glyphFixes(reason)}
                {#if !reason.refusal}<Button size="sm" onclick={() => { nonce++; keepFocus(); }}>{t('common.retry')}</Button>{/if}
              </div>
            {/if}
          </div>
        </section>
      </div>

      {#if !nothingToSave}
      <section class="leaves" aria-labelledby="{uid}-lv">
        <h3 id="{uid}-lv">{t('charts.export.leaves')}</h3>
        {#if planetsOnly}<p class="note">{t('charts.export.planetsOnly')}</p>{/if}
        <ul>
          <li>{t('charts.export.leaves.birth', { header })}</li>
          <li>{t('charts.export.leaves.text', { mode: textMode })}</li>
          {#if header === 'full'}<li>{t('charts.export.leaves.written')}</li>{/if}
          {#if kind === 'ziwei'}<li>{t('charts.export.leaves.ziwei')}</li>{/if}
          {#if kind === 'vedic-north' || kind === 'vedic-south'}<li>{t('charts.export.leaves.vedic')}</li>{/if}
          {#if kind === 'mesoamerican-birth'}<li>{t('charts.mm.pic.leaves')}</li>{/if}
          {#if kind === 'vedic-dasha'}<li>{t('charts.pic.leaves.dasha')}</li>{/if}
          {#if kind === 'vedic-nakshatra'}<li>{t('charts.pic.leaves.nakshatra')}</li>{/if}
          {#if kind === 'numerology-pinnacles'}<li>{t('charts.pic.leaves.pinnacles')}</li>{/if}
          {#if kind === 'hebrew-year'}<li>{t('charts.pic.leaves.hebrew')}</li>{/if}
          {#if kind === 'fengshui-mansions' || kind === 'fengshui-plate'}<li>{t('charts.fs.pic.leaves')}</li>{/if}
          {#if kind === 'vedic-ashtakavarga'}<li>{t('charts.pic.leaves.ashtakavarga')}</li>{/if}
          {#if kind === 'western-counts'}<li>{t('charts.pic.leaves.counts')}</li>{/if}
          {#if kind === 'kp-sublords'}<li>{t('charts.pic.leaves.kp')}</li>{/if}
          {#if kind === 'fengshui-facing'}<li>{t('charts.pic.leaves.facing')}</li>{/if}
          {#if kind === 'mesoamerican-cycles'}<li>{t('charts.pic.leaves.cycles')}</li>{/if}
          {#if kind === 'human-design-centres'}<li>{t('charts.hd.pic.leaves')}</li>{/if}
          {#if pack}
            <li>{t('charts.dp.leaves')}</li>
            <li data-credit-line>{t('charts.dp.leaves.credit')} <span class="credit">{pack.creditLine}</span></li>
            {#if pack.readsPlace}<li>{t('charts.dp.leaves.place')}</li>{/if}
          {/if}
          {#if angles}<li>{t('charts.export.leaves.angles')}</li>{/if}
          <li>{t('charts.export.leaves.anyone')}</li>
          <li>{t('charts.export.leaves.record')}</li>
          <li>{t('charts.export.leaves.clean', { header, format })}</li>
        </ul>
      </section>
      {/if}

      {#if failure}
        <div class="problem wide" role="alert">
          <p>{t(failure.key, failure.params)}{#if !failure.unsure} {t('charts.export.notSaved')}{/if}</p>
          {#if failure.fixes.length}
            <p class="fixes">{#each failure.fixes as f (f)}<a href={href(f)} onclick={() => (open = false)}>{fixLabel(f)}</a>{/each}</p>
          {/if}
          {@render glyphFixes(failure)}
        </div>
      {/if}
      <span class="visually-hidden" role="status">{said}</span>
    </div>
  {/if}
  {#snippet footer()}
    <p class="foot">{t('charts.export.footNote')}</p>
    <Button variant="ghost" onclick={() => (open = false)}>{t('common.cancel')}</Button>
    <Button
      variant="primary"
      icon="download"
      loading={downloading}
      disabled={status !== 'ready'}
      onclick={download}>{t(format === 'png' ? 'charts.export.downloadPng' : 'charts.export.download')}</Button>
  {/snippet}
</Dialog>

<style>
  .grid,
  .top {
    display: grid;
    gap: var(--sp-4);
    grid-template-columns: minmax(0, 1fr);
  }
  @media (min-width: 48rem) {
    .top {
      grid-template-columns: minmax(0, 18rem) minmax(0, 1fr);
      align-items: start;
    }
    /* The controls are long: the preview stays in view while they scroll, so a choice at the bottom shows its effect.
       Its own box (.top) holds it, so it never slides over "What this file shows". */
    .preview {
      position: sticky;
      top: 0;
    }
  }
  fieldset {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .controls {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    min-width: 0;
  }
  .legend {
    font-weight: 600;
    margin-bottom: var(--sp-2);
  }
  .options,
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .row {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .opt {
    display: grid;
    grid-template-columns: auto 1fr;
    column-gap: var(--sp-2);
    align-items: start;
    min-height: var(--tap);
    padding: var(--sp-2) var(--sp-3);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  .opt:has(input:checked) {
    border-color: var(--c-accent);
  }
  .opt:has(input:focus-visible),
  .chip:has(input:focus-visible) {
    outline: 2px solid var(--c-focus, var(--c-accent));
    outline-offset: 2px;
  }
  .opt.off,
  .chip.off {
    opacity: 0.7;
  }
  .opt .hint {
    grid-column: 2;
  }
  .chip {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-2);
    min-height: var(--tap);
    padding: 0 var(--sp-3);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  .chip:has(input:checked) {
    border-color: var(--c-accent);
  }
  .credit {
    overflow-wrap: anywhere;
  }
  .foot {
    flex: 1 1 100%;
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .hint {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .why,
  .note,
  .problem,
  .state {
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    font-size: var(--fs-sm);
  }
  .note {
    background: var(--c-warning-soft);
  }
  .problem {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--sp-2);
    border: 1px solid var(--c-line);
  }
  .fixes {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-4);
  }
  .fixes a {
    display: inline-flex;
    align-items: center;
    min-height: var(--tap);
  }
  .preview {
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .stage {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    min-height: 8rem;
    min-width: 0;
    overflow: auto;
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
    padding: var(--sp-2);
  }
  .stage img {
    display: block;
    width: 100%;
    height: auto;
    max-height: 70dvh;
    object-fit: contain;
  }
  @media (min-width: 48rem) {
    /* What is left of a dialog on a desktop screen once its header and footer are taken off. */
    .stage img {
      max-height: calc(100dvh - 22rem);
    }
  }
  .stage img.dim {
    opacity: 0.45;
  }
  .stage .state,
  .stage .problem {
    background: transparent;
    padding: var(--sp-2);
  }
  .leaves ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding-left: var(--sp-5);
    font-size: var(--fs-sm);
  }
  h3 {
    font-size: var(--fs-md);
    margin-bottom: var(--sp-2);
  }
  @media (forced-colors: active) {
    .opt,
    .chip,
    .stage,
    .problem {
      border-color: CanvasText;
    }
    .opt:has(input:checked),
    .chip:has(input:checked) {
      border-width: 3px;
    }
  }
</style>
