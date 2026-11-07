<script lang="ts">
  // Every design-system component, side by side in the paper and ink themes, in en or zh-CN.
  import {
    computeStats,
    type DeckDetail,
    lunarFacts,
    moonFacts,
    type SpreadDetail,
  } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import Chip from '../components/Chip.svelte';
  import Dialog from '../components/Dialog.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import ErrorState from '../components/ErrorState.svelte';
  import Icon, { type IconName } from '../components/Icon.svelte';
  import IconButton from '../components/IconButton.svelte';
  import Segmented from '../components/Segmented.svelte';
  import Select from '../components/Select.svelte';
  import ShortcutHelp from '../components/ShortcutHelp.svelte';
  import Skeleton from '../components/Skeleton.svelte';
  import Switch from '../components/Switch.svelte';
  import Tabs from '../components/Tabs.svelte';
  import TagInput from '../components/TagInput.svelte';
  import TextArea from '../components/TextArea.svelte';
  import TextInput from '../components/TextInput.svelte';
  import TimeZoneField from '../components/TimeZoneField.svelte';
  import SkyLine from '../context/SkyLine.svelte';
  import SkyPanel from '../context/SkyPanel.svelte';
  import AliasInput from '../entities/AliasInput.svelte';
  import ConsentBadge from '../entities/ConsentBadge.svelte';
  import { beginner } from '../help/beginner.svelte.js';
  import Hint from '../help/Hint.svelte';
  import { i18n, loadArea, t } from '../i18n/index.svelte.js';
  import MentionChips from '../mentions/MentionChips.svelte';
  import MentionText from '../mentions/MentionText.svelte';
  import CardChooser from '../reading/CardChooser.svelte';
  import CardFace from '../reading/CardFace.svelte';
  import OrientationDial from '../reading/OrientationDial.svelte';
  import SpreadLayout from '../reading/SpreadLayout.svelte';
  import { namesFrom } from '../stats/format.js';
  import StatsDashboard from '../stats/StatsDashboard.svelte';
  import { statsReadings } from '../stats/test-fixtures.js';
  import { toasts, toastUndo } from '../toast.svelte.js';

  let locale = $state<'en' | 'zh-CN'>(i18n.locale === 'zh-CN' ? 'zh-CN' : 'en');
  $effect(() => {
    i18n.locale = locale;
  });

  let deck = $state.raw<DeckDetail | null>(null);
  let spreads = $state.raw<SpreadDetail[]>([]);
  $effect(() => {
    call('GET /api/decks/:ref', { params: { ref: 'rws-1909' } }).then(
      (d) => (deck = d),
      () => {},
    );
    Promise.all(
      ['horseshoe-7', 'celtic-cross-10', 'lenormand-box-9'].map((ref) =>
        call('GET /api/spreads/:ref', { params: { ref } }),
      ),
    ).then(
      (s) => (spreads = s),
      () => {},
    );
  });

  const banded = {
    type: 'banded' as const,
    bands: [
      { key: 'upright', from: 337.5, to: 22.5, label: { en: 'Upright', 'zh-CN': '正位' } },
      {
        key: 'right_tilt',
        from: 22.5,
        to: 157.5,
        label: { en: 'Right tilt', 'zh-CN': '右倾' },
        fallback: 'upright',
      },
      { key: 'reversed', from: 157.5, to: 202.5, label: { en: 'Reversed', 'zh-CN': '逆位' } },
      {
        key: 'left_tilt',
        from: 202.5,
        to: 337.5,
        label: { en: 'Left tilt', 'zh-CN': '左倾' },
        fallback: 'reversed',
      },
    ],
  };
  let dial = $state(40);
  let flip = $state(180);
  let dialogOpen = $state(false);
  let sheetOpen = $state(false);
  let helpOpen = $state(false);
  let tags = $state(['work', 'lighthouse']);
  let tz = $state('Asia/Kuala_Lumpur');
  let seg = $state<'full' | 'minimal'>('full');
  let tab = $state<'a' | 'b'>('a');
  let on = $state(true);
  let mentionText = $state('Lunch with @');
  let mentionIds = $state<string[]>([]);
  // The gallery is development-only, so it may compute real provider payloads in the browser.
  const AT = '2026-10-31T17:48:00+08:00';
  const input = { occurred_at: AT, tz: 'Asia/Kuala_Lumpur' };
  const snap = (provider_id: string, payload: object) => ({
    provider_id,
    provider_version: '1.0',
    input_hash: `sha256:${provider_id}`,
    as_of: AT,
    location: null,
    payload: payload as never,
    rendered_text: {},
    created_at: AT,
  });
  const sky = [snap('lunar', lunarFacts(input)), snap('moon', moonFacts(input))];
  let aliases = $state(['Alex', '小亚']);
  // The gallery shows every area, including those that load with their screens.
  let areas = $state(false);
  void Promise.all([loadArea('entities'), loadArea('stats')]).then(() => (areas = true));
  const statsResult = computeStats(statsReadings());
  const icons: IconName[] = [
    'home',
    'plus',
    'sun',
    'moon',
    'list',
    'search',
    'loop',
    'library',
    'sliders',
    'info',
    'lightbulb',
    'card',
    'camera',
    'image',
    'trash',
    'edit',
    'copy',
    'download',
    'upload',
    'alert',
    'flip',
    'dial',
    'chat',
    'star',
    'history',
    'tag',
    'calendar',
    'lock',
    'link',
    'external',
    'keyboard',
  ];
  const moon = $derived(deck?.cards.find((c) => c.key === 'major-18') ?? null);
  const cups = $derived(deck?.cards.find((c) => c.key === 'cups-03') ?? null);
  const fakeError = { name: 'AppError', code: 'NETWORK_ERROR' };
</script>

<svelte:head><title>Design · Seshatlas</title></svelte:head>

{#snippet sample()}
  <section>
    <h2>Type</h2>
    <h1 class="h1">The Moon, reversed</h1>
    <p class="serif lead">月亮（逆位）· What is not yet visible.</p>
    <p>Body text in the sans face. <a href="/design">A link</a>, <kbd>r</kbd>, <code>tarot:major:18</code>.</p>
    <p class="meta">Muted meta text · 31 Oct 2026, 17:48</p>
  </section>
  <section>
    <h2>Buttons</h2>
    <div class="cluster">
      <Button variant="primary" icon="check">{t('common.save')}</Button>
      <Button icon="edit">{t('common.edit')}</Button>
      <Button variant="ghost">{t('common.cancel')}</Button>
      <Button variant="danger" icon="trash">{t('common.delete')}</Button>
      <Button loading>{t('common.saving')}</Button>
      <Button size="sm">Small</Button>
      <Button disabled>Disabled</Button>
    </div>
    <div class="cluster">
      <IconButton icon="search" label={t('nav.search')} />
      <IconButton icon="flip" label="Flip" pressed />
      <IconButton icon="plus" label="Add" variant="primary" />
      <IconButton icon="more" label="More" variant="secondary" size="sm" />
    </div>
  </section>
  <section>
    <h2>Fields</h2>
    <div class="stack">
      <TextInput label={t('wizard.question')} hint={t('wizard.notesHint')} value="Beta now or later?" />
      <TextInput label={t('setup.name')} error={t('common.fieldError')} value="" />
      <TextArea label={t('wizard.notes')} optional value="Drew after the planning call." rows={2} />
      <Select label={t('wizard.spread')} value="h" options={[{ value: 'h', label: 'Horseshoe (7)' }, { value: 'c', label: 'Celtic Cross (10)' }]} />
      <TimeZoneField label={t('setup.tz')} bind:value={tz} />
      <TagInput label={t('wizard.tags')} bind:tags />
      <Switch label={t('wizard.faceDown')} bind:checked={on} hint="A hint under a switch." />
      <Segmented label="Variant" options={[{ value: 'full', label: 'Full' }, { value: 'minimal', label: 'Minimal' }]} bind:value={seg} />
    </div>
  </section>
  <section>
    <h2>Mentions, calendar and sky</h2>
    <MentionText label={t('wizard.question')} hint={t('mention.help')} bind:value={mentionText} bind:mentions={mentionIds} rows={2} />
    <MentionChips bind:mentions={mentionIds} texts={[mentionText]} />
    <SkyLine snapshots={sky} />
    <SkyPanel snapshots={sky} tz="Asia/Kuala_Lumpur" onrecompute={async () => {}} />
  </section>
  {#if areas}
    <section>
      <h2>People and things</h2>
      <div class="cluster">
        {#each ['missing', 'refused', 'granted', 'not_required'] as const as status (status)}
          <ConsentBadge {status} />
        {/each}
      </div>
      <AliasInput label={t('entities.form.aliases')} hint={t('entities.form.aliasesHint')} bind:aliases />
    </section>
    <section>
      <h2>Statistics</h2>
      <StatsDashboard result={statsResult} names={namesFrom([], [])} providers={['lunar', 'moon']} />
    </section>
  {/if}
  <section>
    <h2>Chips and badges</h2>
    <div class="cluster">
      <Chip label={t('common.self')} pressed onclick={() => {}} />
      <Chip label={t('wizard.someoneElse')} pressed={false} onclick={() => {}} />
      <Chip label="work" icon="tag" onremove={() => {}} />
      <Badge>Neutral</Badge>
      <Badge tone="accent" icon="chat">{t('llm.badge')}</Badge>
      <Badge tone="success" icon="check">Accepted</Badge>
      <Badge tone="warning" icon="alert">Waiting</Badge>
      <Badge tone="danger">Overdue</Badge>
    </div>
  </section>
  <section>
    <h2>Tabs, states</h2>
    <Tabs label="Demo" tabs={[{ id: 'a', label: 'Readings', count: 12 }, { id: 'b', label: 'Cards' }]} bind:selected={tab}>
      {#snippet panel(id)}<p>Panel {id}</p>{/snippet}
    </Tabs>
    <Skeleton lines={3} />
    <EmptyState compact title={t('home.empty.title')} body={t('home.empty.body')}>
      {#snippet actions()}<Button size="sm" variant="primary" icon="plus">{t('home.new')}</Button>{/snippet}
    </EmptyState>
    <ErrorState error={fakeError} onretry={() => {}} />
  </section>
  <section>
    <h2>Overlays</h2>
    <div class="cluster">
      <Button onclick={() => (dialogOpen = true)}>Dialog</Button>
      <Button onclick={() => (sheetOpen = true)}>Sheet</Button>
      <Button onclick={() => toasts.show(t('wizard.saved'), { tone: 'success' })}>Toast</Button>
      <Button onclick={() => toastUndo(t('detail.trashed'), async () => {})}>Undo toast</Button>
      <Button icon="keyboard" onclick={() => (helpOpen = true)}>{t('shortcuts.title')}</Button>
    </div>
  </section>
  <section>
    <h2>Beginner mode (i)</h2>
    <Switch
      label={t('beginner.label')}
      checked={beginner.on}
      onchange={(next) => void beginner.set(next)}
      hint="The same switch as Settings and the header. The (i) below draws nothing while it is off."
    />
    <p>
      A bundle <Hint term="app:bundle" />, redaction <Hint term="app:redaction" />, a scope <Hint term="app:scope" />, pending
      <Hint term="app:pending" /> and the export record <Hint term="app:export-record" /> each open a toggletip (click, tap, Enter
      or Space; Esc closes it).
    </p>
    <p>
      A term nobody knows draws no button at all: <Hint term="app:no-such-term" /><span class="meta">(nothing here)</span>. A
      label can name the visible words: <Hint term="app:redaction" label="Names in exports" />.
    </p>
  </section>
  <section>
    <h2>Cards</h2>
    <div class="cluster cards">
      <CardFace card={moon} fallbackName="The Moon" width={96} />
      <CardFace card={moon} fallbackName="The Moon" width={96} rotation={180} model={{ type: 'binary' }} />
      <CardFace card={null} fallbackName="Three of Cups" width={96} />
      <CardFace card={cups} width={96} faceDown />
      <CardFace card={cups} width={96} rotation={40} model={banded} />
    </div>
  </section>
  <section>
    <h2>Orientation</h2>
    <OrientationDial model={banded} bind:value={dial} cardName="The Moon" />
    <OrientationDial model={{ type: 'binary' }} bind:value={flip} cardName="The Moon" />
  </section>
  <section>
    <h2>Icons</h2>
    <div class="cluster">{#each icons as name (name)}<span title={name}><Icon {name} /></span>{/each}</div>
  </section>
{/snippet}

<div class="gallery">
  <header class="top">
    <h1>Design system</h1>
    <Segmented label={t('locale.label')} options={[{ value: 'en', label: 'English' }, { value: 'zh-CN', label: '简体中文' }]} bind:value={locale} size="sm" />
  </header>
  <div class="themes">
    <div class="theme light">{@render sample()}</div>
    <div class="theme dark">{@render sample()}</div>
  </div>
  {#if spreads.length || deck}
    <div class="themes">
      <div class="theme light">
        {#each spreads as s (s.ref)}<h2>{s.name}</h2><SpreadLayout spread={s} interactive next={s.positions[1]?.key ?? null} />{/each}
        {#if deck}<h2>CardChooser</h2><CardChooser {deck} label="Card for Past (1 of 7)" onchoose={() => {}} recent={['rws-1909/major-17']} />{/if}
      </div>
      <div class="theme dark">
        {#each spreads as s (s.ref)}<h2>{s.name}</h2><SpreadLayout spread={s} />{/each}
      </div>
    </div>
  {:else}
    <p class="meta">Log in with a running server to see spreads, the deck and the chooser.</p>
  {/if}
</div>

<Dialog bind:open={dialogOpen} title={t('shortcuts.title')} description="A centred dialog.">
  <p>Focus is trapped; Escape closes; focus returns to the opener.</p>
  {#snippet footer()}<Button variant="primary" onclick={() => (dialogOpen = false)}>{t('common.done')}</Button>{/snippet}
</Dialog>
<Dialog bind:open={sheetOpen} variant="sheet" title="Sheet">
  <TextInput label={t('wizard.question')} />
</Dialog>
<ShortcutHelp bind:open={helpOpen} />

<style>
  .gallery {
    padding: var(--sp-5) var(--gutter);
  }
  .top {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: var(--sp-3);
    margin-bottom: var(--sp-4);
  }
  .themes {
    display: grid;
    gap: var(--sp-4);
    margin-bottom: var(--sp-4);
  }
  @media (min-width: 72rem) {
    .themes {
      grid-template-columns: 1fr 1fr;
    }
  }
  .theme {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    padding: var(--sp-5);
    border-radius: var(--r-lg);
    background: var(--c-paper);
    color: var(--c-ink);
    border: 1px solid var(--c-line);
  }
  .light {
    color-scheme: light;
  }
  .dark {
    color-scheme: dark;
  }
  section {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
  }
  h2 {
    font-size: var(--fs-md);
    color: var(--c-ink-muted);
  }
  .h1 {
    font-size: var(--fs-2xl);
  }
  .lead {
    font-size: var(--fs-lg);
  }
  .cards {
    gap: var(--sp-5);
    padding: var(--sp-4);
    background: var(--c-felt);
    border-radius: var(--r-md);
  }
</style>
