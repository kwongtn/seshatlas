<script lang="ts">
  // The Western lab of the learners' section (M8.5 L5, linked by the shell in L8a). The scene lives in the URL fragment, written on a stop.
  // With a person loaded from the shell the lab opens on their birth and the fragment is left alone: the layout builds this page again
  // when the person changes, so the inputs are read once, here.
  import { t } from '#lib/i18n/index.svelte.js';
  import { toWesternBirth } from '#lib/learn/shell/person.js';
  import { learnPerson } from '#lib/learn/shell/person.svelte.js';
  import WesternLabPage from '#lib/learn/western/WesternLabPage.svelte';
  import { settings } from '#lib/settings.svelte.js';
  import { replaceState } from '$app/navigation';

  const loaded = learnPerson.birth;
  const birth = loaded ? toWesternBirth(loaded) : undefined;
  const hash = loaded ? '' : location.hash;
  const writeFragment = (next: string) => replaceState(new URL(next, location.href), {});
  // What the windows do not carry: the person's own orb preset, minor-aspect switch and orb overrides, and their house system to start from.
  const chartSettings = () => {
    const w = settings.current?.charts?.western;
    if (!w) return undefined;
    return {
      ...(w.house_system ? { house_system: w.house_system } : {}),
      ...(w.orb_preset ? { orb_preset: w.orb_preset } : {}),
      ...(typeof w.minor_aspects === 'boolean' ? { minor_aspects: w.minor_aspects } : {}),
      ...(w.orbs
        ? {
            orbs: Object.fromEntries(
              Object.entries(w.orbs).filter(([, v]) => typeof v === 'number'),
            ) as Record<string, number>,
          }
        : {}),
    };
  };
</script>

<WesternLabPage
  {hash}
  {writeFragment}
  {chartSettings}
  docTitle={learnPerson.titled(t('learn.west.title'))}
  {birth} />
