<script lang="ts">
  // The 八字 time stack of the learners' section (M8.5 L6b, linked by the shell in L8a). The scene lives in the URL fragment, written on a
  // stop. With a person loaded from the shell the stack opens on their birth and the fragment carries no birth at all.
  import { t } from '#lib/i18n/index.svelte.js';
  import BaziLabPage from '#lib/learn/bazi/BaziLabPage.svelte';
  import { viewerZone } from '#lib/learn/clock.js';
  import { toBaziBirth } from '#lib/learn/shell/person.js';
  import { learnPerson } from '#lib/learn/shell/person.svelte.js';
  import { replaceState } from '$app/navigation';

  const loaded = learnPerson.birth;
  const birth = loaded ? toBaziBirth(loaded) : undefined;
  const hash = loaded ? '' : location.hash;
  const writeFragment = (next: string) => replaceState(new URL(next, location.href), {});
</script>

<BaziLabPage
  {hash}
  {writeFragment}
  viewerZone={viewerZone()}
  docTitle={learnPerson.titled(t('learn.bz.title'))}
  {birth} />
