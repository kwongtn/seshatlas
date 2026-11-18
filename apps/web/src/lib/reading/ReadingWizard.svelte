<script lang="ts">
  // New reading / edit reading / daily card (SPEC §8.1–8.4). One page, collapsible skippable steps,
  // pre-filled from the last reading of the method (deck and spread only), draft kept on this device.
  // The person names every card and its orientation; nothing here chooses one for them.
  import {
    type CardView,
    CreateReading,
    coreChanged,
    type DeckDetail,
    type DeckSummary,
    deriveOrientation,
    isAppError,
    LIMITS,
    type MethodSummary,
    type PlacementRole,
    type ReadingDetail,
    type Settings,
    type SpreadDetail,
    type SpreadSummary,
    shortId,
    toOffsetTimestamp,
    zonedTimestamp,
  } from '@seshatlas/core';
  import { onDestroy, onMount, tick } from 'svelte';
  import { MediaQuery } from 'svelte/reactivity';
  import { goto } from '$app/navigation';
  import { resolve } from '$app/paths';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Chip from '../components/Chip.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Segmented from '../components/Segmented.svelte';
  import Select from '../components/Select.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import Step from '../components/Step.svelte';
  import TagInput from '../components/TagInput.svelte';
  import TextInput from '../components/TextInput.svelte';
  import TimeZoneField from '../components/TimeZoneField.svelte';
  import SkyLine from '../context/SkyLine.svelte';
  import type { Snapshot } from '../context/sky.js';
  import { errorMessage, fieldErrors } from '../errors.js';
  import Hint from '../help/Hint.svelte';
  import PackNote from '../help/PackNote.svelte';
  import { TAROT_ROLE_TERMS } from '../help/tradition.js';
  import { formatWhen, type MessageKey, t } from '../i18n/index.svelte.js';
  import { isPlainKey, isSaveShortcut, isTypingTarget, saveModifier } from '../keys.js';
  import EntityPicker from '../mentions/EntityPicker.svelte';
  import MentionChips from '../mentions/MentionChips.svelte';
  import MentionText from '../mentions/MentionText.svelte';
  import { entityNames } from '../mentions/names.svelte.js';
  import { activeMethodRef, loadMethodData, loadMethods } from '../methods/api.js';
  import IChingEntry from '../methods/IChingEntry.svelte';
  import { castComplete, emptyCast, linesLeft } from '../methods/iching.js';
  import { network } from '../online.svelte.js';
  import { settings } from '../settings.svelte.js';
  import { readJson, removeKey, writeJson } from '../storage.js';
  import { toasts, toastUndo } from '../toast.svelte.js';
  import CardChooser from './CardChooser.svelte';
  import CurrentCard from './CurrentCard.svelte';
  import {
    addExtra,
    byPosition,
    draftFromReading,
    duplicates,
    emptyDraft,
    idOf,
    latestRef,
    missingPositions,
    nextEmpty,
    type PlacementDraft,
    placeInPosition,
    type ReadingDraft,
    removePlacement,
    restoreDraft,
    sameQuerent,
    setSignificator,
    startingChoice,
    toCreateBody,
    toPatchBody,
    updatePlacement,
  } from './draft.js';
  import LocationField from './LocationField.svelte';
  import PhotoPicker, { type PendingPhoto } from './PhotoPicker.svelte';
  import { houseNamer, positionName, positionWhere } from './position-label.js';
  import { recentCards, rememberCards } from './recent.js';
  import SessionFields from './SessionFields.svelte';
  import SpreadLayout, { type LaidCard } from './SpreadLayout.svelte';
  import { sessionIssueText } from './session-errors.js';

  interface Props {
    mode: 'new' | 'edit';
    kind?: 'reading' | 'daily_draw';
    existing?: ReadingDetail | undefined;
  }
  let { mode, kind = 'reading', existing }: Props = $props();

  type ExtraRole = Exclude<PlacementRole, 'position'>;
  type Target = { kind: 'position'; key: string } | { kind: 'extra'; role: ExtraRole };

  const wide = new MediaQuery('min-width: 64rem');
  const draftKey = $derived(
    mode === 'edit' && existing ? `draft:edit:${existing.reading.id}` : `draft:new:${kind}`,
  );

  let decks = $state.raw<DeckSummary[]>([]);
  let spreads = $state.raw<SpreadSummary[]>([]);
  let methods = $state.raw<MethodSummary[]>([]);
  // The I Ching tables (hexagram names), loaded when the method is chosen; null leaves the form usable.
  let methodData = $state.raw<Record<string, unknown> | null>(null);
  // The `id@version` of the pack whose tables loaded: what the cast is recorded with (ADR-0045).
  let castPack = $state.raw<string | null>(null);
  let draft = $state<ReadingDraft | null>(null);
  let deck = $state.raw<DeckDetail | null>(null);
  let overrideDeck = $state.raw<DeckDetail | null>(null);
  let spread = $state.raw<SpreadDetail | null>(null);
  let loadError = $state<unknown>(null);
  let restored = $state(false);

  // Card entry
  let target = $state<Target | null>(null);
  let lastKey = $state<string | null>(null);
  let focusUid = $state<number | null>(null);
  let extraClarifies = $state<string>('');
  let extraDeck = $state<string>('');
  let chooserInput = $state<HTMLInputElement>();
  let focusChooserWhenReady = $state(false);
  $effect(() => {
    if (focusChooserWhenReady && chooserInput) {
      chooserInput.focus();
      focusChooserWhenReady = false;
    }
  });
  let dialControl = $state<HTMLElement>();
  let allPlacedBox = $state<HTMLElement>();

  // Steps
  let open = $state({
    deck: true,
    spread: true,
    question: true,
    cards: true,
    extras: false,
    significator: false,
    context: false,
  });
  let adjustingWhen = $state(false);

  // Querent and reader: you, a person or thing in the diary, or someone anonymous (SPEC §8.1 step 3).
  const RECENT_QUERENTS = 'recent:querents';
  let recentQuerents = $state<string[]>(readJson<string[]>(RECENT_QUERENTS) ?? []);
  let suggested = $state<string[]>([]);
  let pickingQuerent = $state(false);
  let pickingReader = $state(false);
  let anonLabel = '';
  let sky = $state.raw<Snapshot[]>([]);
  // Location fields report what is wrong with them here; epoch remounts them when the draft is replaced.
  let locationProblems = $state.raw(new Map<string, string>());
  let epoch = $state(0);

  // Saving
  let photos = $state<PendingPhoto[]>([]);
  let reason = $state('');
  let submitted = $state(false);
  let saving = $state(false);
  let failure = $state<unknown>(null);
  let serverErrors = $state.raw(new Map<string, string>());
  let savedId = $state<string | null>(null);

  const RECENT_METHOD = 'recent:method';
  const RECENT_TECHNIQUE = 'recent:cast-technique';
  const deckCache = new Map<string, Promise<DeckDetail>>();
  function loadDeck(ref: string): Promise<DeckDetail> {
    let p = deckCache.get(ref);
    if (!p) {
      p = call('GET /api/decks/:ref', { params: { ref } });
      p.catch(() => deckCache.delete(ref));
      deckCache.set(ref, p);
    }
    return p;
  }
  /** The last method the person recorded, when it can still be recorded; else tarot. */
  function startingMethod(): string {
    const last = readJson<string>(RECENT_METHOD);
    return kind !== 'daily_draw' && last && methodChoices.includes(last) ? last : 'tarot';
  }
  /** The deck and spread a new reading of `method` starts with: those of its previous reading (decision 5). */
  async function startFor(method: string, s: Settings) {
    if (method === 'iching') return { deck_ref: null, spread_ref: null };
    const previous = await lastReading(method);
    return startingChoice(previous, s, {
      decks: decks.filter((d) => d.system === method),
      spreads: spreads.filter((x) => x.systems.length === 0 || x.systems.includes(method)),
    });
  }
  async function freshDraft(s: Settings, method = startingMethod()): Promise<ReadingDraft> {
    // Daily cards are always one card: the single-card spread.
    const start =
      kind === 'daily_draw'
        ? {
            deck_ref:
              latestRef(decks, s.default_deck_id) ?? decks.find((d) => d.latest)?.ref ?? null,
            spread_ref: latestRef(spreads, 'single-card'),
          }
        : await startFor(method, s);
    if (kind === 'daily_draw')
      method = decks.find((d) => d.ref === start.deck_ref)?.system ?? method;
    return emptyDraft({
      kind,
      method,
      technique: method === 'iching' ? readJson<string>(RECENT_TECHNIQUE) : null,
      tz: s.tz,
      ...start,
      now: Date.now(),
    });
  }

  /** The newest reading of the method (the list is newest first); undefined when there is none. */
  async function lastReading(method: string) {
    try {
      const last = await call('GET /api/readings', {
        query: { method, kind: ['reading'], limit: 1 },
      });
      return last.items[0];
    } catch {
      return undefined; // the defaults are enough
    }
  }

  onMount(() => {
    (async () => {
      try {
        const [s, d, sp, ms] = await Promise.all([
          settings.load(),
          call('GET /api/decks'),
          call('GET /api/spreads'),
          loadMethods(),
        ]);
        decks = d.filter((x) => x.enabled);
        spreads = sp.filter((x) => x.enabled);
        methods = ms;
        const saved = readJson<ReadingDraft>(draftKey);
        const fresh =
          saved?.version === 1 &&
          (mode === 'new' || (existing && saved.updated > Date.parse(existing.reading.updated_at)));
        if (fresh && saved) {
          draft = restoreDraft(saved);
          restored = true;
        } else if (mode === 'edit' && existing) {
          draft = draftFromReading(existing.reading, Date.now());
        } else {
          draft = await freshDraft(s);
        }
        const prefilled =
          draft.method === 'iching' ||
          (!!draft.deck_ref && (kind === 'daily_draw' || !!draft.spread_ref));
        open = {
          deck: !prefilled,
          spread: !prefilled,
          question: true,
          cards: true,
          extras: draft.placements.some(
            (p) =>
              p.role !== 'position' &&
              !(draft?.method === 'lenormand' && p.role === 'significator'),
          ),
          significator: draft.placements.some((p) => p.role === 'significator'),
          context: mode === 'edit' || !!draft.context_notes || !!draft.location,
        };
        // On a phone the keyboard would cover half the screen before the person chose to type (E2E-011).
        focusChooserWhenReady =
          mode === 'new' &&
          prefilled &&
          draft.method !== 'iching' &&
          !window.matchMedia('(pointer: coarse)').matches;
      } catch (e) {
        loadError = e;
      }
    })();
    // People and things to offer as querents when there is no recent one yet (most recently updated).
    call('GET /api/entity-suggestions', { query: { limit: 4 } }).then(
      (found) => {
        for (const e of found) entityNames.remember(e);
        suggested = found.map((e) => e.id);
      },
      () => {},
    );
  });

  // Deck and spread details follow the draft's choices.
  $effect(() => {
    const ref = draft?.deck_ref;
    if (!ref) {
      deck = null;
      return;
    }
    let live = true;
    loadDeck(ref).then(
      (d) => {
        if (live) deck = d;
      },
      (e) => {
        if (live) loadError = e;
      },
    );
    return () => {
      live = false;
    };
  });
  $effect(() => {
    const ref = draft?.spread_ref;
    const cards = draft?.line_cards ?? undefined;
    if (!ref) {
      spread = null;
      return;
    }
    let live = true;
    call('GET /api/spreads/:ref', { params: { ref }, query: cards ? { cards } : {} }).then(
      (s) => {
        if (live) spread = s;
      },
      (e) => {
        if (live) loadError = e;
      },
    );
    return () => {
      live = false;
    };
  });
  $effect(() => {
    const ref = extraDeck;
    if (!ref || ref === draft?.deck_ref) {
      overrideDeck = null;
      return;
    }
    let live = true;
    loadDeck(ref).then((d) => {
      if (live) overrideDeck = d;
    });
    return () => {
      live = false;
    };
  });

  // Autosave (a per-device convenience; storage may be unavailable, which is fine).
  function keepDraft() {
    if (!draft || savedId) return;
    const snapshot = $state.snapshot(draft);
    const meaningful =
      snapshot.placements.length ||
      snapshot.question.trim() ||
      snapshot.context_notes.trim() ||
      snapshot.kind === 'session' ||
      snapshot.cast?.lines.some((v) => v !== null);
    if (meaningful || mode === 'edit') writeJson(draftKey, { ...snapshot, updated: Date.now() });
  }
  $effect(() => {
    if (!draft || savedId) return;
    $state.snapshot(draft); // track every field
    const handle = setTimeout(keepDraft, 300);
    return () => clearTimeout(handle);
  });
  // Unmounted with a change still pending (the session expired, the person left): keep it too.
  // An explicit logout removes drafts after the screens unmount (logOut in api/client).
  onDestroy(keepDraft);

  // Live 农历 and moon for the reading's time, computed by the server (nothing is stored).
  const skyKey = $derived(draft ? `${draft.when ?? ''}|${draft.tz}` : '');
  $effect(() => {
    if (!skyKey || !draft) return;
    let datetime: string;
    try {
      datetime = draft.when
        ? zonedTimestamp(draft.when, draft.tz)
        : toOffsetTimestamp(Date.now(), draft.tz);
    } catch {
      sky = [];
      return;
    }
    const tz = draft.tz;
    const ctrl = new AbortController();
    const handle = setTimeout(() => {
      call('GET /api/context', { query: { datetime, tz }, signal: ctrl.signal }).then(
        (r) => (sky = r.snapshots),
        () => {},
      );
    }, 300);
    return () => {
      clearTimeout(handle);
      ctrl.abort();
    };
  });

  const querentIds = $derived.by(() => {
    const own = draft?.querent.type === 'entity' ? [draft.querent.id] : [];
    return [...new Set([...own, ...recentQuerents, ...suggested])].slice(0, 5);
  });
  $effect(() => {
    void entityNames.load([
      ...querentIds,
      ...(draft?.reader.type === 'entity' ? [draft.reader.id] : []),
    ]);
  });
  const querentKey = $derived(
    !draft || draft.querent.type === 'self'
      ? 'self'
      : draft.querent.type === 'anonymous'
        ? 'anonymous'
        : `entity:${draft.querent.id}`,
  );
  const querentOptions = $derived([
    { value: 'self', label: t('common.self') },
    ...querentIds.flatMap((id) => {
      const e = entityNames.get(id);
      return e ? [{ value: `entity:${id}`, label: e.name }] : [];
    }),
    { value: 'anonymous', label: t('wizard.someoneElse') },
  ]);
  function chooseQuerent(key: string) {
    if (!draft) return;
    if (draft.querent.type === 'anonymous') anonLabel = draft.querent.label;
    draft.querent =
      key === 'self'
        ? { type: 'self' }
        : key === 'anonymous'
          ? { type: 'anonymous', label: anonLabel }
          : { type: 'entity', id: key.slice('entity:'.length) };
  }
  const readerName = $derived(
    draft?.reader.type === 'entity' ? (entityNames.get(draft.reader.id)?.name ?? '…') : null,
  );

  // Sessions (M9): the choice shows only while Professional is on (a one-person diary sees no change); an entry that already is a
  // session keeps its fields whatever the switch says. A daily card has no session.
  const isSession = $derived(draft?.kind === 'session');
  const sessionChoice = $derived(
    settings.current?.professional?.enabled === true &&
      kind !== 'daily_draw' &&
      existing?.reading.kind !== 'daily_draw',
  );
  const sessionClientId = $derived(draft?.querent.type === 'entity' ? draft.querent.id : null);
  const sessionAnonymous = $derived(
    draft?.querent.type === 'anonymous' ? draft.querent.label : null,
  );

  const positions = $derived(spread?.positions ?? []);
  const filled = $derived(draft ? byPosition(draft) : new Map<string, PlacementDraft>());
  const nextKey = $derived(draft ? nextEmpty(positions, draft, lastKey) : null);
  const active = $derived<Target | null>(
    target ??
      (nextKey
        ? { kind: 'position', key: nextKey }
        : positions.length
          ? null
          : { kind: 'extra', role: 'extra' }),
  );
  const dupes = $derived(draft ? duplicates(draft) : new Set<string>());
  const missing = $derived(draft ? missingPositions(positions, draft) : []);
  const cardsByRef = $derived(
    new Map([...(deck?.cards ?? []), ...(overrideDeck?.cards ?? [])].map((c) => [c.card_ref, c])),
  );
  const chooserDeck = $derived(active?.kind === 'extra' && overrideDeck ? overrideDeck : deck);
  const focused = $derived(draft?.placements.find((p) => p.uid === focusUid) ?? null);
  const positionCount = $derived(
    draft ? draft.placements.filter((p) => p.role === 'position').length : 0,
  );
  // A Lenormand significator has its own step; every other extra card is listed with the extras.
  const extras = $derived(
    draft?.placements.filter(
      (p) => p.role !== 'position' && !(draft?.method === 'lenormand' && p.role === 'significator'),
    ) ?? [],
  );
  const spreadSummary = $derived(spreads.find((s) => s.ref === draft?.spread_ref) ?? null);
  const recent = $derived(deck ? recentCards(deck.id) : []);
  const houseName = $derived(houseNamer(deck));

  // Methods the person can record: one per kind of installed deck, and the I Ching when its pack is there.
  const METHOD_ORDER = ['tarot', 'lenormand', 'playing-cards', 'runes', 'oracle'];
  const methodChoices = $derived.by(() => {
    const systems = new Set(decks.map((d) => d.system));
    const ids = [
      ...METHOD_ORDER.filter((m) => systems.has(m)),
      ...[...systems].filter((m) => !METHOD_ORDER.includes(m)).sort(),
      ...(methods.some((m) => m.adapter === 'iching') ? ['iching'] : []),
    ];
    // A reading already of another method (an edit, a restored draft) keeps its method listed.
    if (draft && !ids.includes(draft.method)) ids.push(draft.method);
    return ids;
  });
  const isCast = $derived(draft?.method === 'iching');
  // A daily card may use any deck (its method follows the deck); a reading's decks follow its method.
  const deckChoices = $derived(
    decks.filter(
      (d) =>
        (d.latest || d.ref === draft?.deck_ref) &&
        (kind === 'daily_draw' || d.system === draft?.method),
    ),
  );
  // The method is chosen when a reading starts; a recorded reading keeps its method.
  const canChooseMethod = $derived(
    mode === 'new' && kind !== 'daily_draw' && methodChoices.length > 1,
  );
  // Extra cards are not allowed on every spread; a Lenormand significator has its own step.
  const extraRoles = $derived.by((): ExtraRole[] => {
    if (!draft || isCast || spread?.allow_extra_cards === false) return [];
    const all: ExtraRole[] = ['jumper', 'clarifier', 'significator', 'extra'];
    return draft.method === 'lenormand' ? all.filter((r) => r !== 'significator') : all;
  });
  const showSignificator = $derived(draft?.method === 'lenormand');
  const significator = $derived(draft?.placements.find((p) => p.role === 'significator') ?? null);
  const castLeft = $derived(isCast && draft?.cast ? linesLeft(draft.cast) : 0);
  const castBlocked = $derived(isCast && !(draft?.cast && castComplete(draft.cast)));
  // Step numbers follow what is shown: an I Ching reading has no deck-spread-cards steps.
  const stepNo = $derived.by(() => {
    const order = isCast
      ? ['deck', 'question', 'cast', 'context']
      : [
          'deck',
          'spread',
          'question',
          'cards',
          ...(showSignificator ? ['significator'] : []),
          ...(extraRoles.length ? ['extras'] : []),
          'context',
        ];
    type StepKey =
      | 'deck'
      | 'spread'
      | 'question'
      | 'cards'
      | 'cast'
      | 'significator'
      | 'extras'
      | 'context';
    return Object.fromEntries(order.map((k, i) => [k, i + 1])) as Record<StepKey, number>;
  });
  const castStatus = $derived.by(() => {
    if (!isCast) return '';
    if (!castBlocked) return t('wizard.castReady');
    if (draft?.cast?.technique) return t('wizard.castNeedsLines', { count: castLeft });
    return castLeft
      ? t('wizard.castNeedsBoth', { count: castLeft })
      : t('wizard.castNeedsTechnique');
  });
  const twoPane = $derived(wide.current && !isCast);

  // The I Ching tables (hexagram and trigram names) come with the method pack.
  $effect(() => {
    if (!isCast || methodData) return;
    let live = true;
    // A new reading uses the active pack; an edit keeps the pack the reading is shown with (ADR-0045).
    const ref = existing?.method_pack?.shown ?? activeMethodRef(methods, 'iching');
    loadMethodData(ref).then(
      (v) => {
        if (!live) return;
        methodData = v.data;
        castPack = v.ref;
      },
      () => {}, // the form works without names; saving does not need them
    );
    return () => {
      live = false;
    };
  });

  function labelOf(key: string | null): string {
    const pos = positions.find((p) => p.key === key);
    return pos ? positionWhere(pos, houseName) : (key ?? '');
  }
  function whereOf(p: PlacementDraft): string {
    if (p.role === 'position') return labelOf(p.position_key);
    if (p.role === 'clarifier' && p.clarifies) {
      const of = draft?.placements.find((x) => x.id === p.clarifies);
      return t('wizard.clarifierOf', {
        what: of ? (cardsByRef.get(of.card_ref)?.name ?? of.card_ref) : labelOf(p.clarifies),
      });
    }
    return t(`wizard.role.${p.role}` as MessageKey);
  }
  function orientationLabel(p: PlacementDraft): string | null {
    const card = cardsByRef.get(p.card_ref);
    const model = card?.orientation_model ?? deck?.orientation_model;
    if (!model || model.type === 'none') return null;
    try {
      const key = deriveOrientation(model, p.rotation_deg).key;
      return deck?.orientation_labels[key] ?? key;
    } catch {
      return null;
    }
  }

  const laid = $derived.by(() => {
    const out: Record<string, LaidCard> = {};
    for (const [key, p] of filled) {
      out[key] = {
        card: cardsByRef.get(p.card_ref) ?? null,
        card_ref: p.card_ref,
        rotation_deg: p.rotation_deg,
        face_down: p.face_down,
        orientation_label: orientationLabel(p),
      };
    }
    return out;
  });

  const chooserLabel = $derived.by(() => {
    if (!active) return t('wizard.allPlaced');
    if (active.kind === 'position') {
      const pos = positions.find((p) => p.key === active.key);
      if (!pos) return '';
      return filled.has(active.key)
        ? t('wizard.replaceFor', { position: labelOf(active.key) })
        : t('wizard.cardFor', {
            label: positionName(pos, houseName),
            order: pos.order,
            total: positions.length,
          });
    }
    return t(`wizard.addRole.${active.role}` as MessageKey);
  });

  async function onchoose(card: CardView, { reversed }: { reversed: boolean }) {
    // `active` is derived from the draft: read it once, before the draft changes under it.
    const into = active;
    if (!draft || !into) return;
    const rotation = reversed ? 180 : 0;
    if (into.kind === 'position') {
      draft = placeInPosition(draft, into.key, card.card_ref, rotation);
      lastKey = into.key;
      focusUid =
        draft.placements.find((p) => p.role === 'position' && p.position_key === into.key)?.uid ??
        null;
    } else {
      const override = overrideDeck && extraDeck === overrideDeck.ref ? overrideDeck.ref : null;
      draft =
        into.role === 'significator' && draft.method === 'lenormand'
          ? setSignificator(draft, card.card_ref)
          : addExtra(draft, {
              role: into.role,
              card_ref: card.card_ref,
              rotation_deg: rotation,
              clarifies: into.role === 'clarifier' ? extraClarifies || null : null,
              deck_override: override,
            });
      focusUid = draft.placements.at(-1)?.uid ?? null;
    }
    target = null;
    failure = null;
    await tick();
    const model = card.orientation_model;
    // Round decks: go to the dial for this card; Enter there returns to the chooser.
    if (model.type === 'banded' || model.type === 'continuous') dialControl?.focus();
    // The last position filled: the chooser is gone, so focus moves to what can come next (extras).
    else (chooserInput ?? allPlacedBox?.querySelector('button') ?? allPlacedBox)?.focus();
    // Keep the next field in view above the sticky save bar (the panel above it may have grown).
    (document.activeElement as HTMLElement | null)?.scrollIntoView?.({ block: 'nearest' });
  }

  function selectPosition(key: string) {
    target = { kind: 'position', key };
    focusUid = filled.get(key)?.uid ?? null;
    void tick().then(() => chooserInput?.focus());
  }

  function startExtra(role: ExtraRole) {
    target = { kind: 'extra', role };
    if (role === 'clarifier' && !extraClarifies)
      extraClarifies = lastKey ?? positions[0]?.key ?? '';
    open.cards = true;
    void tick().then(() => {
      chooserInput?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      chooserInput?.focus();
    });
  }

  function change(uid: number, patch: Partial<PlacementDraft>) {
    if (draft) draft = updatePlacement(draft, uid, patch);
  }

  function remove(uid: number) {
    if (!draft) return;
    const p = draft.placements.find((x) => x.uid === uid);
    draft = removePlacement(draft, uid);
    if (focusUid === uid) focusUid = null;
    if (p?.role === 'position') target = { kind: 'position', key: p.position_key as string };
    void tick().then(() => chooserInput?.focus());
  }

  function changeDeck(ref: string) {
    if (!draft || ref === draft.deck_ref) return;
    // A daily card's method follows the deck it is drawn from (the server checks they agree).
    if (kind === 'daily_draw') {
      const system = decks.find((d) => d.ref === ref)?.system;
      if (system && system !== draft.method) draft = { ...draft, method: system };
    }
    const sameDeck = idOf(ref) === idOf(draft.deck_ref);
    if (!sameDeck && draft.placements.some((p) => !p.deck_override)) {
      // card_refs belong to a deck: cards from the old deck cannot stay.
      draft = {
        ...draft,
        deck_ref: ref,
        placements: draft.placements.filter((p) => p.deck_override),
      };
      focusUid = null;
      toasts.show(t('wizard.deckChangedCleared'));
    } else {
      draft = { ...draft, deck_ref: ref };
    }
  }

  /** Another method starts afresh with its own previous deck and spread; the entered cards are set aside with an undo. */
  async function changeMethod(next: string) {
    if (!draft || next === draft.method) return;
    const before = $state.snapshot(draft) as ReadingDraft;
    const entered = before.placements.length > 0 || !!before.cast?.lines.some((v) => v !== null);
    const start = await startFor(next, settings.current ?? (await settings.load()));
    draft = {
      ...before,
      method: next,
      ...start,
      line_cards: null,
      placements: [],
      cast: next === 'iching' ? emptyCast(readJson<string>(RECENT_TECHNIQUE)) : null,
    };
    target = null;
    lastKey = null;
    focusUid = null;
    open.cards = true;
    if (entered)
      toastUndo(t('wizard.methodChangedCleared'), async () => {
        draft = before;
      });
  }

  function changeSpread(ref: string) {
    if (!draft) return;
    const next = ref || null;
    draft = { ...draft, spread_ref: next, line_cards: null };
    target = null;
    lastKey = null;
  }

  // Positions that the new spread lacks become extra cards, so nothing the person entered is lost.
  $effect(() => {
    if (!draft || !spread || spread.ref !== draft.spread_ref) return;
    const keys = new Set(spread.positions.map((p) => p.key));
    const orphans = draft.placements.filter(
      (p) => p.role === 'position' && p.position_key && !keys.has(p.position_key),
    );
    if (!orphans.length) return;
    const ids = new Set(orphans.map((o) => o.uid));
    draft = {
      ...draft,
      placements: draft.placements.map((p) =>
        ids.has(p.uid) ? { ...p, role: 'extra', position_key: null } : p,
      ),
    };
    toasts.show(t('wizard.spreadChangedExtras', { count: orphans.length }));
  });

  // Capture phase: Ctrl/Cmd+Enter saves from any field, before the card chooser reads the Enter.
  function onkeydowncapture(e: KeyboardEvent) {
    if (!isSaveShortcut(e) || !draft || document.querySelector('dialog[open]')) return;
    e.preventDefault();
    e.stopPropagation();
    void save();
  }

  function onkeydown(e: KeyboardEvent) {
    if (e.defaultPrevented || !isPlainKey(e) || isTypingTarget(e.target) || !focused) return;
    if (document.querySelector('dialog[open]')) return;
    const model = cardsByRef.get(focused.card_ref)?.orientation_model ?? deck?.orientation_model;
    if (!model || model.type === 'none') return;
    const turn = (by: number) =>
      change(focused.uid, { rotation_deg: (focused.rotation_deg + by + 360) % 360 });
    if (e.key === 'r' || e.key === 'R') {
      e.preventDefault();
      if (model.type === 'binary')
        change(focused.uid, { rotation_deg: focused.rotation_deg === 180 ? 0 : 180 });
      else turn(180);
    } else if (
      (e.key === 'ArrowLeft' || e.key === 'ArrowRight') &&
      model.type !== 'binary' &&
      // Radios (the querent choice) move their selection with the arrows.
      !(e.target instanceof HTMLInputElement && e.target.type === 'radio')
    ) {
      e.preventDefault();
      turn((e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 1 : 5));
    }
  }

  // Validation: the write schema runs here too, so most errors appear at the field before saving.
  // An edit of a reading whose recorded pack is gone keeps that record: the stand-in is not written over it.
  const body = $derived(
    draft
      ? toCreateBody(draft, {
          now: Date.now(),
          positions,
          method_pack: existing?.method_pack?.substituted ? null : castPack,
        })
      : null,
  );
  const localErrors = $derived.by(() => {
    const out = new Map<string, string>(locationProblems);
    if (!body) return out;
    // A session is for a client, which is an entity (the server says whether it is a client). An edit that keeps the stored
    // querent is left alone: a purged client leaves an anonymous one (ADR-0024), and the server does not ask again.
    if (
      draft?.kind === 'session' &&
      draft.querent.type !== 'entity' &&
      !(
        mode === 'edit' &&
        existing?.reading.kind === 'session' &&
        sameQuerent(draft.querent, existing.reading.querent)
      )
    )
      out.set('querent', t('professionalSession.client.required'));
    const parsed = CreateReading.safeParse(body);
    if (parsed.success) return out;
    for (const issue of parsed.error.issues) {
      const key = issue.path.join('/');
      const code = (issue as { params?: { code?: string } }).params?.code;
      if (out.has(key)) continue;
      out.set(
        key,
        code === 'QUESTION_REQUIRED'
          ? t('wizard.questionRequired')
          : (sessionIssueText(key) ?? issue.message),
      );
    }
    return out;
  });
  const errors = $derived(submitted ? new Map([...localErrors, ...serverErrors]) : serverErrors);
  const placementError = (p: PlacementDraft) => {
    const i = draft?.placements.indexOf(p) ?? -1;
    for (const [k, v] of errors)
      if (k.startsWith(`placements/${i}/`) || k === `placements/${i}`) return v;
    return undefined;
  };
  const needsReason = $derived.by(() => {
    if (mode !== 'edit' || !existing || !body) return false;
    const parsed = CreateReading.safeParse(body);
    return (
      parsed.success &&
      coreChanged(existing.reading, { ...existing.reading, ...parsed.data } as never)
    );
  });

  // The server's findings (card methods, ADR-0037) in the person's language, by code; other errors keep its text.
  const ISSUE_TEXT = {
    POSITION_DUPLICATE: 'wizard.issue.positionTaken',
    POSITION_TAKEN: 'wizard.issue.positionTaken',
    POSITION_COUNT: 'wizard.issue.positionCount',
    EXTRA_NOT_ALLOWED: 'wizard.issue.extraNotAllowed',
    ROTATION_NOT_ALLOWED: 'wizard.issue.rotationNotAllowed',
    CARD_UNKNOWN: 'wizard.issue.cardUnknown',
    CAST_REQUIRED: 'wizard.issue.castRequired',
    CAST_TECHNIQUE: 'wizard.issue.castTechnique',
    CAST_LINES: 'wizard.issue.castLines',
    CAST_LINE_VALUE: 'wizard.issue.castLineValue',
  } as const satisfies Record<string, MessageKey>;
  function issueTexts(e: unknown): Map<string, string> {
    const out = fieldErrors(e);
    if (!isAppError(e)) return out;
    for (const d of e.errors) {
      const key = d.pointer?.replace(/^\/(body|query|params)\//, '');
      const text = ISSUE_TEXT[d.code as keyof typeof ISSUE_TEXT];
      if (key && text) out.set(key, t(text));
      const session = key && sessionIssueText(key);
      if (session) out.set(key, session);
    }
    // The querent of a session is not a client (a top-level code; its finding points at the querent).
    if (e.code === 'SESSION_CLIENT_REQUIRED')
      out.set('querent', t('professionalSession.client.notClient'));
    return out;
  }

  /** The fields of the question step (the person, or for a session the client and the session details), so a refusal can reopen it. */
  const inQuestionStep = (key: string) =>
    key === 'question' || key.startsWith('querent') || key.startsWith('session');

  async function save() {
    // An I Ching cast is saved once all six lines and the technique are set (nothing is assumed).
    if (!draft || !body || saving || castBlocked) return;
    submitted = true;
    failure = null;
    serverErrors = new Map();
    if (!savedId && localErrors.size) {
      if ([...localErrors.keys()].some(inQuestionStep)) open.question = true;
      if ([...localErrors.keys()].some((k) => k.startsWith('location'))) open.context = true;
      await tick();
      document.querySelector<HTMLElement>('[aria-invalid="true"], .placed-btn.invalid')?.focus();
      return;
    }
    saving = true;
    try {
      let id = savedId;
      if (!id) {
        const result =
          mode === 'edit' && existing
            ? await call('PATCH /api/readings/:id', {
                params: { id: existing.reading.id },
                body: toPatchBody(draft, {
                  now: Date.now(),
                  positions,
                  expected_revision: existing.reading.revision,
                  reason: needsReason ? reason : undefined,
                }),
              })
            : await call('POST /api/readings', { body });
        id = result.reading.id;
        savedId = id;
        removeKey(draftKey);
        writeJson(RECENT_METHOD, draft.method);
        if (draft.cast?.technique) writeJson(RECENT_TECHNIQUE, draft.cast.technique);
        if (draft.querent.type === 'entity') {
          const q = draft.querent.id;
          recentQuerents = [q, ...recentQuerents.filter((x) => x !== q)].slice(0, 6);
          writeJson(RECENT_QUERENTS, recentQuerents);
        }
        if (deck)
          rememberCards(
            deck.id,
            draft.placements.map((p) => p.card_ref),
          );
      }
      // Photos upload once the reading exists; a failure keeps the reading and offers a retry.
      while (photos.length) {
        const p = photos[0] as PendingPhoto;
        await call('POST /api/readings/:id/attachments', {
          params: { id },
          body: { file: p.file, ...(p.caption.trim() ? { caption: p.caption.trim() } : {}) },
        });
        URL.revokeObjectURL(p.url);
        photos = photos.slice(1);
      }
      toasts.show(mode === 'edit' ? t('wizard.updated') : t('wizard.saved'), { tone: 'success' });
      await goto(resolve('/readings/[id]', { id }));
    } catch (e) {
      failure = e;
      serverErrors = issueTexts(e);
      if ([...serverErrors.keys()].some(inQuestionStep)) open.question = true;
      await tick();
      document.querySelector<HTMLElement>('[aria-invalid="true"], .placed-btn.invalid')?.focus();
    } finally {
      saving = false;
    }
  }

  function startOver() {
    removeKey(draftKey);
    restored = false;
    for (const p of photos) URL.revokeObjectURL(p.url);
    photos = [];
    if (mode === 'edit' && existing) draft = draftFromReading(existing.reading, Date.now());
    else if (settings.current)
      void freshDraft(settings.current, draft?.method).then((d) => (draft = d));
    focusUid = null;
    target = null;
    lastKey = null;
    epoch += 1;
  }

  function nowWall(tz: string): string {
    return new Intl.DateTimeFormat('sv-SE', {
      timeZone: tz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .format(Date.now())
      .replace(' ', 'T');
  }

  const title = $derived(
    mode === 'edit'
      ? t('wizard.editTitle')
      : kind === 'daily_draw'
        ? t('wizard.dailyTitle')
        : t('wizard.newTitle'),
  );
  const whenText = $derived(
    draft?.when
      ? formatWhen(draft.when.length === 16 ? `${draft.when}:00Z` : draft.when, 'UTC', {
          dateStyle: 'medium',
          timeStyle: 'short',
        })
      : t('wizard.now'),
  );
</script>

<svelte:window {onkeydown} {onkeydowncapture} />

{#snippet entry()}
  {#if spread && draft}
    <SpreadLayout
      {spread}
      cards={laid}
      next={active?.kind === 'position' && !filled.has(active.key) ? active.key : null}
      selected={active?.kind === 'position' ? active.key : null}
      interactive
      onselect={selectPosition}
      label={t('wizard.layoutLabel', { spread: spread.name })}
      {houseName}
    />
  {/if}
  {#if focused && deck}
    <CurrentCard
      placement={focused}
      card={cardsByRef.get(focused.card_ref) ?? null}
      {deck}
      where={whereOf(focused)}
      duplicate={dupes.has(focused.card_ref)}
      onchange={(patch) => change(focused.uid, patch)}
      onremove={() => remove(focused.uid)}
      oncommit={() => chooserInput?.focus()}
      bind:control={dialControl}
    />
  {/if}
  {#if chooserDeck}
    {#if active?.kind === 'extra' && target}
      <div class="extra-opts cluster">
        {#if active.role === 'clarifier'}
          <Select
            label={t('wizard.clarifies')}
            bind:value={extraClarifies}
            options={[...filled.entries()].map(([key]) => ({ value: key, label: labelOf(key) }))}
          />
        {/if}
        {#if active.role !== 'significator'}
          <Select
            label={t('wizard.fromDeck')}
            bind:value={extraDeck}
            options={[
              { value: '', label: t('wizard.sameDeck') },
              ...decks.filter((d) => d.ref !== draft?.deck_ref && d.latest).map((d) => ({ value: d.ref, label: d.name })),
            ]}
          />
        {/if}
        <Button size="sm" variant="ghost" onclick={() => (target = null)}>{t('common.cancel')}</Button>
      </div>
    {/if}
    {#if active}
      <CardChooser
        deck={chooserDeck}
        label={chooserLabel}
        {recent}
        used={draft?.placements.map((p) => p.card_ref) ?? []}
        {onchoose}
        bind:input={chooserInput}
      />
    {:else}
      <div class="all-placed" bind:this={allPlacedBox} tabindex="-1">
        <p class="serif">{t('wizard.allPlaced')}</p>
        {#if extraRoles.some((r) => r !== 'significator')}
          <div class="cluster">
            {#each extraRoles.filter((r) => r !== 'significator') as role (role)}
              <Button size="sm" icon="plus" onclick={() => startExtra(role)}>{t(`wizard.addRole.${role}`)}</Button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
  {:else if draft?.deck_ref}
    <Skeleton height="12rem" />
  {:else}
    <p class="meta">{t('wizard.chooseDeckFirst')}</p>
  {/if}
{/snippet}

{#snippet placedList()}
  <ol class="placed">
    {#each positions as pos (pos.key)}
      {@const p = filled.get(pos.key)}
      <li class:empty={!p} class:focus={p && p.uid === focusUid}>
        <button type="button" class="placed-btn" class:invalid={!!(p && placementError(p))} onclick={() => selectPosition(pos.key)} aria-describedby={p && placementError(p) ? `err-${p.uid}` : undefined}>
          <span class="order">{pos.order}</span>
          <span class="pos">{positionName(pos, houseName)}{#if pos.optional}<span class="meta"> · {t('common.optional')}</span>{/if}</span>
          <span class="card serif">
            {#if p}
              {p.face_down ? t('layout.faceDown') : (cardsByRef.get(p.card_ref)?.name ?? p.card_ref)}
              {#if orientationLabel(p) && !p.face_down}<span class="meta">{orientationLabel(p)}</span>{/if}
            {:else}
              <span class="meta">{t('layout.empty')}</span>
            {/if}
          </span>
          {#if p && dupes.has(p.card_ref)}<Badge tone="warning">{t('wizard.dupShort')}</Badge>{/if}
        </button>
        {#if p && placementError(p)}<p class="row-error" id="err-{p.uid}">{placementError(p)}</p>{/if}
      </li>
    {/each}
  </ol>
{/snippet}

<div class="wizard" class:daily={kind === 'daily_draw'}>
  <header class="head">
    <div>
      <p class="eyebrow">{mode === 'edit' && existing ? t('wizard.editing', { id: shortId(existing.reading.id) }) : whenText}</p>
      <h1>{title}</h1>
      <SkyLine snapshots={sky} />
    </div>
    {#if !restored && mode === 'new'}<p class="meta small draftnote">{t('wizard.draftNote')}</p>{/if}
    {#if restored}
      <p class="restored" role="status">
        {t('wizard.restored')}
        <Button size="sm" variant="ghost" onclick={startOver}>{t('wizard.startOver')}</Button>
      </p>
    {/if}
  </header>

  {#if loadError}
    <ErrorState error={loadError} onretry={() => location.reload()} />
  {:else if !draft}
    <div class="loading"><Skeleton height="16rem" /><Skeleton lines={4} /></div>
  {:else}
    <div class="panes" class:two={twoPane}>
      {#if twoPane}
        <div class="left">{@render entry()}</div>
      {/if}
      <div class="right">
        <Step
          number={stepNo.deck}
          title={canChooseMethod ? t('wizard.step.methodDeck') : t('wizard.step.deck')}
          bind:open={open.deck}
          summary={[canChooseMethod ? t('wizard.method.name', { method: draft.method }) : null, isCast ? null : decks.find((d) => d.ref === draft?.deck_ref)?.name].filter(Boolean).join(' · ')}
        >
          <div class="stack">
            {#if canChooseMethod}
              <Select
                label={t('wizard.method')}
                help="app:method"
                value={draft.method}
                onchange={(e) => changeMethod(e.currentTarget.value)}
                options={methodChoices.map((m) => ({ value: m, label: t('wizard.method.name', { method: m }) }))}
              />
            {/if}
            {#if !isCast}
              <Select
                label={t('wizard.deck')}
                value={draft.deck_ref ?? ''}
                onchange={(e) => changeDeck(e.currentTarget.value)}
                options={deckChoices.map((d) => ({ value: d.ref, label: `${d.name} · ${d.version}` }))}
                error={errors.get('deck_ref')}
              />
              {#if deck}<PackNote kind="deck" name={deck.name} texts={[deck.reading_conventions.notes]} />{/if}
            {/if}
          </div>
        </Step>

        {#if !isCast}
        <Step
          number={stepNo.spread}
          title={t('wizard.step.spread')}
          bind:open={open.spread}
          summary={spreadSummary?.name ?? t('wizard.noSpread')}
        >
          <div class="stack">
            <Select
              label={t('wizard.spread')}
              help="spreads:spread"
              value={draft.spread_ref ?? ''}
              onchange={(e) => changeSpread(e.currentTarget.value)}
              options={[
                { value: '', label: t('wizard.noSpread') },
                ...spreads
                  .filter((s) => (s.latest || s.ref === draft?.spread_ref) && (!deck || s.systems.length === 0 || s.systems.includes(deck.system)))
                  .map((s) => ({ value: s.ref, label: s.name })),
              ]}
            />
            {#if spreadSummary && (spreadSummary.min_cards !== null || spreadSummary.max_cards !== null)}
              <TextInput
                label={t('wizard.lineCards')}
                type="number"
                inputmode="numeric"
                min={spreadSummary.min_cards ?? 1}
                max={spreadSummary.max_cards ?? 99}
                value={draft.line_cards ?? spreadSummary.max_cards ?? spreadSummary.min_cards ?? ''}
                onchange={(e) => {
                  const n = Number.parseInt(e.currentTarget.value, 10);
                  if (draft && Number.isFinite(n)) draft = { ...draft, line_cards: n };
                }}
              />
            {/if}
            {#if spread?.instructions}<p class="meta">{spread.instructions}</p>{/if}
            <!-- The instructions above are shown to everyone; the description is the part the mode adds. -->
            {#if spread}<PackNote kind="spread" name={spread.name} texts={[spread.description]} />{/if}
          </div>
        </Step>
        {/if}

        <Step
          number={stepNo.question}
          title={kind === 'daily_draw' ? t('wizard.step.intention') : t('wizard.step.question')}
          bind:open={open.question}
          summary={draft.question || undefined}
        >
          <div class="stack">
            {#if sessionChoice}
              <div class="kind">
                <Segmented
                  label={t('professionalSession.kind.label')}
                  size="sm"
                  options={[
                    { value: 'reading', label: t('professionalSession.kind.reading') },
                    { value: 'session', label: t('professionalSession.kind.session') },
                  ]}
                  value={isSession ? 'session' : 'reading'}
                  onchange={(next) => draft && (draft.kind = next)}
                />
                {#if isSession}<p class="meta">{t('professionalSession.kind.hint')}</p>{/if}
              </div>
            {/if}
            {#if isSession}
              <SessionFields
                bind:session={draft.session}
                clientId={sessionClientId}
                anonymous={sessionAnonymous}
                onclient={(id) => {
                  if (draft) draft.querent = { type: 'entity', id };
                  // The refusal was about the client chosen before.
                  serverErrors = new Map([...serverErrors].filter(([k]) => k !== 'querent'));
                }}
                {errors}
              />
            {:else if kind !== 'daily_draw' || mode === 'edit'}
              <div class="querent">
                <div class="querent-row">
                  <Segmented label={t('wizard.querent')} size="sm" options={querentOptions} value={querentKey} onchange={chooseQuerent} />
                  {#if querentIds.length || pickingQuerent}
                    <Button size="sm" variant="ghost" icon={pickingQuerent ? 'close' : 'search'} aria-expanded={pickingQuerent} onclick={() => (pickingQuerent = !pickingQuerent)}>
                      {pickingQuerent ? t('common.cancel') : t('wizard.querentPick')}
                    </Button>
                  {/if}
                </div>
                {#if pickingQuerent}
                  <EntityPicker
                    label={t('wizard.querentFind')}
                    onselect={(e) => {
                      if (draft) draft.querent = { type: 'entity', id: e.id };
                      pickingQuerent = false;
                    }}
                  />
                {/if}
                {#if draft.querent.type === 'anonymous'}
                  <TextInput label={t('wizard.querentLabel')} hint={t('wizard.querentHint')} bind:value={draft.querent.label} maxlength={100} error={errors.get('querent/label')} />
                {/if}
                {#if errors.get('querent/id')}<p class="row-error">{errors.get('querent/id')}</p>{/if}
              </div>
            {/if}
            {#if kind === 'daily_draw'}
              <TextInput label={t('wizard.intention')} optional bind:value={draft.question} maxlength={2000} />
            {:else}
              <MentionText label={t('wizard.question')} bind:value={draft.question} bind:mentions={draft.mentions} rows={2} maxlength={2000} error={errors.get('question')} />
              <div class="two-col">
                <TextInput label={t('wizard.category')} optional bind:value={draft.question_category} maxlength={64} />
                <TagInput label={t('wizard.tags')} help="app:tags" bind:tags={draft.tags} />
              </div>
              <MentionChips label={t('wizard.mentions')} bind:mentions={draft.mentions} texts={[draft.question, draft.context_notes]} />
              {#if errors.get('mentions')}<p class="row-error">{errors.get('mentions')}</p>{/if}
              <div class="reader">
                <p class="label">{t('wizard.reader')}</p>
                {#if draft.reader.type === 'entity'}
                  <Chip label={readerName ?? ''} icon="users" onremove={() => draft && (draft.reader = { type: 'self' })} />
                {:else if pickingReader}
                  <EntityPicker
                    label={t('wizard.readerFind')}
                    onselect={(e) => {
                      if (draft) draft.reader = { type: 'entity', id: e.id };
                      pickingReader = false;
                    }}
                  />
                {:else if draft.reader.type === 'anonymous'}
                  <!-- Written by an entity purge (ADR-0024): not you, and not a person in the diary any more. -->
                  <p class="cluster">
                    <span>{t('detail.readBy', { name: draft.reader.label })}</span>
                    <Button size="sm" variant="ghost" icon="edit" onclick={() => (pickingReader = true)}>{t('wizard.readerChange')}</Button>
                  </p>
                {:else}
                  <p class="cluster">
                    <span>{t('wizard.readerSelf')}</span>
                    <Button size="sm" variant="ghost" icon="edit" onclick={() => (pickingReader = true)}>{t('wizard.readerChange')}</Button>
                  </p>
                {/if}
                {#if errors.get('reader/id')}<p class="row-error">{errors.get('reader/id')}</p>{/if}
              </div>
            {/if}
            {#if mode === 'edit' && existing?.reading.kind === 'daily_draw'}
              <Chip
                label={t('wizard.upgrade')}
                icon="plus"
                pressed={draft.kind === 'reading'}
                onclick={() => draft && (draft.kind = draft.kind === 'reading' ? 'daily_draw' : 'reading')}
              />
            {/if}
          </div>
        </Step>

        {#if isCast && draft.cast}
          <Step
            number={stepNo.cast}
            title={t('wizard.step.cast')}
            bind:open={open.cards}
            summary={castLeft ? t('wizard.castLeft', { count: castLeft }) : t('wizard.castDone')}
          >
            <IChingEntry
              bind:lines={draft.cast.lines}
              bind:technique={draft.cast.technique}
              bind:note={draft.cast.note}
              {methodData}
              errors={errors}
              {submitted}
            />
          </Step>
        {:else}
          <Step
            number={stepNo.cards}
            title={t('wizard.step.cards')}
            bind:open={open.cards}
            summary={positions.length ? t('wizard.cardsSummary', { done: positionCount, total: positions.length }) : t('wizard.cardsCount', { count: draft.placements.length })}
          >
            <div class="stack">
              {#if !twoPane}{@render entry()}{/if}
              {#if positions.length}{@render placedList()}{/if}
            </div>
          </Step>
        {/if}

        {#if showSignificator && !isCast}
          <Step
            number={stepNo.significator}
            title={t('wizard.step.significator')}
            bind:open={open.significator}
            summary={significator ? (cardsByRef.get(significator.card_ref)?.name ?? significator.card_ref) : t('wizard.none')}
          >
            <div class="stack">
              <p class="meta">{t('wizard.significatorHint')}</p>
              {#if significator}
                <p class="signif">
                  <span class="serif">{cardsByRef.get(significator.card_ref)?.name ?? significator.card_ref}</span>
                  <Button size="sm" variant="ghost" icon="edit" onclick={() => startExtra('significator')}>{t('wizard.significatorChange')}</Button>
                  <Button size="sm" variant="ghost" icon="trash" onclick={() => significator && remove(significator.uid)}>{t('wizard.significatorRemove')}</Button>
                </p>
              {:else}
                <div><Button size="sm" icon="plus" onclick={() => startExtra('significator')}>{t('wizard.significatorName')}</Button></div>
              {/if}
              {#if errors.get('placements') }<p class="row-error">{errors.get('placements')}</p>{/if}
            </div>
          </Step>
        {/if}

        {#if extraRoles.length}
          <Step number={stepNo.extras} title={t('wizard.step.extras')} bind:open={open.extras} summary={extras.length ? t('wizard.cardsCount', { count: extras.length }) : t('wizard.none')}>
            <div class="stack">
              <p class="meta">{t('wizard.extrasHint')}</p>
              <div class="cluster">
                {#each extraRoles as role (role)}
                  <Button size="sm" icon="plus" onclick={() => startExtra(role)}>{t(`wizard.addRole.${role}`)}</Button>
                  <!-- Tradition words of the tarot (ADR-0084): the (i) sits beside the button that names the word. -->
                  {@const term = draft.method === 'tarot' ? TAROT_ROLE_TERMS[role] : undefined}
                  {#if term}<Hint {term} />{/if}
                {/each}
              </div>
              {#if extras.length}
                <ul class="extras">
                  {#each extras as p (p.uid)}
                    <li>
                      <button type="button" class="placed-btn" class:invalid={!!placementError(p)} onclick={() => (focusUid = p.uid)} aria-describedby={placementError(p) ? `err-${p.uid}` : undefined}>
                        <span class="pos">{whereOf(p)}</span>
                        <span class="card serif">{cardsByRef.get(p.card_ref)?.name ?? p.card_ref}{#if orientationLabel(p)}<span class="meta">{orientationLabel(p)}</span>{/if}</span>
                        {#if p.deck_override}<Badge>{decks.find((d) => d.ref === p.deck_override)?.name ?? p.deck_override}</Badge>{/if}
                      </button>
                      {#if placementError(p)}<p class="row-error" id="err-{p.uid}">{placementError(p)}</p>{/if}
                    </li>
                  {/each}
                </ul>
              {/if}
            </div>
          </Step>
        {/if}

        <Step
          number={stepNo.context}
          title={t('wizard.step.context')}
          bind:open={open.context}
          summary={[whenText, photos.length ? t('reading.photos', { count: photos.length }) : null, draft.context_notes.trim() ? t('wizard.hasNotes') : null, draft.location ? t('wizard.hasLocation') : null].filter(Boolean).join(' · ')}
        >
          <div class="stack">
            <MentionText label={t('wizard.notes')} hint={t('wizard.notesHint')} optional bind:value={draft.context_notes} bind:mentions={draft.mentions} rows={4} />
            <div class="when">
              <p class="label">{t('wizard.when')}</p>
              {#if adjustingWhen || draft.when}
                <div class="two-col">
                  <TextInput
                    label={t('wizard.whenLocal')}
                    type="datetime-local"
                    value={draft.when ?? nowWall(draft.tz)}
                    onchange={(e) => draft && (draft.when = e.currentTarget.value || null)}
                    error={errors.get('occurred_at')}
                  />
                  <TimeZoneField label={t('setup.tz')} bind:value={draft.tz} error={errors.get('tz')} />
                </div>
                <Button size="sm" variant="ghost" onclick={() => { if (draft) draft.when = null; adjustingWhen = false; }}>{t('wizard.useNow')}</Button>
              {:else}
                <p class="cluster">
                  <span>{t('wizard.nowIn', { tz: draft.tz })}</span>
                  <Button size="sm" variant="ghost" icon="edit" onclick={() => (adjustingWhen = true)}>{t('wizard.adjust')}</Button>
                </p>
              {/if}
              <SkyLine snapshots={sky} />
            </div>
            {#key epoch}
              <LocationField bind:location={draft.location} bind:problems={locationProblems} {submitted} />
            {/key}
            {#if mode === 'new'}
              <div>
                <p class="label">{t('wizard.photos')}</p>
                <PhotoPicker bind:photos />
              </div>
            {/if}
          </div>
        </Step>

        <div class="savebar">
          {#if !network.online}<p class="meta">{t('offline.write')}</p>{/if}
          {#if needsReason}
            <TextInput label={t('wizard.reason')} hint={t('wizard.reasonHint')} optional bind:value={reason} maxlength={500} />
          {/if}
          {#if failure}
            <div role="alert" class="fail">
              <p>{savedId ? t('wizard.photoFailed') : isAppError(failure) && failure.code === 'SESSION_CLIENT_REQUIRED' ? t('professionalSession.client.notClient') : errorMessage(failure)}</p>
              {#if isAppError(failure) && failure.code === 'REVISION_CONFLICT'}
                <Button size="sm" onclick={() => location.reload()}>{t('wizard.reload')}</Button>
              {/if}
              {#if savedId}
                <Button size="sm" variant="ghost" onclick={() => savedId && goto(resolve('/readings/[id]', { id: savedId }))}>{t('wizard.skipPhotos')}</Button>
              {/if}
            </div>
          {:else if submitted && localErrors.size}
            <p class="fail" role="alert">{t('common.formErrors', { count: localErrors.size })}</p>
          {/if}
          <div class="save-row">
            <p class="status meta" id="save-status" aria-live="polite">
              {#if isCast}
                {castStatus}
              {:else if positions.length}
                {missing.length ? t('wizard.willBeIncomplete', { count: missing.length }) : t('wizard.allFilled', { total: positions.length })}
              {/if}
            </p>
            {#if wide.current}<span class="meta small" aria-hidden="true">{t('wizard.saveHint', { keys: `${saveModifier()} Enter` })}</span>{/if}
            <Button variant="primary" size="lg" icon="check" loading={saving} onclick={save} disabled={!network.online || castBlocked} aria-describedby={castBlocked ? 'save-status' : undefined} aria-keyshortcuts={saveModifier() === '⌘' ? 'Meta+Enter' : 'Control+Enter'}>
              {savedId ? t('wizard.retryPhotos') : mode === 'edit' ? t('wizard.saveChanges') : t('common.save')}
            </Button>
          </div>
        </div>
      </div>
    </div>
  {/if}
</div>

<style>
  .wizard {
    width: 100%;
    max-width: 82rem;
    margin: 0 auto;
    padding: var(--sp-5) var(--gutter) 0;
  }
  @media (min-width: 64rem) {
    .wizard {
      padding: var(--sp-6) var(--sp-6) 0;
    }
  }
  .head {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    justify-content: space-between;
    gap: var(--sp-3);
    margin-bottom: var(--sp-4);
  }
  .eyebrow {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  h1 {
    font-size: var(--fs-xl);
  }
  .restored {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-1) var(--sp-1) var(--sp-1) var(--sp-3);
    border-radius: var(--r-md);
    background: var(--c-accent-soft);
    font-size: var(--fs-sm);
  }
  .loading {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
  }
  .panes.two {
    display: grid;
    grid-template-columns: minmax(0, 1.15fr) minmax(22rem, 1fr);
    gap: var(--sp-6);
    align-items: start;
  }
  .left {
    position: sticky;
    top: var(--sp-4);
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    max-height: calc(100dvh - 2 * var(--sp-4));
    overflow-y: auto;
    padding: 2px 2px var(--sp-4);
  }
  .right {
    min-width: 0;
  }
  .two-col {
    display: grid;
    gap: var(--sp-4);
  }
  @media (min-width: 40rem) {
    .two-col {
      grid-template-columns: 1fr 1fr;
    }
  }
  .kind,
  .querent,
  .reader {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .querent-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-end;
    gap: var(--sp-2);
  }
  .reader .label {
    margin-bottom: 0;
  }
  .label {
    padding: 0;
    margin-bottom: var(--sp-2);
    font-weight: var(--fw-medium);
    font-size: var(--fs-sm);
  }
  .extra-opts {
    align-items: flex-end;
    padding: var(--sp-3);
    border-radius: var(--r-md);
    background: var(--c-paper-sunken);
  }
  .all-placed {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-4);
    border: 1px dashed var(--c-line-strong);
    border-radius: var(--r-lg);
  }
  .placed,
  .extras {
    display: flex;
    flex-direction: column;
    margin: 0;
    padding: 0;
    list-style: none;
    border-top: 1px solid var(--c-line);
  }
  .placed li,
  .extras li {
    border-bottom: 1px solid var(--c-line);
  }
  .placed-btn {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-1) var(--sp-3);
    width: 100%;
    min-height: var(--tap);
    padding: var(--sp-2) var(--sp-2);
    border: 0;
    background: none;
    color: var(--c-ink);
    text-align: start;
    cursor: pointer;
    border-radius: var(--r-sm);
  }
  .placed-btn:hover {
    background: var(--c-paper-sunken);
  }
  .placed-btn.invalid {
    box-shadow: inset 3px 0 0 var(--c-danger);
  }
  .focus .placed-btn {
    background: var(--c-accent-soft);
  }
  .order {
    width: 1.5rem;
    color: var(--c-ink-muted);
    font-variant-numeric: tabular-nums;
  }
  .pos {
    flex: 1 1 8rem;
    font-size: var(--fs-sm);
    color: var(--c-ink-muted);
  }
  .card {
    flex: 2 1 10rem;
    display: flex;
    flex-direction: column;
  }
  .signif {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2) var(--sp-3);
  }
  .all-placed:focus-visible {
    outline: 2px solid var(--c-accent);
    outline-offset: 2px;
  }
  .row-error {
    padding: 0 var(--sp-2) var(--sp-2) calc(1.5rem + var(--sp-5));
    color: var(--c-danger);
    font-size: var(--fs-sm);
  }
  .savebar {
    position: sticky;
    bottom: calc(64px + env(safe-area-inset-bottom));
    z-index: var(--z-sticky);
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: var(--sp-4) calc(-1 * var(--gutter)) 0;
    padding: var(--sp-2) var(--gutter);
    border-top: 1px solid var(--c-line);
    background: color-mix(in srgb, var(--c-paper) 94%, transparent);
    backdrop-filter: blur(8px);
  }
  @media (min-width: 64rem) {
    .savebar {
      bottom: 0;
      margin: var(--sp-4) 0 0;
      padding: var(--sp-4) 0;
    }
  }
  .save-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--sp-3);
  }
  .status {
    flex: 1;
  }
  .fail {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
    color: var(--c-danger);
    font-weight: var(--fw-medium);
    font-size: var(--fs-sm);
  }
  .small {
    font-size: var(--fs-xs);
  }
  .draftnote {
    max-width: 22rem;
  }
</style>
