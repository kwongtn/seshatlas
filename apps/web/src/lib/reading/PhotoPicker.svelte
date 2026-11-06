<script lang="ts" module>
  export interface PendingPhoto {
    id: number;
    file: File;
    url: string;
    caption: string;
  }
</script>

<script lang="ts">
  // Photos of the spread, kept in memory until the reading is saved (they upload after it exists).
  // The server re-encodes and strips metadata (GPS always); the size guard here only saves a wasted
  // upload. Previews are blob: URLs, revoked when removed.
  import { LIMITS } from '@seshatlas/core';
  import { onDestroy } from 'svelte';
  import Button from '../components/Button.svelte';
  import IconButton from '../components/IconButton.svelte';
  import { formatNumber, t } from '../i18n/index.svelte.js';
  import { nextUid } from './draft.js';

  interface Props {
    photos: PendingPhoto[];
  }
  let { photos = $bindable([]) }: Props = $props();
  let error = $state<string | undefined>();
  let camera = $state<HTMLInputElement>();
  let picker = $state<HTMLInputElement>();

  const MAX_MB = Math.round(LIMITS.attachment_bytes / (1024 * 1024));

  function addFiles(list: FileList | null) {
    error = undefined;
    for (const file of list ?? []) {
      if (!file.type.startsWith('image/')) {
        error = t('photos.notImage', { name: file.name });
        continue;
      }
      if (file.size > LIMITS.attachment_bytes) {
        error = t('photos.tooLarge', { name: file.name, max: formatNumber(MAX_MB) });
        continue;
      }
      photos = [...photos, { id: nextUid(), file, url: URL.createObjectURL(file), caption: '' }];
    }
  }

  function remove(id: number) {
    const p = photos.find((x) => x.id === id);
    if (p) URL.revokeObjectURL(p.url);
    photos = photos.filter((x) => x.id !== id);
  }

  onDestroy(() => {
    for (const p of photos) URL.revokeObjectURL(p.url);
  });
</script>

<div class="photos">
  <div class="cluster">
    <Button icon="camera" onclick={() => camera?.click()}>{t('photos.take')}</Button>
    <Button icon="image" variant="ghost" onclick={() => picker?.click()}>{t('photos.choose')}</Button>
    <input bind:this={camera} type="file" accept="image/*" capture="environment" hidden onchange={(e) => { addFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />
    <input bind:this={picker} type="file" accept="image/*" multiple hidden onchange={(e) => { addFiles(e.currentTarget.files); e.currentTarget.value = ''; }} />
  </div>
  <p class="meta">{t('photos.hint', { max: formatNumber(MAX_MB) })}</p>
  {#if error}<p class="error" role="alert">{error}</p>{/if}
  {#if photos.length}
    <ul class="list">
      {#each photos as p, i (p.id)}
        <li>
          <img src={p.url} alt={t('photos.preview', { n: i + 1 })} width="96" height="96" />
          <label class="caption">
            <span class="visually-hidden">{t('photos.caption', { n: i + 1 })}</span>
            <input class="control" type="text" maxlength="500" placeholder={t('photos.captionPlaceholder')} bind:value={p.caption} />
          </label>
          <IconButton icon="trash" label={t('photos.remove', { n: i + 1 })} onclick={() => remove(p.id)} />
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .photos {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
  }
  .error {
    color: var(--c-danger);
    font-size: var(--fs-sm);
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: var(--sp-2);
    margin: 0;
    padding: 0;
    list-style: none;
  }
  li {
    display: flex;
    align-items: center;
    gap: var(--sp-3);
  }
  img {
    width: 72px;
    height: 72px;
    object-fit: cover;
    border-radius: var(--r-md);
    box-shadow: var(--shadow-1);
  }
  .caption {
    flex: 1;
  }
</style>
