<script lang="ts">
  // The 紫微 time stack of the learners' section (M8.5 L6a, linked by the shell in L8a). The scene lives in the URL fragment, written on a
  // stop. With a person loaded from the shell the stack opens on their birth and the fragment carries no birth at all.
  import { t } from '#lib/i18n/index.svelte.js';
  import { viewerZone } from '#lib/learn/clock.js';
  import { toZiweiBirth } from '#lib/learn/shell/person.js';
  import { learnPerson } from '#lib/learn/shell/person.svelte.js';
  import ZiweiLabPage from '#lib/learn/ziwei/ZiweiLabPage.svelte';
  import { replaceState } from '$app/navigation';

  const loaded = learnPerson.birth;
  const birth = loaded ? toZiweiBirth(loaded) : undefined;
  const hash = loaded ? '' : location.hash;
  const writeFragment = (next: string) => replaceState(new URL(next, location.href), {});
</script>

<ZiweiLabPage
  {hash}
  {writeFragment}
  viewerZone={viewerZone()}
  docTitle={learnPerson.titled(t('learn.zw.title'))}
  {birth} />
