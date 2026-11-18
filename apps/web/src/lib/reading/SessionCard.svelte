<script lang="ts">
  // The session of a reading, on its page (M9): length, how it was held, the fee (the owner's own view), the booking reference and the
  // summary a report shows to the client, with the way to a report. The date and time are on the page already.
  import type { SessionFields } from '@seshatlas/core';
  import { resolve } from '$app/paths';
  import Button from '../components/Button.svelte';
  import { i18n, t } from '../i18n/index.svelte.js';

  interface Props {
    readingId: string;
    session: SessionFields;
    /** A reading in the trash makes no report. */
    trashed?: boolean;
  }
  let { readingId, session, trashed = false }: Props = $props();

  const uid = $props.id();
  // The amount as the interface language writes it; a code the browser does not know shows the bare number and the code.
  const fee = $derived.by(() => {
    if (session.fee === null) return null;
    try {
      return new Intl.NumberFormat(i18n.locale, {
        style: session.currency ? 'currency' : 'decimal',
        ...(session.currency ? { currency: session.currency } : { maximumFractionDigits: 2 }),
      }).format(session.fee);
    } catch {
      return [session.fee, session.currency].filter((v) => v !== null).join(' ');
    }
  });
  // A web link is a link; anything else stays the text it was written as.
  const bookingLink = $derived(
    session.booking_ref && /^https?:\/\/\S+$/i.test(session.booking_ref)
      ? session.booking_ref
      : null,
  );
</script>

<section class="card" aria-labelledby="{uid}-h">
  <h2 id="{uid}-h">{t('professionalSession.card.title')}</h2>
  <dl>
    {#if session.duration_min !== null}
      <div>
        <dt>{t('professionalSession.card.duration')}</dt>
        <dd>{t('professionalSession.card.minutes', { count: session.duration_min })}</dd>
      </div>
    {/if}
    <div>
      <dt>{t('professionalSession.card.mode')}</dt>
      <dd>{t('professionalSession.mode', { mode: session.mode })}</dd>
    </div>
    {#if fee !== null}
      <div>
        <dt>{t('professionalSession.card.fee')}</dt>
        <dd>{fee} <span class="meta">{t('professionalSession.card.feeNote')}</span></dd>
      </div>
    {/if}
    {#if session.booking_ref}
      <div>
        <dt>{t('professionalSession.card.booking')}</dt>
        <dd class="wrap">
          {#if bookingLink}<a href={bookingLink} rel="noopener noreferrer">{bookingLink}</a>{:else}{session.booking_ref}{/if}
        </dd>
      </div>
    {/if}
    <div>
      <dt>{t('professionalSession.card.summary')}</dt>
      <dd class="wrap summary">{session.client_visible_summary ?? t('professionalSession.card.summaryEmpty')}</dd>
    </div>
  </dl>
  {#if !trashed}
    <p>
      <Button size="sm" icon="file" href={resolve('/readings/[id]/report', { id: readingId })}>{t('professionalSession.card.report')}</Button>
    </p>
  {/if}
</section>

<style>
  .card {
    display: flex;
    flex-direction: column;
    gap: var(--sp-3);
    padding: var(--sp-4);
    border: 1px solid var(--c-line);
    border-radius: var(--r-md);
    background: var(--c-paper-raised);
  }
  h2 {
    margin: 0;
    font-size: var(--fs-md);
  }
  dl {
    display: grid;
    gap: var(--sp-3);
    margin: 0;
  }
  dt {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  dd {
    margin: 0;
  }
  .wrap {
    overflow-wrap: anywhere;
  }
  .summary {
    white-space: pre-wrap;
  }
</style>
