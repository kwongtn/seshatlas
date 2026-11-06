<script lang="ts">
  // The entity page's "In exports" control (ADR-0024). Anyone who is not a client can be shown by
  // name, as a pseudonym or removed in text that leaves; a client is always at least a pseudonym, which
  // the consent line below sets. That line (status, Change, History) lives here, not in a section of its own (ADR-0061).
  import type { EntityConsentState, EntityView, RedactionProfile } from '@seshatlas/core';
  import Button from '../components/Button.svelte';
  import { errorMessage } from '../errors.js';
  import { t } from '../i18n/index.svelte.js';
  import { toasts } from '../toast.svelte.js';
  import ConsentStatus from './ConsentStatus.svelte';
  import ExportsChoice from './ExportsChoice.svelte';
  import { exportsFloor, recordExportsChoice } from './exports-choice.js';

  interface Props {
    entity: EntityView;
    consent: EntityConsentState;
    tz: string;
    readonly?: boolean;
    onrecorded: () => void;
  }
  let { entity, consent, tz, readonly = false, onrecorded }: Props = $props();

  const current = $derived(exportsFloor(entity));
  let picked = $state<RedactionProfile | null>(null);
  const shown = $derived(picked ?? current);
  let busy = $state(false);
  let failure = $state.raw<unknown>(null);

  async function save(e: SubmitEvent) {
    e.preventDefault();
    if (busy || shown === current) return;
    busy = true;
    failure = null;
    try {
      await recordExportsChoice(entity.id, entity, shown);
      toasts.show(t('entities.exports.saved', { name: entity.name }), { tone: 'success' });
      picked = null;
      onrecorded();
    } catch (error) {
      failure = error;
    } finally {
      busy = false;
    }
  }
</script>

<section id="in-exports" class="exports" aria-labelledby="h-in-exports">
  <h2 id="h-in-exports">{t('entities.exports.title')}</h2>
  {#if entity.is_client}
    <p class="meta">{t('entities.exports.client', { profile: t('llm.redaction', { profile: consent.redaction_min }) })}</p>
  {:else}
    <p class="meta">{t('entities.exports.lead', { name: entity.name })}</p>
    {#if !consent.export_allowed}
      <p class="meta">{t('entities.exports.refused')}</p>
    {/if}
    <form class="card" novalidate onsubmit={save}>
      <ExportsChoice
        bind:value={() => shown, (v) => (picked = v)}
        pseudonym={entity.pseudonym}
        disabled={readonly}
      />
      {#if failure}<p class="error" role="alert">{errorMessage(failure)}</p>{/if}
      {#if !readonly}
        <div>
          <Button type="submit" variant="primary" icon="shield" loading={busy} disabled={shown === current}>
            {t('entities.exports.save')}
          </Button>
        </div>
      {/if}
    </form>
  {/if}
  <ConsentStatus {entity} {consent} {tz} {readonly} {onrecorded} />
</section>

<style>
  .exports {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    scroll-margin-top: var(--sp-6);
  }
  h2 {
    font-size: var(--fs-lg);
  }
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-4);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-lg);
    background: var(--c-paper-raised);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
    font-weight: var(--fw-medium);
  }
</style>
