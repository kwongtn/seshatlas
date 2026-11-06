<script lang="ts">
  // Predictions of a reading's accepted interpretations, grouped by interpretation, with their
  // follow-ups (embedded in the reading detail). Outcomes and ratings are the person's own judgement.
  import type { FollowUp, Prediction, ReadingDetail } from '@seshatlas/core';
  import { call } from '../api/client.svelte.js';
  import Badge from '../components/Badge.svelte';
  import Button from '../components/Button.svelte';
  import EmptyState from '../components/EmptyState.svelte';
  import { errorMessage } from '../errors.js';
  import { formatWhen, t } from '../i18n/index.svelte.js';
  import { toasts, toastUndo } from '../toast.svelte.js';
  import AddPredictionDialog from './AddPredictionDialog.svelte';
  import FollowUpDialog from './FollowUpDialog.svelte';
  import { authorLabel, checkInLabel, horizonLabel } from './labels.js';
  import Markdown from './Markdown.svelte';

  interface Props {
    detail: ReadingDetail;
    onreload: () => void;
  }
  let { detail, onreload }: Props = $props();

  const tz = $derived(detail.reading.tz);
  const groups = $derived(
    [...detail.interpretations]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((i) => ({
        interpretation: i,
        predictions: detail.predictions
          .filter((p) => p.interpretation_id === i.id && !p.deleted_at)
          .sort((a, b) => a.created_at.localeCompare(b.created_at)),
      })),
  );
  const followupsOf = (predictionId: string | null) =>
    detail.followups.filter((f) => f.prediction_id === predictionId && !f.deleted_at);
  const general = $derived(followupsOf(null));

  let recording = $state<Prediction | null>(null);
  let recordOpen = $state(false);
  let adding = $state<string | null>(null);
  let addOpen = $state(false);
  let busy = $state<Record<string, boolean>>({});

  async function withdraw(p: Prediction) {
    busy[p.id] = true;
    try {
      await call('PATCH /api/predictions/:id', {
        params: { id: p.id },
        body: { status: 'withdrawn' },
      });
      toastUndo(t('llm.prediction.withdrawn'), async () => {
        await call('PATCH /api/predictions/:id', {
          params: { id: p.id },
          body: { status: p.status },
        });
        onreload();
      });
      onreload();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy[p.id] = false;
    }
  }

  async function removeFollowUp(f: FollowUp) {
    busy[f.id] = true;
    try {
      await call('DELETE /api/followups/:id', { params: { id: f.id } });
      toastUndo(
        t('llm.followup.deleted'),
        async () => {
          await call('POST /api/followups/:id/restore', { params: { id: f.id } });
          onreload();
        },
        t('llm.followup.restored'),
      );
      onreload();
    } catch (e) {
      toasts.show(errorMessage(e), { tone: 'error' });
    } finally {
      busy[f.id] = false;
    }
  }
</script>

{#snippet followups(list: FollowUp[])}
  {#if list.length}
    <ul class="followups">
      {#each list as f (f.id)}
        <li>
          <p class="fu-head">
            <Badge tone="neutral">{t('llm.outcome', { outcome: f.outcome })}</Badge>
            <span class="meta">{t('judgement.own')}</span>
            {#if f.rating !== null}<span class="meta">· {t('llm.rating.value', { n: f.rating })}</span>{/if}
            <span class="meta">· <time datetime={f.recorded_at}>{formatWhen(f.recorded_at, tz)}</time></span>
          </p>
          {#if f.text.trim()}<Markdown source={f.text} headingOffset={4} />{/if}
          <Button size="sm" variant="ghost" icon="trash" loading={!!busy[f.id]} onclick={() => removeFollowUp(f)}>
            {t('llm.followup.delete')}
          </Button>
        </li>
      {/each}
    </ul>
  {/if}
{/snippet}

{#if groups.length === 0 && general.length === 0}
  <EmptyState compact icon="loop" title={t('llm.predictions.empty')} body={t('llm.predictions.emptyBody')} />
{:else}
  <div class="groups">
    {#each groups as g (g.interpretation.id)}
      <section class="group" aria-labelledby="pg-{g.interpretation.id}">
        <h3 id="pg-{g.interpretation.id}" class="group-title">
          {t('llm.predictions.from', { author: authorLabel(g.interpretation.author) })}
          <span class="meta">{formatWhen(g.interpretation.created_at, tz, { dateStyle: 'medium' })}</span>
        </h3>
        {#if g.predictions.length === 0}
          <p class="meta">{t('llm.predictions.none')}</p>
        {:else}
          <ul class="predictions">
            {#each g.predictions as p (p.id)}
              <li class="prediction">
                <p class="text">{p.text}</p>
                <p class="facts">
                  <Badge tone={p.status === 'open' ? 'accent' : 'neutral'}>{t('llm.predictionStatus', { status: p.status })}</Badge>
                  {#if p.status !== 'open' && p.status !== 'withdrawn'}<span class="meta">{t('judgement.own')}</span>{/if}
                  <span class="meta">{horizonLabel(p.horizon)}</span>
                  {#if p.status === 'open'}<span class="meta">{checkInLabel(p.check_in_at, tz)}</span>{/if}
                </p>
                {#if p.status === 'open'}
                  <div class="cluster">
                    <Button
                      size="sm"
                      icon="check"
                      onclick={() => {
                        recording = p;
                        recordOpen = true;
                      }}
                    >
                      {t('llm.followup.record')}
                    </Button>
                    <Button size="sm" variant="ghost" loading={!!busy[p.id]} onclick={() => withdraw(p)}>
                      {t('llm.prediction.withdraw')}
                    </Button>
                  </div>
                {/if}
                {@render followups(followupsOf(p.id))}
              </li>
            {/each}
          </ul>
        {/if}
        <Button
          size="sm"
          variant="ghost"
          icon="plus"
          onclick={() => {
            adding = g.interpretation.id;
            addOpen = true;
          }}
        >
          {t('llm.addPrediction.open')}
        </Button>
      </section>
    {/each}
    {#if general.length}
      <section class="group" aria-labelledby="pg-general">
        <h3 id="pg-general" class="group-title">{t('llm.followup.general')}</h3>
        {@render followups(general)}
      </section>
    {/if}
  </div>
{/if}

{#if recording}
  <FollowUpDialog bind:open={recordOpen} readingId={detail.reading.id} prediction={recording} onsaved={onreload} />
{/if}
{#if adding}
  <AddPredictionDialog bind:open={addOpen} interpretationId={adding} onsaved={onreload} />
{/if}

<style>
  .groups {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
  }
  .group {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    align-items: flex-start;
  }
  .group-title {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2);
    margin: 0;
    font-size: var(--fs-base);
  }
  .group-title .meta {
    font-weight: var(--fw-regular);
  }
  .predictions,
  .followups {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    width: 100%;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .prediction {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    padding: var(--sp-3);
    border-inline-start: 3px solid var(--c-accent);
    background: var(--c-paper-raised);
    border-radius: var(--r-sm);
  }
  .text {
    margin: 0;
    font-family: var(--font-serif);
  }
  .facts,
  .fu-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--sp-1) var(--sp-2);
    margin: 0;
  }
  .followups {
    padding-inline-start: var(--sp-3);
    border-inline-start: 1px solid var(--c-line);
  }
</style>
