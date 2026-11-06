<script lang="ts">
  // A stored birth in both calendars (SPEC §9): the 公历 instant in its own zone and the 农历 date
  // with 闰月, the one it was entered in marked.
  import type { EntityView } from '@seshatlas/core';
  import Badge from '../components/Badge.svelte';
  import { formatWhen, t, zhText as zh, zhLang } from '../i18n/index.svelte.js';
  import { hidesTime, lunarLabel } from './entity.js';

  interface Props {
    birth: NonNullable<EntityView['birth']>;
    lunar: EntityView['birth_lunar'];
  }
  let { birth, lunar }: Props = $props();
  const timed = $derived(!hidesTime(birth.time_known));
  const entered = $derived(birth.calendar ?? 'solar');
</script>

<dl class="dates">
  <div>
    <dt>{t('entities.birth.solarName')}</dt>
    <dd>
      <time datetime={birth.datetime}>{formatWhen(birth.datetime, birth.tz, timed ? { dateStyle: 'long', timeStyle: 'short' } : { dateStyle: 'long' })}</time>
      <span class="meta">· {birth.tz}</span>
      {#if entered === 'solar'}<Badge>{t('entities.birth.asEntered')}</Badge>{/if}
    </dd>
  </div>
  {#if lunar}
    <div>
      <dt>{t('entities.birth.lunarName')}</dt>
      <dd>
        <span lang={zhLang()}>{zh(lunarLabel(lunar))}</span>
        {#if lunar.leap_month}<span class="meta">({t('entities.birth.leapShort')})</span>{/if}
        {#if entered === 'lunar'}<Badge>{t('entities.birth.asEntered')}</Badge>{/if}
      </dd>
    </div>
  {/if}
  <div>
    <dt>{t('entities.birth.timeKnown')}</dt>
    <dd>{t('entities.birth.tk', { k: birth.time_known })}</dd>
  </div>
</dl>

<style>
  .dates {
    display: grid;
    gap: var(--sp-2);
    margin: 0;
  }
  .dates div {
    display: grid;
    grid-template-columns: minmax(7rem, auto) 1fr;
    gap: var(--sp-3);
    align-items: baseline;
  }
  dt {
    color: var(--c-ink-muted);
    font-size: var(--fs-sm);
  }
  dd {
    margin: 0;
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: var(--sp-2);
  }
</style>
