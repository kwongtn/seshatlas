<script lang="ts">
  // The prompt composer (SPEC §10.3): the pool of blocks on the left, the template being edited on the right.
  // Blocks are added, moved and removed with buttons (drag and drop is only a shortcut: WCAG 2.5.7), the
  // order is by category unless set to manual, and the variables the blocks use are listed with the unknown
  // ones flagged. Saving writes to the personal prompt pack; the built-in templates never change.
  import {
    type BundleToggles,
    type BundleVariant,
    enabledChartIds,
    GEMATRIA_VARIABLE_KEYS,
    KP_VARIABLE_KEYS,
    NUMEROLOGY_VARIABLE_KEYS,
    PERSONAL_PROMPTS_PACK_REF,
    type PersonalBlock,
    type PersonalPrompts,
    type PersonalTemplate,
    type PromptCatalog,
    VariableName,
  } from '@seshatlas/core';
  import { type Snippet, tick } from 'svelte';
  import { call } from '#lib/api/client.svelte.js';
  import Badge from '#lib/components/Badge.svelte';
  import Button from '#lib/components/Button.svelte';
  import Dialog from '#lib/components/Dialog.svelte';
  import ErrorState from '#lib/components/ErrorState.svelte';
  import Icon from '#lib/components/Icon.svelte';
  import IconButton from '#lib/components/IconButton.svelte';
  import Segmented from '#lib/components/Segmented.svelte';
  import Select from '#lib/components/Select.svelte';
  import TextInput from '#lib/components/TextInput.svelte';
  import Titled from '#lib/components/Titled.svelte';
  import { i18n, type MessageKey, t } from '#lib/i18n/index.svelte.js';
  import { settings } from '#lib/settings.svelte.js';
  import { toasts, toastUndo } from '#lib/toast.svelte.js';
  import BlockEditor, { type Seed } from './BlockEditor.svelte';
  import BlockPool, { type CatalogBlock } from './BlockPool.svelte';
  import {
    addBlock,
    canMove,
    type Draft,
    displayOrder,
    move,
    moveTo,
    type OrderMode,
    removeBlock,
    sameDraft,
  } from './order.js';

  interface Props {
    catalog: PromptCatalog;
    /** Your own pack as stored (all languages, trashed items included). */
    personal: PersonalPrompts;
    /** The reading's method: blocks for other methods are skipped, and the list says so. */
    method: string;
    templateId: string | undefined;
    draft: Draft;
    /** What the last preview used (null while none). */
    variables: readonly { name: string; missing: boolean; reason?: string | undefined }[] | null;
    /** The token line of the live preview, if there is one. */
    tokens: string | undefined;
    /** Saved with a template so it opens the way it was composed. */
    defaults: { toggles: BundleToggles; variant: BundleVariant };
    onselect: (templateId: string) => void;
    /** Your pack changed on the server: reload the catalog. */
    onchanged: () => void;
    onsaved: (template: PersonalTemplate) => void;
    children?: Snippet;
  }
  let {
    catalog,
    personal,
    method,
    templateId,
    draft = $bindable(),
    variables,
    tokens,
    defaults,
    onselect,
    onchanged,
    onsaved,
    children,
  }: Props = $props();

  const mine = (packRef: string) => packRef === PERSONAL_PROMPTS_PACK_REF;
  // The newest version of each template.
  const templates = $derived.by(() => {
    const byId = new Map<string, PromptCatalog['templates'][number]>();
    for (const tpl of catalog.templates) {
      const seen = byId.get(tpl.id);
      if (!seen || seen.version < tpl.version) byId.set(tpl.id, tpl);
    }
    return [...byId.values()];
  });
  const current = $derived(templates.find((x) => x.id === templateId));
  const byId = $derived(new Map(catalog.blocks.map((b) => [b.id, b])));
  const list = $derived(displayOrder(draft.blocks, draft.order_mode));
  const dirty = $derived(
    !current ||
      !sameDraft(draft, {
        blocks: current.blocks,
        order_mode: current.order_mode,
        variables: current.variables,
      }),
  );
  const titleOf = (id: string) => byId.get(id)?.title ?? id;

  let announce = $state('');
  let listEl = $state<HTMLElement>();

  function setBlocks(blocks: string[]) {
    draft = { ...draft, blocks };
  }

  const control = (id: string, act: string) =>
    [...(listEl?.querySelectorAll<HTMLButtonElement>('[data-row]') ?? [])].find(
      (el) => el.dataset.row === id && el.dataset.act === act,
    );

  async function focusControl(id: string, preferred: 'up' | 'down') {
    await tick();
    const other = preferred === 'up' ? 'down' : 'up';
    for (const act of [preferred, other]) {
      const el = control(id, act);
      if (el && !el.disabled) return el.focus();
    }
    control(id, 'remove')?.focus();
  }

  function step(id: string, delta: -1 | 1) {
    const i = list.indexOf(id);
    setBlocks(move(draft.blocks, draft.order_mode, i, delta));
    announce = t('composer.moved', {
      title: titleOf(id),
      position: list.indexOf(id) + 1,
      total: list.length,
    });
    void focusControl(id, delta < 0 ? 'up' : 'down');
  }

  async function remove(id: string) {
    const i = list.indexOf(id);
    setBlocks(removeBlock(draft.blocks, i, draft.order_mode));
    announce = t('composer.removed', { title: titleOf(id) });
    await tick();
    // Keep the keyboard where it was: the next row's remove button, else the previous one's, else the pool.
    const next = list[Math.min(i, list.length - 1)];
    if (next) control(next, 'remove')?.focus();
  }

  function add(id: string) {
    if (draft.blocks.includes(id)) return;
    setBlocks(addBlock(draft.blocks, id, draft.order_mode));
    announce = t('composer.addedAnnounce', {
      title: titleOf(id),
      position: displayOrder(draft.blocks, draft.order_mode).indexOf(id) + 1,
    });
  }

  function setMode(order_mode: OrderMode) {
    draft = { ...draft, order_mode, blocks: list };
  }

  // Drag and drop is a shortcut for the buttons, never the only way.
  let dragId = $state<string | null>(null);
  let overId = $state<string | null>(null);
  function drop(onto: string) {
    if (dragId && dragId !== onto) {
      setBlocks(moveTo(draft.blocks, draft.order_mode, list.indexOf(dragId), list.indexOf(onto)));
      announce = t('composer.moved', {
        title: titleOf(dragId),
        position: list.indexOf(dragId) + 1,
        total: list.length,
      });
    }
    dragId = overId = null;
  }

  // Variables: what the blocks in use refer to, unknown ones flagged; a plain name can be given a value here.
  const rows = $derived.by(() => {
    const out = (variables ?? []).map((v) => ({ ...v }));
    const seen = new Set(out.map((v) => v.name));
    for (const name of Object.keys(draft.variables))
      if (!seen.has(name)) out.push({ name, missing: false, reason: undefined });
    return out;
  });
  // Chart variables (M6, ADR-0047) are filled from the querent's birth data; a missing one says why. The variables of a system with a
  // switch (the Mesoamerican calendars, the Hebrew date, Human Design, Vedic, Feng Shui, numerology, gematria, KP) exist only while it is on: off, the server treats them as plain unknown names, so they get no
  // description here either.
  const BUILTIN_VARIABLES =
    'ziwei.natal ziwei.decadal ziwei.yearly ziwei.monthly ziwei.daily ziwei.footer bazi.pillars bazi.dayMaster bazi.elements bazi.luck bazi.yearly bazi.footer western.natal western.transits western.footer'.split(
      ' ',
    );
  const MESOAMERICAN_VARIABLES =
    'long_count tzolkin haab calendar_round thirteen_day_group lord_of_night year_bearer aztec dreamspell footer'
      .split(' ')
      .map((k) => `mesoamerican.${k}`);
  const HEBREW_VARIABLES = 'date omer angel footer'.split(' ').map((k) => `hebrew.${k}`);
  // The prompt prefix is `human_design`; the keys are the payload's.
  const HUMAN_DESIGN_VARIABLES =
    'design_instant birth design centres channels type_id authority_id profile definition_id cross footer'
      .split(' ')
      .map((k) => `human_design.${k}`);
  const VEDIC_VARIABLES = 'grahas lagna houses dasha panchang footer'
    .split(' ')
    .map((k) => `vedic.${k}`);
  // The prompt prefix is `feng_shui`; the keys are the payload's blocks.
  const FENG_SHUI_VARIABLES = 'kua flying_stars annual footer'
    .split(' ')
    .map((k) => `feng_shui.${k}`);
  // Numerology and gematria (MM.3c): the keys are the payload's, as core lists them; each group has a footer.
  const NUMEROLOGY_VARIABLES = [...NUMEROLOGY_VARIABLE_KEYS, 'footer'].map(
    (k) => `numerology.${k}`,
  );
  const GEMATRIA_VARIABLES = [...GEMATRIA_VARIABLE_KEYS, 'footer'].map((k) => `gematria.${k}`);
  // KP (MM.5c): the keys are the payload's sections as core lists them, then the footer.
  const KP_VARIABLES = [...KP_VARIABLE_KEYS, 'footer'].map((k) => `kp.${k}`);
  // The two read a spelling typed on the entry as well as, or instead of, the birth data, so their descriptions say what they need and the
  // general hint "needs the querent's birth data" is not added.
  const SELF_DESCRIBED = /^(numerology|gematria)\./;
  // The four extra Western blocks (MM.4b) are options of the Western chart: their variables exist only while the block's option is on.
  const westernBlocks = $derived(
    (['lots', 'patterns', 'parallels', 'fixed_stars'] as const)
      .filter((k) => settings.current?.charts?.western?.[k] === true)
      .map((k) => `western.${k}`),
  );
  // The three Vedic blocks (MM.5b, MM.5d) likewise: their variables exist only while the block's option is on.
  const vedicBlocks = $derived(
    (['vargas', 'ashtakavarga', 'rule_held'] as const)
      .filter((k) => settings.current?.charts?.vedic?.[k] === true)
      .map((k) => `vedic.${k}`),
  );
  void settings.load().catch(() => {});
  const CHART_VARIABLES = $derived(
    new Set([
      ...BUILTIN_VARIABLES,
      ...(enabledChartIds(settings.current?.charts).includes('mesoamerican')
        ? MESOAMERICAN_VARIABLES
        : []),
      ...(enabledChartIds(settings.current?.charts).includes('hebrew') ? HEBREW_VARIABLES : []),
      ...(enabledChartIds(settings.current?.charts).includes('human-design')
        ? HUMAN_DESIGN_VARIABLES
        : []),
      ...(enabledChartIds(settings.current?.charts).includes('vedic') ? VEDIC_VARIABLES : []),
      ...(enabledChartIds(settings.current?.charts).includes('feng-shui')
        ? FENG_SHUI_VARIABLES
        : []),
      ...(enabledChartIds(settings.current?.charts).includes('numerology')
        ? NUMEROLOGY_VARIABLES
        : []),
      ...(enabledChartIds(settings.current?.charts).includes('gematria') ? GEMATRIA_VARIABLES : []),
      ...(enabledChartIds(settings.current?.charts).includes('kp') ? KP_VARIABLES : []),
      ...westernBlocks,
      ...(enabledChartIds(settings.current?.charts).includes('vedic') ? vedicBlocks : []),
    ]),
  );
  const unknown = $derived(rows.filter((r) => r.missing).length);
  const definable = (r: { name: string; missing: boolean }) =>
    VariableName.safeParse(r.name).success && (r.missing || r.name in draft.variables);
  function setVariable(name: string, value: string) {
    const { [name]: _gone, ...rest } = draft.variables;
    draft = { ...draft, variables: value ? { ...rest, [name]: value } : rest };
  }

  // Your blocks: create, edit, duplicate, delete (with undo).
  let editorOpen = $state(false);
  let seed = $state<Seed>({ mode: 'new', category: 'persona', title: '', body: '' });
  let from = $state<string | undefined>();
  const methodsOf = (b: CatalogBlock) => (b.methods.length ? { methods: b.methods } : {});
  function openEditor(next: Seed, source?: string) {
    seed = next;
    from = source;
    editorOpen = true;
  }
  function editBlock(b: CatalogBlock) {
    const stored = personal.blocks.find((x) => x.id === b.id);
    if (stored)
      openEditor({
        mode: 'edit',
        category: stored.category,
        title: b.title,
        body: b.body ?? '',
        stored,
      });
  }
  function duplicateBlock(b: CatalogBlock) {
    openEditor(
      {
        mode: 'duplicate',
        category: b.category,
        title: t('composer.copyOf', { title: b.title }),
        body: b.body ?? '',
        ...methodsOf(b),
      },
      b.id,
    );
  }
  function blockSaved(saved: PersonalBlock) {
    onchanged();
    if (seed.mode === 'new') add(saved.id);
    // A copy of a block in the template takes its place there.
    else if (seed.mode === 'duplicate' && from && draft.blocks.includes(from) && from !== saved.id)
      setBlocks(draft.blocks.map((id) => (id === from ? saved.id : id)));
  }
  async function deleteBlock(b: CatalogBlock) {
    const path = { kind: 'blocks', id: b.id } as const;
    try {
      await call('DELETE /api/prompts/personal/:kind/:id', { params: path });
    } catch {
      toasts.show(t('error.generic'), { tone: 'error' });
      return;
    }
    onchanged();
    toastUndo(
      t('composer.blockDeleted'),
      async () => {
        await call('POST /api/prompts/personal/:kind/:id/restore', { params: path });
        onchanged();
      },
      t('composer.blockRestored'),
    );
  }

  // Saving: a new template, or the next version of one of yours.
  let saveOpen = $state(false);
  let name = $state('');
  let description = $state('');
  let nameTouched = $state(false);
  let saving = $state(false);
  let saveError = $state.raw<unknown>(undefined);
  const nameError = $derived(nameTouched && !name.trim() ? t('composer.nameRequired') : undefined);
  const content = () => ({
    blocks: list,
    order_mode: draft.order_mode,
    variables: draft.variables,
    defaults: { toggles: defaults.toggles, variant: defaults.variant },
  });
  const myCurrent = $derived(current && mine(current.pack_ref) ? current : undefined);

  function openSave() {
    name = current ? current.name : '';
    description = '';
    nameTouched = false;
    saveError = undefined;
    saveOpen = true;
  }
  async function saveAsTemplate() {
    nameTouched = true;
    if (!name.trim() || saving) return;
    saving = true;
    saveError = undefined;
    const loc = i18n.locale;
    try {
      const tpl = await call('POST /api/prompts/personal/templates', {
        body: {
          name: { [loc]: name.trim() },
          ...(description.trim() ? { description: { [loc]: description.trim() } } : {}),
          ...content(),
        },
      });
      saveOpen = false;
      toasts.show(t('composer.savedTemplate', { version: tpl.version }), { tone: 'success' });
      onsaved(tpl);
    } catch (e) {
      saveError = e;
    } finally {
      saving = false;
    }
  }
  async function saveVersion() {
    if (!myCurrent || saving) return;
    saving = true;
    saveError = undefined;
    const raw = personal.templates
      .filter((x) => x.id === myCurrent.id && !x.deleted_at)
      .sort((a, b) => b.version - a.version)[0];
    try {
      const tpl = await call('PUT /api/prompts/personal/templates/:id', {
        params: { id: myCurrent.id },
        body: {
          name: raw?.name ?? { [i18n.locale]: myCurrent.name },
          ...(raw?.description ? { description: raw.description } : {}),
          ...content(),
        },
      });
      toasts.show(t('composer.savedVersion', { version: tpl.version }), { tone: 'success' });
      onsaved(tpl);
    } catch (e) {
      saveError = e;
    } finally {
      saving = false;
    }
  }
  async function deleteTemplate() {
    if (!myCurrent) return;
    const path = { kind: 'templates', id: myCurrent.id } as const;
    try {
      await call('DELETE /api/prompts/personal/:kind/:id', { params: path });
    } catch {
      toasts.show(t('error.generic'), { tone: 'error' });
      return;
    }
    onchanged();
    const fallback = templates.find((x) => x.id !== path.id);
    if (fallback) onselect(fallback.id);
    toastUndo(
      t('composer.templateDeleted'),
      async () => {
        await call('POST /api/prompts/personal/:kind/:id/restore', { params: path });
        onchanged();
      },
      t('composer.templateRestored'),
    );
  }
</script>

<section class="composer stack" aria-labelledby="cp-title">
  <div class="intro">
    <h2 id="cp-title">{t('composer.title')}</h2>
    <p class="meta">{t('composer.lead')}</p>
  </div>
  <p class="visually-hidden" role="status" aria-live="polite">{announce}</p>

  <div class="panes">
    <BlockPool
      blocks={catalog.blocks}
      used={new Set(draft.blocks)}
      onadd={(b) => add(b.id)}
      onnew={() => openEditor({ mode: 'new', category: 'persona', title: '', body: '' })}
      onedit={editBlock}
      onduplicate={duplicateBlock}
      ondelete={deleteBlock}
    />

    <section class="tpl stack" aria-labelledby="cp-tpl">
      <Titled term="app:template">
        <h3 id="cp-tpl">{t('composer.template')}</h3>
      </Titled>
      <Select
        label={t('composer.startFrom')}
        value={templateId}
        options={templates.map((x) => ({ value: x.id, label: mine(x.pack_ref) ? `${x.name} · ${t('composer.mine')}` : x.name }))}
        onchange={(e) => onselect(e.currentTarget.value)}
      />
      {#if current}
        <p class="meta status">
          <code>{current.id}@{current.version}</code>
          <Badge tone={mine(current.pack_ref) ? 'success' : 'neutral'}>{mine(current.pack_ref) ? t('composer.mine') : t('composer.builtin')}</Badge>
          {#if dirty}<Badge tone="warning" icon="edit">{t('composer.unsaved')}</Badge>{:else}<Badge tone="neutral" icon="check">{t('composer.upToDate')}</Badge>{/if}
        </p>
      {/if}

      <div class="stack tight">
        <Segmented
          label={t('composer.order')}
          value={draft.order_mode}
          onchange={setMode}
          options={[
            { value: 'category', label: t('composer.orderCategory') },
            { value: 'manual', label: t('composer.orderManual') },
          ]}
        />
        <p class="meta">{draft.order_mode === 'category' ? t('composer.orderCategoryHint') : t('composer.orderManualHint')}</p>
      </div>

      <div class="stack tight" bind:this={listEl}>
        <h4 id="cp-list">{t('composer.list')}</h4>
        {#if list.length}
          <p class="meta">{t('composer.listHint')}</p>
          <ol class="blocks" aria-labelledby="cp-list">
            {#each list as id, i (id)}
              {@const b = byId.get(id)}
              <li
                class:over={overId === id && dragId !== id}
                class:dragging={dragId === id}
                draggable="true"
                ondragstart={(e) => {
                  dragId = id;
                  e.dataTransfer?.setData('text/plain', id);
                  if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
                }}
                ondragover={(e) => {
                  if (dragId === null) return;
                  e.preventDefault();
                  overId = id;
                }}
                ondrop={(e) => {
                  e.preventDefault();
                  drop(id);
                }}
                ondragend={() => (dragId = overId = null)}
              >
                <span class="grip" aria-hidden="true" title={t('composer.dragHandle', { title: titleOf(id) })}><Icon name="grip" size={18} /></span>
                <div class="what">
                  <span class="name">{b ? b.title : t('composer.blockMissing', { id })}</span>
                  <span class="meta">
                    {t('composer.category', { category: id.slice(0, id.indexOf('.')) })}
                    {#if b?.methods.length && !b.methods.includes(method)} · {t('composer.notForMethod', { methods: b.methods.join(', ') })}{/if}
                    {#if b?.toggle} · {t('composer.switchedBy', { toggle: t('llm.toggle', { toggle: b.toggle }) })}{/if}
                  </span>
                </div>
                <div class="buttons">
                  <IconButton size="sm" icon="up" label={t('composer.moveUp', { title: titleOf(id) })} disabled={!canMove(draft.blocks, draft.order_mode, i, -1)} data-row={id} data-act="up" onclick={() => step(id, -1)} />
                  <IconButton size="sm" icon="down" label={t('composer.moveDown', { title: titleOf(id) })} disabled={!canMove(draft.blocks, draft.order_mode, i, 1)} data-row={id} data-act="down" onclick={() => step(id, 1)} />
                  <IconButton size="sm" icon="close" label={t('composer.remove', { title: titleOf(id) })} data-row={id} data-act="remove" onclick={() => remove(id)} />
                </div>
              </li>
            {/each}
          </ol>
        {:else}
          <p class="meta">{t('composer.listEmpty')}</p>
        {/if}
      </div>

      {@render children?.()}

      <section class="vars stack tight" aria-labelledby="cp-vars">
        <h4 id="cp-vars">{t('composer.variables')}</h4>
        <p class="meta">{t('composer.variablesHint', { example: '{{reading.question}}' })}</p>
        {#if variables !== null || rows.length}
          <p class="count" class:warn={unknown > 0} role="status">
            <Icon name={unknown ? 'alert' : 'check'} size={16} /> {t('composer.unknownCount', { count: unknown })}
          </p>
        {/if}
        {#if rows.length}
          <ul>
            {#each rows as r (r.name)}
              <li>
                <code>{r.name}</code>
                <Badge tone={r.missing ? 'warning' : 'neutral'} icon={r.missing ? 'alert' : 'check'}>{r.missing ? t('composer.varUnknown') : t('composer.varFilled')}</Badge>
                {#if CHART_VARIABLES.has(r.name)}
                  <span class="meta desc">{t(`composer.varDesc.${r.name}` as MessageKey)}{r.name.endsWith('.footer') || SELF_DESCRIBED.test(r.name) ? '' : ` ${t('composer.varBirth')}`}</span>
                {/if}
                {#if r.missing && r.reason}<span class="meta desc" role="note">{t('composer.varReason', { reason: r.reason === 'block_off' && r.name.startsWith('vedic.') ? 'block_off_vedic' : r.reason })}</span>{/if}
                {#if definable(r)}
                  <TextInput
                    label={t('composer.varValue', { name: r.name })}
                    hint={t('composer.varValueHint')}
                    value={draft.variables[r.name] ?? ''}
                    maxlength={2000}
                    oninput={(e) => setVariable(r.name, e.currentTarget.value)}
                  />
                {/if}
              </li>
            {/each}
          </ul>
        {:else if variables !== null}
          <p class="meta">{t('composer.variablesNone')}</p>
        {/if}
      </section>

      {#if tokens}<p class="tokens">{tokens}</p>{/if}

      <div class="stack tight">
        <div class="cluster">
          <Button variant="primary" icon="plus" onclick={openSave}>{t('composer.saveAs')}</Button>
          {#if myCurrent}
            <Button icon="check" loading={saving} disabled={!dirty} onclick={saveVersion}>{t('composer.saveVersion')}</Button>
            <Button variant="ghost" icon="trash" onclick={deleteTemplate}>{t('composer.deleteTemplate')}</Button>
          {/if}
          {#if current && dirty}
            <Button variant="ghost" icon="undo" onclick={() => onselect(current.id)}>{t('composer.reset')}</Button>
          {/if}
        </div>
        <p class="meta">
          {myCurrent ? t('composer.saveVersionHint', { next: myCurrent.version + 1 }) : t('composer.saveBuiltinHint')}
        </p>
        {#if saveError && !saveOpen}<ErrorState compact error={saveError} title={t('composer.saveFailed')} />{/if}
      </div>
    </section>
  </div>
</section>

<BlockEditor bind:open={editorOpen} {seed} onsaved={blockSaved} />

<Dialog bind:open={saveOpen} title={t('composer.saveTitle')} description={t('composer.saveBody')}>
  <form class="stack" onsubmit={(e) => { e.preventDefault(); void saveAsTemplate(); }}>
    <TextInput label={t('composer.nameLabel')} bind:value={name} maxlength={200} required error={nameError} />
    <TextInput label={t('composer.descriptionLabel')} bind:value={description} maxlength={1000} optional />
    {#if saveError}<ErrorState compact error={saveError} title={t('composer.saveFailed')} />{/if}
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (saveOpen = false)}>{t('composer.cancel')}</Button>
    <Button variant="primary" loading={saving} onclick={saveAsTemplate}>{t('composer.save')}</Button>
  {/snippet}
</Dialog>

<style>
  .composer {
    padding-bottom: var(--sp-4);
    border-bottom: 1px solid var(--c-line);
  }
  .intro {
    display: flex;
    flex-direction: column;
    gap: var(--sp-1);
  }
  h2,
  h3,
  h4 {
    margin: 0;
  }
  h2 {
    font-size: var(--fs-lg);
  }
  h3 {
    font-size: var(--fs-lg);
  }
  h4 {
    font-size: var(--fs-sm);
    font-weight: var(--fw-semibold);
  }
  .meta {
    margin: 0;
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  .tight {
    --stack-gap: var(--sp-1);
  }
  /* The panes sit side by side when there is room and stack on a phone (pool first, then the template). */
  .panes {
    display: grid;
    gap: var(--sp-6);
    align-items: start;
  }
  @media (min-width: 48rem) {
    .panes {
      grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    }
  }
  .status {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-2);
  }
  .blocks {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .blocks li {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    padding: var(--sp-2);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  .blocks li.over {
    border-color: var(--c-accent);
    box-shadow: 0 0 0 2px var(--c-accent-soft, var(--c-accent));
  }
  .blocks li.dragging {
    opacity: 0.5;
  }
  .grip {
    flex: none;
    cursor: grab;
    color: var(--c-ink-muted);
  }
  .what {
    display: flex;
    flex: 1;
    flex-direction: column;
    min-width: 0;
  }
  .name {
    overflow-wrap: anywhere;
    font-weight: var(--fw-medium);
  }
  .buttons {
    display: flex;
    flex: none;
    gap: var(--sp-1);
  }
  .vars ul {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .vars li {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-2);
  }
  .vars .desc {
    flex-basis: 100%;
  }
  .vars li :global(.field) {
    flex-basis: 100%;
  }
  .count {
    display: flex;
    align-items: center;
    gap: var(--sp-2);
    margin: 0;
    font-size: var(--fs-sm);
  }
  .count.warn {
    font-weight: var(--fw-medium);
  }
  .tokens {
    margin: 0;
    font-size: var(--fs-sm);
  }
</style>
