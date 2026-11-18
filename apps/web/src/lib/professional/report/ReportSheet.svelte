<script lang="ts">
  // The sheet of a report (M9 W3, docs/handoffs/m9-contracts.md section 5): the frozen `ReportContent` drawn as text and a small diagram of
  // the cards, and nothing else. It never refetches or recomputes the reading: what was frozen is what is printed. Every value is text (no
  // raw HTML); Markdown goes through the app's safe renderer (raw HTML shows as text, no image is loaded, links only http, https, mailto).
  import type { ReportContent } from '@seshatlas/core';
  import { formatWhen, type MessageKey, t } from '../../i18n/index.svelte.js';
  import Markdown from '../../llm/Markdown.svelte';
  import { formatFee } from './report-format.js';

  let { content, version }: { content: ReportContent; version: number } = $props();

  const MODE: Record<ReportContent['session']['mode'], MessageKey> = {
    in_person: 'professionalReport.print.mode.in_person',
    online: 'professionalReport.print.mode.online',
    email: 'professionalReport.print.mode.email',
    recorded: 'professionalReport.print.mode.recorded',
  };
  // The two orientations every deck has; any other key is the deck's own word and is shown as it was frozen.
  const orientation = (key: string) =>
    key === 'upright'
      ? t('professionalReport.print.upright')
      : key === 'reversed'
        ? t('professionalReport.print.reversed')
        : key;
  // Only a picture of this app's own deck routes is drawn; anything else in `image_ref` is ignored.
  const picture = (ref: string | null) => (ref?.startsWith('/api/') ? ref : null);

  const s = $derived(content.session);
  const positions = $derived(content.spread?.positions ?? []);
  const uid = $props.id();
</script>

<article class="report">
  <header class="head">
    <h1>{content.title}</h1>
    <dl class="facts">
      {#if content.practitioner_name}
        <div><dt>{t('professionalReport.print.practitioner')}</dt><dd>{content.practitioner_name}</dd></div>
      {/if}
      <div><dt>{t('professionalReport.print.client')}</dt><dd>{content.client.name}</dd></div>
      <div>
        <dt>{t('professionalReport.print.when')}</dt>
        <dd><time datetime={s.occurred_at}>{formatWhen(s.occurred_at, s.tz)}</time></dd>
      </div>
      {#if s.duration_min !== null}
        <div>
          <dt>{t('professionalReport.print.duration')}</dt>
          <dd>{t('professionalReport.print.durationValue', { minutes: s.duration_min })}</dd>
        </div>
      {/if}
      <div><dt>{t('professionalReport.print.mode')}</dt><dd>{t(MODE[s.mode])}</dd></div>
      {#if s.fee}
        <div><dt>{t('professionalReport.print.fee')}</dt><dd>{formatFee(s.fee.amount, s.fee.currency)}</dd></div>
      {/if}
    </dl>
  </header>

  <section aria-labelledby="{uid}-cards">
    <h2 id="{uid}-cards">{t('professionalReport.print.cards')}</h2>
    {#if positions.length === 0}
      <p>{t('professionalReport.print.noCards')}</p>
    {:else}
      {#if content.spread?.name}<p class="spread">{t('professionalReport.print.spread', { name: content.spread.name })}</p>{/if}
      <ol class="slots">
        {#each positions as p, n (n)}
          {@const img = picture(p.image_ref)}
          {@const reversed = p.orientation === 'reversed'}
          <li>
            <figure class="slot" class:empty={p.card_key === null}>
              {#if img && p.card_key !== null}
                <img class="face" class:reversed src={img} alt="" width="120" height="200" />
              {:else}
                <!-- The card as a plain shape: its number is the position, its notch marks the top (turned over when reversed). -->
                <svg class="shape" viewBox="0 0 60 90" aria-hidden="true" focusable="false">
                  <g transform={reversed ? 'rotate(180 30 45)' : undefined}>
                    <rect x="2" y="2" width="56" height="86" rx="6" fill="none" stroke="currentColor" stroke-width="2" stroke-dasharray={p.card_key === null ? '5 4' : undefined} />
                    {#if p.card_key !== null}<rect x="20" y="9" width="20" height="4" rx="2" fill="currentColor" />{/if}
                  </g>
                  <text x="30" y="52" text-anchor="middle" font-size="20" fill="currentColor">{n + 1}</text>
                </svg>
              {/if}
              <figcaption>
                <span class="pos">{p.label || p.key}</span>
                {#if p.card_key !== null}
                  <span class="name">{p.card_name}</span>
                  <span class="orient">{orientation(p.orientation)}</span>
                {:else}
                  <span class="orient">{t('professionalReport.print.empty')}</span>
                {/if}
              </figcaption>
            </figure>
          </li>
        {/each}
      </ol>
    {/if}
  </section>

  {#if content.summary}
    <section aria-labelledby="{uid}-summary">
      <h2 id="{uid}-summary">{t('professionalReport.print.summary')}</h2>
      <p class="text">{content.summary}</p>
    </section>
  {/if}

  {#if content.interpretations.length > 0}
    <section aria-labelledby="{uid}-interp">
      <h2 id="{uid}-interp">{t('professionalReport.print.interpretations')}</h2>
      {#each content.interpretations as i (i.id)}
        <div class="interp"><Markdown source={i.body} headingOffset={2} /></div>
      {/each}
    </section>
  {/if}

  {#if content.followups}
    <section aria-labelledby="{uid}-follow">
      <h2 id="{uid}-follow">{t('professionalReport.print.followups')}</h2>
      {#if content.followups.length === 0}
        <p>{t('professionalReport.print.noFollowups')}</p>
      {:else}
        {#each content.followups as f, n (n)}
          <div class="interp"><Markdown source={f.text} headingOffset={2} /></div>
        {/each}
      {/if}
    </section>
  {/if}

  {#if content.disclaimers.length > 0}
    <section aria-labelledby="{uid}-disc" class="disclaimers">
      <h2 id="{uid}-disc">{t('professionalReport.print.disclaimers')}</h2>
      {#each content.disclaimers as x (x.id)}
        <div class="disclaimer">
          <h3>{x.title}</h3>
          <p class="text">{x.body}</p>
        </div>
      {/each}
    </section>
  {/if}

  <footer class="foot">{t('professionalReport.print.version', { version })}</footer>
</article>

<style>
  .report {
    display: flex;
    flex-direction: column;
    gap: var(--sp-5);
    min-width: 0;
  }
  h1 {
    font-size: var(--fs-xl);
    line-height: var(--lh-snug);
    overflow-wrap: anywhere;
  }
  h2 {
    font-size: var(--fs-lg);
    margin-bottom: var(--sp-2);
  }
  h3 {
    font-size: var(--fs-md);
  }
  .facts {
    display: flex;
    flex-wrap: wrap;
    gap: var(--sp-2) var(--sp-6);
    margin: var(--sp-3) 0 0;
  }
  .facts dt {
    font-size: var(--fs-sm);
    color: #3a3a3a;
  }
  .facts dd {
    margin: 0;
    overflow-wrap: anywhere;
  }
  .spread {
    color: #3a3a3a;
    margin-bottom: var(--sp-3);
  }
  .slots {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr));
    gap: var(--sp-4);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .slot {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--sp-2);
    margin: 0;
    text-align: center;
    break-inside: avoid;
  }
  .shape {
    width: 4.5rem;
    height: auto;
    color: #000;
  }
  .face {
    width: 4.5rem;
    height: auto;
    border: 1px solid #000;
    border-radius: var(--r-sm);
  }
  .face.reversed {
    transform: rotate(180deg);
  }
  figcaption {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .pos {
    font-size: var(--fs-sm);
    color: #3a3a3a;
  }
  .name {
    font-weight: var(--fw-medium);
  }
  .orient {
    font-size: var(--fs-sm);
  }
  .text {
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .interp + .interp {
    margin-top: var(--sp-4);
    padding-top: var(--sp-4);
    border-top: 1px solid #bbb;
  }
  .disclaimer + .disclaimer {
    margin-top: var(--sp-3);
  }
  .disclaimers {
    font-size: var(--fs-sm);
  }
  .foot {
    font-size: var(--fs-xs);
    color: #3a3a3a;
  }
  /* Keep a block whole on paper rather than splitting it across two sheets. */
  section,
  .head,
  .disclaimer,
  .interp {
    break-inside: avoid;
  }
  h2,
  h3 {
    break-after: avoid;
  }
  @media print {
    .slots {
      grid-template-columns: repeat(auto-fill, minmax(34mm, 1fr));
    }
  }
</style>
