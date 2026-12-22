<script lang="ts">
  // A reading as recorded: the spread on the table, each card with its meaning and where that meaning
  // came from, the notes and photos, interpretations (labelled by who wrote them), predictions and
  // check-ins, and the revision history.
  import {
    type AttachmentView,
    type DeckDetail,
    type PlacementView,
    type RegroupHalf,
    type Revision,
    shortId,
  } from '@seshatlas/core';
  import { call } from '#lib/api/client.svelte.js';
  import { resource } from '#lib/api/resource.svelte.js';
  import { cardHref, packId } from '#lib/browse/links.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import Chip from '#lib/components/Chip.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import EmptyState from '#lib/components/EmptyState.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import IconButton from '#lib/components/IconButton.svelte';
  import Skeleton from '#lib/components/Skeleton.svelte';
  import Titled from '#lib/components/Titled.svelte';
  import SkyPanel from '#lib/context/SkyPanel.svelte';
  import type { Snapshot } from '#lib/context/sky.js';
  import { errorCode, errorMessage } from '#lib/errors.js';
  import Hint from '#lib/help/Hint.svelte';
  import { DECK_TERMS, wordTerm } from '#lib/help/tradition.js';
  import { formatWhen, type MessageKey, t } from '#lib/i18n/index.svelte.js';
  import ExportActions from '#lib/llm/ExportActions.svelte';
  import InterpretationList from '#lib/llm/InterpretationList.svelte';
  import Markdown from '#lib/llm/Markdown.svelte';
  import PendingNote from '#lib/llm/PendingNote.svelte';
  import PredictionList from '#lib/llm/PredictionList.svelte';
  import { entityNames } from '#lib/mentions/names.svelte.js';
  import { loadMethodData } from '#lib/methods/api.js';
  import CastPanel from '#lib/methods/CastPanel.svelte';
  import MethodFactsPanel from '#lib/methods/MethodFactsPanel.svelte';
  import { network } from '#lib/online.svelte.js';
  import CardFace from '#lib/reading/CardFace.svelte';
  import { describeLocation } from '#lib/reading/location.js';
  import MeaningPanel from '#lib/reading/MeaningPanel.svelte';
  import { houseNamer, positionWhere } from '#lib/reading/position-label.js';
  import SessionCard from '#lib/reading/SessionCard.svelte';
  import SpreadLayout, { type LaidCard } from '#lib/reading/SpreadLayout.svelte';
  import { loadRulePacks } from '#lib/rules/load.js';
  import { ruleInput, ruleMatches } from '#lib/rules/match.js';
  import RuleBadges from '#lib/rules/RuleBadges.svelte';
  import { toasts, toastUndo } from '#lib/toast.svelte.js';
  import { resolve } from '$app/paths';
  import { page } from '$app/state';

  const CARD_METHODS = new Set(['lenormand', 'playing-cards', 'runes', 'oracle']);
  const WARN_KEYS: Record<string, MessageKey> = {
    CARD_DUPLICATE: 'detail.warn.cardDuplicate',
    SPREAD_UNAVAILABLE: 'detail.warn.spreadUnavailable',
    SPREAD_SYSTEM_MISMATCH: 'detail.warn.spreadSystem',
    DECK_SYSTEM_MISMATCH: 'detail.warn.deckSystem',
    HEXAGRAM_TABLE_MISSING: 'detail.warn.hexagramTable',
  };

  const id = $derived(page.params.id ?? '');
  const detail = resource((signal) => call('GET /api/readings/:id', { params: { id }, signal }));

  const reading = $derived(detail.data?.reading);
  // Rule packs run in the browser (SPEC 10.5): the matches and the chosen half live here only, for this reading.
  const rulePacks = resource(loadRulePacks);
  let chosenHalf = $state.raw<{ id: string; half: RegroupHalf } | null>(null);
  const half = $derived(chosenHalf && chosenHalf.id === reading?.id ? chosenHalf.half : undefined);
  const matches = $derived(
    detail.data && rulePacks.data ? ruleMatches(rulePacks.data, ruleInput(detail.data, half)) : [],
  );
  const title = $derived(
    reading?.question.trim() ||
      (reading?.kind === 'daily_draw' ? t('reading.dailyTitle') : t('reading.noQuestion')),
  );
  const isCast = $derived(reading?.method === 'iching');
  // The I Ching tables (names, classical text) and, for the card methods, the deck (house names, suit and rune names in the facts).
  let loadedData = $state.raw<{ ref: string; data: Record<string, unknown> } | null>(null);
  // The pack this view is shown with (ADR-0045); old payloads name none, which is the built-in.
  const packRef = $derived(detail.data?.method_pack?.shown ?? 'iching');
  // Another pack's tables are never shown for this reading while its own load.
  const methodData = $derived(loadedData?.ref === packRef ? loadedData.data : null);
  let houseDeck = $state.raw<DeckDetail | null>(null);
  $effect(() => {
    if (!isCast) return;
    let live = true;
    const ref = packRef;
    loadMethodData(ref).then(
      (v) => {
        if (live) loadedData = { ref, data: v.data };
      },
      () => {}, // the figure and the line values still show without the table
    );
    return () => {
      live = false;
    };
  });
  $effect(() => {
    const ref = detail.data?.deck?.ref;
    if (!reading || !CARD_METHODS.has(reading.method) || !ref) return;
    let live = true;
    call('GET /api/decks/:ref', { params: { ref } }).then(
      (v) => {
        if (live) houseDeck = v;
      },
      () => {}, // houses are then named by number only, the facts show keys
    );
    return () => {
      live = false;
    };
  });
  const houseName = $derived(houseNamer(houseDeck));
  // Say which pack the names come from: always when it stands in for the recorded one, else only when it is not the built-in.
  const packNote = $derived.by(() => {
    const mp = detail.data?.method_pack;
    if (!mp?.shown || !isCast) return '';
    if (mp.substituted)
      return t('iching.pack.substituted', {
        recorded: mp.recorded ?? '',
        shown: mp.shown_name ?? mp.shown,
      });
    return /^iching@/.test(mp.shown)
      ? ''
      : t('iching.pack.source', { name: mp.shown_name ?? mp.shown });
  });
  // Adapter findings that do not block saving, once per kind, in the interface language (the server's English text for a code we do not know).
  const warnings = $derived.by(() => {
    const seen = new Map<string, string>();
    for (const w of detail.data?.warnings ?? []) {
      const key = WARN_KEYS[w.code];
      seen.set(w.code, key ? t(key) : w.message);
    }
    return [...seen.values()];
  });
  const positions = $derived(detail.data?.placements.filter((p) => p.role === 'position') ?? []);
  const extras = $derived(detail.data?.placements.filter((p) => p.role !== 'position') ?? []);
  // The first rune laid reversed carries the (i) for the word merkstave, once per screen (ADR-0084). A deck's label is its own word.
  const merkstave = DECK_TERMS.runes?.reversed;
  const merkstaveId = $derived(
    reading?.method === 'runes'
      ? [...positions, ...extras].find(
          (p) => p.orientation_key === 'reversed' && wordTerm(merkstave, p.orientation_label),
        )?.id
      : undefined,
  );
  const laid = $derived.by(() => {
    const out: Record<string, LaidCard> = {};
    for (const p of positions) {
      if (!p.position_key) continue;
      out[p.position_key] = {
        card: p.card,
        card_ref: p.card_ref,
        rotation_deg: p.rotation_deg,
        face_down: p.face_down,
        orientation_label: p.orientation_label,
      };
    }
    return out;
  });

  // People and things on this reading: names as the server has them now (renames show here; the
  // text written at the time is never rewritten).
  $effect(() => {
    if (!reading) return;
    void entityNames.load([
      ...reading.mentions,
      ...(reading.reader.type === 'entity' ? [reading.reader.id] : []),
    ]);
  });
  const nameOf = (eid: string) => {
    const e = entityNames.get(eid);
    return e === undefined ? '…' : e === null ? t('detail.entityGone') : e.name;
  };
  const mentioned = $derived(
    reading?.mentions.filter(
      (m) => reading.querent.type !== 'entity' || m !== reading.querent.id,
    ) ?? [],
  );

  // Recomputed snapshots replace the stored ones until the reading reloads.
  let recomputed = $state.raw<{ id: string; snapshots: Snapshot[] } | null>(null);
  const snapshots = $derived(
    recomputed && recomputed.id === reading?.id
      ? recomputed.snapshots
      : (reading?.context_snapshots ?? []),
  );
  async function recompute() {
    if (!reading) return;
    const rid = reading.id;
    const r = await call('POST /api/readings/:id/context/recompute', { params: { id: rid } });
    recomputed = { id: rid, snapshots: r.snapshots };
  }

  let openMeaning = $state<Record<string, boolean>>({});
  let revisions = $state.raw<Revision[] | null>(null);
  let revisionsError = $state<unknown>(null);
  let showHistory = $state(false);
  let photo = $state<AttachmentView | null>(null);
  let photoOpen = $state(false);
  let busy = $state(false);

  function where(p: PlacementView): string {
    if (p.role === 'position')
      return p.position ? positionWhere(p.position, houseName) : (p.position_key ?? '');
    if (p.role === 'clarifier' && p.clarifies) {
      const target = detail.data?.placements.find((x) => x.id === p.clarifies);
      const what = target?.card?.name ?? target?.position?.label ?? p.clarifies;
      return t('wizard.clarifierOf', { what });
    }
    return t(`wizard.role.${p.role}` as MessageKey);
  }

  async function loadRevisions() {
    showHistory = !showHistory;
    if (!showHistory || revisions) return;
    try {
      revisions = await call('GET /api/readings/:id/revisions', { params: { id } });
    } catch (e) {
      revisionsError = e;
    }
  }

  async function trash() {
    if (!reading || busy) return;
    busy = true;
    try {
      await call('DELETE /api/readings/:id', { params: { id: reading.id } });
      const rid = reading.id;
      toastUndo(
        t('detail.trashed'),
        async () => {
          await call('POST /api/readings/:id/restore', { params: { id: rid } });
          detail.retry();
        },
        t('detail.restored'),
      );
      detail.retry();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy = false;
    }
  }

  async function restore() {
    if (!reading) return;
    try {
      await call('POST /api/readings/:id/restore', { params: { id: reading.id } });
      toasts.show(t('detail.restored'), { tone: 'success' });
      detail.retry();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    }
  }

  async function removePhoto(a: AttachmentView) {
    try {
      await call('DELETE /api/attachments/:id', { params: { id: a.id } });
      detail.retry();
      toastUndo(t('detail.photoRemoved'), async () => {
        await call('POST /api/attachments/:id/restore', { params: { id: a.id } });
        detail.retry();
      });
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    }
  }
</script>

<svelte:head><title>{reading ? title : t('reading.title')} · Seshatlas</title></svelte:head>

<div class="page">
  {#if detail.error && !detail.data}
    <ErrorState error={detail.error} onretry={detail.retry} title={errorCode(detail.error) === 'NOT_FOUND' ? t('error.NOT_FOUND') : undefined} />
  {:else if !detail.data || !reading}
    <div class="stack" aria-busy="true">
      <Skeleton lines={2} width="60%" />
      <Skeleton height="14rem" radius="var(--r-lg)" />
      <Skeleton lines={5} />
    </div>
  {:else}
    {@const d = detail.data}
    <header class="head">
      <p class="eyebrow">
        <time datetime={reading.occurred_at}>{formatWhen(reading.occurred_at, reading.tz, { dateStyle: 'full', timeStyle: 'short' })}</time>
        <span aria-hidden="true">·</span> {reading.tz}
        {#if reading.location}<span aria-hidden="true">·</span> <span class="place" data-testid="reading-location">{t('detail.location', { place: describeLocation(reading.location) })}</span>{/if}
      </p>
      <h1 class="serif">{title}</h1>
      <div class="badges">
        {#if reading.kind === 'daily_draw'}<Badge icon="sun">{t('reading.kind.daily_draw')}</Badge>{/if}
        {#if reading.kind === 'session'}<Badge icon="users">{t('professionalSession.badge')}</Badge>{/if}
        {#if reading.status === 'incomplete'}<Badge tone="warning">{t('reading.incomplete')}</Badge>{/if}
        {#if reading.querent.type === 'anonymous'}<Badge>{t('detail.forSomeone', { label: reading.querent.label })}</Badge>{/if}
        {#if reading.querent.type === 'entity'}<Chip tone="accent" icon="users" label={t('detail.forEntity', { name: d.querent_name ?? t('detail.entityGone') })} href={resolve('/entities/[id]', { id: reading.querent.id })} />{/if}
        {#if reading.reader.type === 'entity'}<Chip icon="users" label={t('detail.readBy', { name: nameOf(reading.reader.id) })} href={resolve('/entities/[id]', { id: reading.reader.id })} />{/if}
        {#if reading.reader.type === 'anonymous'}<Badge icon="users">{t('detail.readBy', { name: reading.reader.label })}</Badge>{/if}
        {#if reading.method !== 'tarot'}<Badge>{t('wizard.method.name', { method: reading.method })}</Badge>{/if}
        {#if d.deck}<Badge icon="library">{d.deck.name}</Badge>{/if}
        {#if d.spread}<Badge>{d.spread.name}</Badge>{/if}
        {#if reading.revision > 1}<Badge icon="history">{t('detail.revision', { n: reading.revision })}</Badge>{/if}
        {#each reading.tags as tag (tag)}<Badge icon="tag">{tag}</Badge>{/each}
      </div>
      <RuleBadges {matches} />
      {#if mentioned.length}
        <div class="mentions">
          <p class="meta" id="h-mentions">{t('detail.mentions')}</p>
          <ul class="cluster" aria-labelledby="h-mentions">
            {#each mentioned as m (m)}
              <li><Chip icon="at" label={nameOf(m)} href={resolve('/entities/[id]', { id: m })} /></li>
            {/each}
          </ul>
        </div>
      {/if}
      {#if !reading.deleted_at}
        <div class="actions">
          <Button size="sm" icon="edit" href={resolve('/readings/[id]/edit', { id: reading.id })}>{reading.kind === 'daily_draw' ? t('detail.editOrUpgrade') : t('common.edit')}</Button>
          <Button size="sm" icon="trash" variant="ghost" loading={busy} disabled={!network.online} onclick={trash}>{t('detail.moveToTrash')}</Button>
        </div>
      {/if}
    </header>

    {#if reading.deleted_at}
      <div class="trashed" role="status">
        <Icon name="trash" size={18} />
        <p>{t('detail.inTrash')}</p>
        <Button size="sm" icon="undo" onclick={restore}>{t('common.restore')}</Button>
        <Button size="sm" variant="ghost" href={resolve('/settings/trash')}>{t('detail.toTrash')}</Button>
      </div>
    {/if}

    {#if reading.kind === 'session' && reading.session}
      <SessionCard readingId={reading.id} session={reading.session} trashed={!!reading.deleted_at} />
    {/if}

    {#if d.spread && positions.length}
      <section class="table" aria-labelledby="h-layout">
        <h2 id="h-layout" class="visually-hidden">{t('detail.layout')}</h2>
        <SpreadLayout spread={d.spread} cards={laid} label={t('wizard.layoutLabel', { spread: d.spread.name })} {houseName} />
      </section>
    {/if}

    {#if isCast}
      <CastPanel
        cast={reading.cast}
        {methodData}
        bind:half={() => half, (v) => (chosenHalf = v && reading ? { id: reading.id, half: v } : null)}
      />
      {#if packNote}<p class="meta pack-note" role="note">{packNote}</p>{/if}
    {/if}

    {#if warnings.length}
      <section class="notes" aria-labelledby="h-warn">
        <h2 id="h-warn" class="meta">{t('detail.warnings')}</h2>
        <ul>
          {#each warnings as w (w)}<li>{w}</li>{/each}
        </ul>
      </section>
    {/if}

    {#if !isCast}
    <section aria-labelledby="h-cards">
      <h2 id="h-cards">{t('reading.cards')}</h2>
      {#if !d.placements.length}
        <EmptyState compact title={t('detail.noCards')} />
      {:else}
        <ol class="cards">
          {#each [...positions, ...extras] as p (p.id)}
            {@const cardKey = p.card_ref.slice(p.card_ref.indexOf('/') + 1)}
            <li class="card-row">
              <CardFace card={p.card} fallbackName={p.card_ref} rotation={p.rotation_deg} faceDown={p.face_down} width={64} />
              <div class="card-body">
                <p class="where meta">{where(p)}</p>
                <p class="name serif">
                  {#if p.card}<a href={cardHref(p.card.canonical ?? p.card_ref, { deck: p.deck_ref })}>{p.card.name}</a>{:else}{p.card_ref} <Badge tone="warning">{t('detail.keyMissing')}</Badge>{/if}
                </p>
                <p class="meta orient">
                  {#if p.orientation_label && p.orientation_key !== 'upright'}{p.orientation_label}{:else if p.orientation_label}{p.orientation_label}{/if}{#if merkstave && p.id === merkstaveId} <Hint term={merkstave.term} />{/if}
                  {#if p.card?.orientation_model.type === 'banded' || p.card?.orientation_model.type === 'continuous'} · {p.rotation_deg}°{/if}
                  {#if p.face_down} · {t('layout.faceDown')}{/if}
                  {#if p.deck_override} · {p.deck_override}{/if}
                </p>
                {#if p.note}<p class="note">{p.note}</p>{/if}
                {#if p.card}
                  <button type="button" class="disclose" aria-expanded={!!openMeaning[p.id]} aria-controls="m-{p.id}" onclick={() => (openMeaning[p.id] = !openMeaning[p.id])}>
                    <Icon name={openMeaning[p.id] ? 'chevron-up' : 'chevron-down'} size={16} />
                    {t('detail.meaning')}
                  </button>
                  <div id="m-{p.id}" hidden={!openMeaning[p.id]}>
                    {#if openMeaning[p.id]}
                      <MeaningPanel
                        deckRef={p.deck_ref}
                        {cardKey}
                        orientation={p.orientation_key}
                        spreadId={p.role === 'position' && d.spread ? packId(d.spread.ref) : null}
                        positionKey={p.position_key}
                      />
                    {/if}
                  </div>
                {/if}
              </div>
            </li>
          {/each}
        </ol>
      {/if}
    </section>
    {/if}

    {#if d.facts && !isCast}
      <MethodFactsPanel facts={d.facts} deck={houseDeck} />
    {/if}

    {#if reading.context_notes.trim()}
      <section aria-labelledby="h-notes">
        <h2 id="h-notes">{t('wizard.notes')}</h2>
        <div class="prose"><Markdown source={reading.context_notes} headingOffset={2} /></div>
      </section>
    {/if}

    {#if snapshots.length || !reading.deleted_at}
      <SkyPanel {snapshots} tz={reading.tz} help="app:calendar-context" onrecompute={reading.deleted_at ? undefined : recompute} />
    {/if}

    {#if d.attachments.length}
      <section aria-labelledby="h-photos">
        <h2 id="h-photos">{t('wizard.photos')}</h2>
        <ul class="photos">
          {#each d.attachments as a, i (a.id)}
            <li>
              <button type="button" class="thumb" onclick={() => { photo = a; photoOpen = true; }} aria-label={t('detail.openPhoto', { n: i + 1 })}>
                <img src={a.thumb_url} alt="" width="160" height="160" loading="lazy" />
              </button>
              {#if a.caption}<p class="meta">{a.caption}</p>{/if}
              {#if !reading.deleted_at}<IconButton size="sm" icon="trash" label={t('photos.remove', { n: i + 1 })} onclick={() => removePhoto(a)} />{/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    <section aria-labelledby="h-interp">
      <div class="section-head">
        <div class="with-note">
          <h2 id="h-interp">{t('detail.interpretations')}</h2>
          <Hint term="app:interpretation" />
          {#key reading.id}<PendingNote readingId={reading.id} />{/key}
        </div>
        {#if !reading.deleted_at && d.interpretations.length}<ExportActions readingId={reading.id} />{/if}
      </div>
      <InterpretationList detail={d} onreload={detail.retry} />
    </section>

    {#if d.predictions.length || d.followups.length}
      <section aria-labelledby="h-pred">
        <Titled term="app:prediction">
          <h2 id="h-pred">{t('detail.predictions')}</h2>
        </Titled>
        <PredictionList detail={d} onreload={detail.retry} />
      </section>
    {/if}

    <section aria-labelledby="h-history">
      <Titled term="app:revision">
      <h2 id="h-history" class="small-h">
        <button type="button" class="disclose" aria-expanded={showHistory} aria-controls="history" onclick={loadRevisions}>
          <Icon name="history" size={18} /> {t('detail.history', { count: d.revision_count })}
        </button>
      </h2>
      </Titled>
      <div id="history" hidden={!showHistory}>
        {#if revisionsError}
          <ErrorState error={revisionsError} compact />
        {:else if showHistory && !revisions}
          <Skeleton lines={2} />
        {:else if revisions}
          <ol class="revisions">
            {#each [...revisions].reverse() as rev (rev.id)}
              <li>
                <p><strong>{t('detail.revision', { n: rev.revision })}</strong> · <time datetime={rev.created_at}>{formatWhen(rev.created_at, reading.tz)}</time></p>
                <p class="meta">{rev.revision === 1 ? t('detail.firstRecorded') : (rev.reason ?? t('detail.noReason'))}</p>
                <p class="meta">{rev.snapshot.placements.length} · {rev.snapshot.question || '—'}</p>
              </li>
            {/each}
          </ol>
        {/if}
        <p class="meta id">{t('detail.shortId', { id: shortId(reading.id) })}</p>
      </div>
    </section>
  {/if}
</div>

<Dialog bind:open={photoOpen} title={photo?.caption || t('wizard.photos')} size="lg">
  {#if photo}<img class="full" src={photo.url} alt={photo.caption ?? ''} />{/if}
  {#snippet footer()}
    {#if photo}<Button size="sm" icon="download" href={photo.url} download>{t('common.download')}</Button>{/if}
  {/snippet}
</Dialog>

<style>
  .page {
    max-width: 78rem;
    margin: 0 auto;
    padding: var(--sp-5) var(--gutter) 0;
    display: flex;
    flex-direction: column;
    gap: var(--sp-6);
  }
  @media (min-width: 64rem) {
    .page {
      padding: var(--sp-6) var(--sp-6) 0;
    }
  }
  .head {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  .eyebrow {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  h1 {
    font-size: var(--fs-xl);
    line-height: var(--lh-snug);
    overflow-wrap: anywhere;
  }
  @media (min-width: 40rem) {
    h1 {
      font-size: var(--fs-2xl);
    }
  }
  h2 {
    font-size: var(--fs-lg);
    margin-bottom: var(--sp-3);
  }
  .mentions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  .mentions ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .badges,
  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2);
  }
  .trashed {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-3);
    padding: var(--sp-3) var(--sp-4);
    border-radius: var(--r-md);
    background: var(--c-warning-soft);
  }
  .trashed p {
    flex: 1;
  }
  .cards {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .card-row {
    display: grid;
    grid-template-columns: auto 1fr;
    gap: var(--sp-4);
    padding: var(--sp-4) 0;
    border-bottom: 1px solid var(--c-line);
  }
  .card-row:first-child {
    border-top: 1px solid var(--c-line);
  }
  .card-body {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
    min-width: 0;
  }
  .name {
    font-size: var(--fs-md);
  }
  .name a {
    color: var(--c-ink);
    text-decoration-color: var(--c-line-strong);
  }
  .note {
    font-size: var(--fs-sm);
    font-style: italic;
  }
  .disclose {
    display: inline-flex;
    align-items: center;
    gap: var(--sp-1);
    align-self: flex-start;
    min-height: 36px;
    padding: 0 var(--sp-2) 0 0;
    border: 0;
    background: none;
    color: var(--c-accent);
    font: inherit;
    font-size: var(--fs-sm);
    cursor: pointer;
  }
  .small-h {
    font-size: var(--fs-md);
  }
  .small-h .disclose {
    font-size: var(--fs-md);
    color: var(--c-ink);
  }
  .prose {
    max-width: var(--measure);
  }
  .photos {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    gap: var(--sp-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .photos li {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  .thumb {
    padding: 0;
    border: 0;
    border-radius: var(--r-md);
    overflow: hidden;
    cursor: zoom-in;
    box-shadow: var(--shadow-1);
  }
  .thumb img {
    width: 100%;
    aspect-ratio: 1;
    object-fit: cover;
  }
  .full {
    width: 100%;
    height: auto;
    border-radius: var(--r-md);
  }
  .section-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--sp-2);
    margin-bottom: var(--sp-3);
  }
  .section-head h2 {
    margin: 0;
  }
  .with-note {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-3);
  }
  .revisions {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    margin: 0 0 var(--sp-3);
    padding: 0;
    list-style: none;
  }
  .id {
    font-family: var(--font-mono);
  }
</style>
